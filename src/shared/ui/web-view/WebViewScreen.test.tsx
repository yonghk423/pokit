import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';
import { WebView } from 'react-native-webview';
import { BrutalConfirmButton } from '@shared/ui/brutal-confirm-button';
import { WebViewScreen } from './WebViewScreen';

const mockInject = jest.fn();
jest.mock('react-native-webview', () => {
  const React = jest.requireActual('react');
  return {
    WebView: React.forwardRef(function MockWebView(_props: unknown, ref: unknown) {
      React.useImperativeHandle(ref, () => ({ injectJavaScript: mockInject }));
      return null;
    }),
  };
});
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: jest.requireActual('react-native').View,
}));
jest.mock('@shared/lib/i18n', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('@shared/lib/haptics/tapHaptic', () => ({ tapHaptic: jest.fn() }));
jest.mock('@shared/ui/brutal-confirm-button', () => ({ BrutalConfirmButton: () => null }));
jest.mock('@shared/ui/themed-text', () => ({ ThemedText: jest.requireActual('react-native').Text }));
jest.mock('@shared/ui/themed-view', () => ({ ThemedView: jest.requireActual('react-native').View }));

const uri = 'https://www.pokitstory.com/ko/app/library?pokit_app=1';
const content = { content: 'main.library-page', loading: '[data-book-loading="fullscreen"]' };
const onMessage = jest.fn();
let tree: ReactTestRenderer;
const web = () => tree.root.findByType(WebView).props;
const loaders = () => tree.root.findAllByProps({ testID: 'overlay' });
function open(waitForContent = true) {
  jest.useFakeTimers();
  act(() => {
    tree = create(
      <WebViewScreen uri={uri} initialContent={waitForContent ? content : undefined}
        injectedJavaScript="search()" onMessage={onMessage}
        renderInitialLoading={progress => <Text testID="overlay">{progress}</Text>} />,
    );
  });
}
afterEach(() => {
  act(() => tree.unmount());
  jest.clearAllMocks();
  jest.useRealTimers();
});

test('initial navigation waits through the full-screen book, preserving search and selection', () => {
  open();
  expect(web().injectedJavaScript).toBe('search()');
  act(() => web().onLoadProgress({ nativeEvent: { progress: 1 } }));
  expect(loaders()[0].props.children).toBeLessThan(100);
  act(() => web().onLoad());
  const visible = new Set<string>();
  let frame: () => void;
  const send = (data: string) => web().onMessage({ nativeEvent: { data, url: uri } });
  const run = new Function('window', 'document', 'requestAnimationFrame', mockInject.mock.calls[0][0]);
  run({ ReactNativeWebView: { postMessage: send } },
    { querySelector: (key: string) => visible.has(key) },
    (next: () => void) => { frame = next; });
  act(() => frame());
  visible.add(content.content);
  visible.add(content.loading);
  act(() => frame());
  expect(loaders().length).toBeGreaterThan(0);
  visible.delete(content.loading);
  visible.add('[data-book-loading=""]');
  act(() => frame());
  expect(loaders()).toHaveLength(0);
  expect(onMessage).not.toHaveBeenCalled();
  const selection = { type: 'daylight.selectBook.v1' };
  act(() => send(JSON.stringify(selection)));
  expect(onMessage).toHaveBeenCalledWith(selection, uri);
  act(() => { web().onLoadStart(); web().onLoad(); jest.advanceTimersByTime(18000); });
  expect(mockInject).toHaveBeenCalledTimes(1);
  expect(loaders()).toHaveLength(0);
  expect(web()).toBeDefined();
});

test('missing paint shows retry and an old message cannot uncover the next attempt', () => {
  open();
  act(() => web().onLoad());
  act(() => jest.advanceTimersByTime(18000));
  expect(tree.root.findAllByType(WebView)).toHaveLength(0);
  act(() => tree.root.findByType(BrutalConfirmButton).props.onPress());
  act(() => web().onLoad());
  const painted = (requestId: number) => web().onMessage({ nativeEvent: {
    url: uri, data: JSON.stringify({ type: 'daylight.webview.painted.v1', requestId }),
  } });
  act(() => painted(1));
  expect(loaders().length).toBeGreaterThan(0);
  act(() => painted(2));
  expect(loaders()).toHaveLength(0);
});

test('ordinary web pages still open on load without a readiness message', () => {
  open(false);
  act(() => web().onLoad());
  expect(mockInject).not.toHaveBeenCalled();
  expect(loaders()).toHaveLength(0);
});
