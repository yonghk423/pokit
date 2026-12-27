import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { WebView } from 'react-native-webview';
import { Linking, Text } from 'react-native';
import { IconSymbol } from '@shared/ui/icon-symbol';
import { VillageBookPicker } from '@pages/pokit-story/ui/VillageBookPicker';
import { PokitStoryWebViewProgressLoader } from '@pages/pokit-story/ui/PokitStoryWebViewProgressLoader';
import Village from '../../../../app/(tabs)/village';
import { villageTransfer } from './village';
import cases from './village.contract.json';

const mockRouter = { navigate: jest.fn() };
const mockNav = { setOptions: jest.fn(), addListener: () => () => {} };
const mockSecure = new Map<string, string>();
const mockWeb = { postMessage: jest.fn(), injectJavaScript: jest.fn() };
let mockFocused = true;
let mockBooks = '[]';
let mockLanguage: string | null = null;
const mockLoadReading = jest.fn();
jest.mock('@shared/lib/storage/goalDetailSettingsStorage', () => ({
  loadGoalDetailCategoryConfig: () => mockLoadReading(),
}));
jest.mock('@shared/ui/icon-symbol', () => ({ IconSymbol: () => null }));
jest.mock('@shared/ui/themed-text', () => ({
  ThemedText: jest.requireActual('react-native').Text,
}));
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useNavigation: () => mockNav,
  useIsFocused: () => mockFocused,
}));
jest.mock('expo-image', () => ({
  Image: jest.requireActual('react-native').Image,
}));
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (k: string) => mockSecure.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => {
    mockSecure.set(k, v);
  },
  deleteItemAsync: async (k: string) => {
    mockSecure.delete(k);
  },
}));
jest.mock('@shared/lib/storage/localStorageClient', () => ({
  localStorageClient: {
    getItemRaw: (key: string) => key === 'pokit:village:locale' ? mockLanguage : mockBooks,
    setItemRaw: (key: string, value: string) => {
      if (key === 'pokit:village:locale') mockLanguage = value;
    },
    getJson: (key: string) => key === 'pokit:library:books' ? JSON.parse(mockBooks) : null,
    setItemConfirmed: async (_k: string, v: string) => {
      mockBooks = v;
    },
  },
}));
jest.mock('@shared/lib/i18n', () => ({
  useTranslation: () => ({ locale: 'ko' }),
}));
jest.mock('@pages/pokit-story/ui/PokitStoryWebViewProgressLoader', () => ({
  PokitStoryWebViewProgressLoader: () => null,
}));
jest.mock('./pokitStoryUrl', () => ({
  ...jest.requireActual('./pokitStoryUrl'),
  VILLAGE_ENABLED: true,
}));
const mockLogin = jest.fn<Promise<string>, [string]>(async () => 'cancelled');
jest.mock('@shared/lib/supabase/villageSocial', () => ({
  ...jest.requireActual('@shared/lib/supabase/villageSocial'),
  villageLogin: (...args: [string]) => mockLogin(...args),
}));
const mockCurrentUser = jest.fn<Promise<{ id: string; is_anonymous?: boolean; identities?: {provider:string}[] } | null>, []>(
  async () => ({ id: 'owner', is_anonymous: false, identities: [{ provider: 'google' }] }),
);
const mockRpc = jest.fn(async (name: string) => ({
  data: name === 'issue_village_ticket' ? 'test-code' : null,
}));
jest.mock('@shared/lib/supabase/villageAuth', () => ({
  currentVillageUser: () => mockCurrentUser(),
  getVillageAuthClient: () => ({ rpc: mockRpc }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 10 }),
  SafeAreaView: jest.requireActual('react-native').View,
}));
jest.mock('react-native-webview', () => {
  const React = jest.requireActual('react');
  return {
    WebView: React.forwardRef(function MockWebView(
      _props: unknown,
      ref: unknown,
    ) {
      React.useImperativeHandle(ref, () => mockWeb);
      return null;
    }),
  };
});
const entry = {
  ...cases.save.payload,
  source: 'yes24' as const,
  book: { ...cases.save.payload.book, coverUrl: '' },
};
const payload = { edition: 'yes24:252513' };
let tree: ReactTestRenderer;
let counter = 0;
const last = () => JSON.parse(mockWeb.postMessage.mock.calls.at(-1)![0]);
const web = () => tree.root.findByType(WebView).props;
let viewId: string | undefined;
async function receive(
  action: string,
  body: object = {},
  id = String(++counter),
  target = web(),
) {
  await act(async () => {
    target.onMessage({
      nativeEvent: {
        url: target.source.uri,
        data: JSON.stringify({
          type: 'daylight.notes.' + action + '.v1',
          requestId: id,
          viewId,
          payload: body,
        }),
      },
    });
  });
}
async function openWebView(ready: object = {}) {
  viewId = undefined;
  await act(async () => {
    tree = create(<Village />);
  });
  expect(web().source.uri).toBe('https://www.pokitstory.com/app/village');
  await act(async () => {
    web().onLoad({ nativeEvent: { url: web().source.uri } });
  });
  await receive('ready', ready);
  expect(last().type).toBe('daylight.notes.init.v1');
  viewId = last().viewId;
}
async function start() {
  await openWebView();
  await receive('connected');
}
afterEach(() => {
  act(() => tree.unmount());
  jest.useRealTimers();
  mockBooks = '[]';
  mockLanguage = null;
  mockFocused = true;
  mockLoadReading.mockReset();
  mockRouter.navigate.mockClear();
  villageTransfer.picker = undefined;
});
function tap(label: string) {
  const button = tree.root
    .findAllByProps({ accessibilityRole: 'button', accessibilityLabel: label })
    .find((node) => typeof node.props.onPress === 'function');
  expect(button).toBeDefined();
  act(() => button!.props.onPress());
}
const visibleText = () =>
  tree.root
    .findAllByType(Text)
    .map((node) => node.props.children)
    .join(' ');
test('a guest can go straight to Library browse in the Village language', async () => {
  mockCurrentUser.mockResolvedValueOnce(null);
  await start();
  await receive('language', { locale: 'ja' });
  await receive('close', { library: 'browse' });
  expect(villageTransfer.picker).toEqual({ section: 'browse', locale: 'ja' });
  expect(mockRouter.navigate).toHaveBeenCalledWith('/library');
});

test('closing without the browse request only returns to the shelf', async () => {
  await start();
  await receive('close');
  expect(villageTransfer.picker).toBeUndefined();
  expect(mockRouter.navigate).toHaveBeenCalledWith('/library');
});

test('Village language persists without reloading and follows a book search', async () => {
  await openWebView();
  expect(last().payload.locale).toBe('ko');
  expect(last().payload.features).toContain('language');
  await receive('language', { locale: 'ja' });
  expect(mockLanguage).toBeNull();
  await receive('connected');
  const instance = tree.root.findByType(WebView);
  await receive('language', { locale: 'ja' });
  await receive('language', { locale: 'unsupported' });
  expect(mockLanguage).toBe('ja');
  expect(tree.root.findByType(WebView)).toBe(instance);
  await receive('pick');
  tap('本を探す');
  expect(villageTransfer.picker).toEqual({ section: 'search', locale: 'ja' });
  act(() => tree.unmount());
  await openWebView();
  expect(last().payload.locale).toBe('ja');
});
test('switching display language keeps the open draft separate from future drafts', async () => {
  villageTransfer.compose = entry;
  await start();
  await receive('editing', { ...payload, open: true });
  await receive('language', { locale: 'zh-TW' });
  const value = { nickname: '책갈피', key: 'a'.repeat(32), reason: '한국어 초안' };
  await receive('draft', { ...payload, operation: 'write', value });
  expect(last().payload.result).toBe('ok');
  act(() => tree.unmount());
  villageTransfer.compose = entry;
  await start();
  await receive('editing', { ...payload, open: true });
  await receive('draft', { ...payload, operation: 'read' });
  expect(last().payload.value).toBeNull();
  await receive('language', { locale: 'ko' });
  act(() => tree.unmount());
  villageTransfer.compose = entry;
  await start();
  await receive('editing', { ...payload, open: true });
  await receive('draft', { ...payload, operation: 'read' });
  expect(last().payload.value.reason).toEqual(value.reason);
  await receive('draft', { ...payload, operation: 'clear' });
});
test.each([0, 1, 6])('picker uses one shelf with %i saved books and the Library search icon', async (count) => {
  mockBooks = JSON.stringify(Array.from({ length: count }, (_, index) => ({
    id: 'yes24:' + (index + 1),
    title: '도서 ' + (index + 1),
    link: 'https://www.yes24.com/product/goods/' + (index + 1),
  })));
  await start();
  await receive('pick');
  const picker = tree.root.findByType(VillageBookPicker);
  expect(picker.props.books).toHaveLength(count);
  expect(picker.findAllByProps({ accessibilityLabel: '다이어리' })).toHaveLength(0);
  expect(picker.findAllByProps({ accessibilityLabel: '서재' })).toHaveLength(0);
  expect(visibleText()).not.toContain('다이어리');
  expect(picker.findByType(IconSymbol).props).toMatchObject({
    name: 'magnifyingglass', size: 20, color: '#3D3934',
  });
});
test('sample-only shelf explains why and takes the reader to book search', async () => {
  mockBooks = JSON.stringify([{ id: 'mock-book:123', title: 'Sample' }]);
  await start();
  await receive('pick');
  expect(visibleText()).toContain('샘플 도서');
  tap('책 검색하기');
  expect(last().payload).toEqual({ result: 'cancelled' });
  expect(villageTransfer.picker?.section).toBe('search');
  expect(mockRouter.navigate).toHaveBeenCalledWith('/library');
});
test('empty picker closes without navigation', async () => {
  await start();
  await receive('pick');
  expect(visibleText()).toContain('책을 검색해서');
  tap('닫기');
  expect(last().payload).toEqual({ result: 'cancelled' });
  expect(mockRouter.navigate).not.toHaveBeenCalled();
});
test('picker shows eligible books only and keeps notes on the device', async () => {
  mockBooks = JSON.stringify([
    { id: 'mock-book:123', title: 'Sample' },
    {
      id: payload.edition,
      title: entry.book.title,
      author: entry.book.author,
      cover: '',
      link: entry.book.link,
      review: 'PRIVATE',
    },
  ]);
  await start();
  await receive('pick');
  expect(visibleText()).not.toContain('Sample');
  tap([entry.book.title, entry.book.author].join(', '));
  expect(last().payload).toEqual({ result: 'selected', selection: entry });
  expect(JSON.stringify(last())).not.toContain('PRIVATE');
});
const loaders = () => tree.root.findAllByType(PokitStoryWebViewProgressLoader);
test('reveal placeholders after the pink fill, keep interactions locked and time out a stuck session', async () => {
  jest.useFakeTimers();
  await openWebView({ skeleton: true });
  expect(web().style.backgroundColor).toBe('#faf7ef');
  expect(web().containerStyle.backgroundColor).toBe('#faf7ef');
  expect(loaders()[0].props).toMatchObject({
    backgroundColor: '#faf7ef',
    colorScheme: 'light',
    pastel: true,
    progress: 100,
  });
  act(() => jest.advanceTimersByTime(240));
  expect(loaders()).toHaveLength(0);
  await receive('save', entry);
  expect(last().type).toBe('daylight.notes.init.v1');
  expect(mockBooks).toBe('[]');
  act(() => jest.advanceTimersByTime(18000 - 240));
  expect(tree.root.findAllByType(WebView)).toHaveLength(0);
});
test('Village keeps the fill until connected, then cancel the session timeout', async () => {
  jest.useFakeTimers();
  await openWebView(cases.ready.payload);
  act(() => jest.advanceTimersByTime(1000));
  expect(loaders()[0].props.progress).toBe(92);
  await receive('connected');
  act(() => jest.advanceTimersByTime(240));
  expect(loaders()).toHaveLength(0);
  act(() => jest.advanceTimersByTime(18000));
  expect(tree.root.findAllByType(WebView)).toHaveLength(1);
});
test('Library entry, draft persistence across visits and edition boundaries, confirmed reveal only', async () => {
  villageTransfer.month = '2025-11';
  villageTransfer.compose = entry;
  await start();
  expect(last().payload).toEqual({ month: '2025-11', selection: entry });
  const value = {
    nickname: '책갈피',
    key: 'a'.repeat(32),
    reason: '겨울밤에 읽는 책',
  };
  await receive('draft', { ...payload, operation: 'write', value });
  expect(last().payload.result).toBe('ok');
  act(() => tree.unmount());
  villageTransfer.compose = entry;
  await start();
  await receive('draft', { ...payload, operation: 'read' });
  expect(last().payload.value.reason).toEqual(value.reason);
  await receive('draft', { ...payload, operation: 'clear' });
  await receive('editing', { open: false });
  await receive('editing', {
    open: true,
    postId: '3',
    edition: 'apple-books:1',
  });
  await receive('draft', { edition: 'apple-books:1', operation: 'read' });
  expect(last().payload.result).toBe('storage_error');
  await receive('editing', { open: false });
  await receive('reveal', { requestId: 'unknown' });
  expect(mockRouter.navigate).not.toHaveBeenCalled();
  await receive('save', entry, 'saveA');
  expect(last().payload.result).toBe('added');
  await receive('save', entry, 'saveA');
  expect(last().payload.result).toBe('added');
  expect(JSON.parse(mockBooks)).toMatchObject([
    { addedMonth: '2025-11', id: payload.edition },
  ]);
  await receive('reveal', { requestId: 'saveA' });
  expect(villageTransfer.reveal).toBe(payload.edition);
  expect(mockRouter.navigate).toHaveBeenCalledWith('/library');
});

test('opening the picker skips reading records and re-reads the saved shelf', async () => {
  mockLoadReading.mockReturnValue({
    books: [{ id: 'first', title: '기록 전용', yes24: { itemId: 252513, link: entry.book.link } }],
  });
  mockBooks = JSON.stringify([{
    id: payload.edition, title: entry.book.title, link: entry.book.link,
    reading: { days: {}, status: 'reading' }, review: 'PRIVATE',
  }]);
  await start();
  await receive('pick');
  const picker = () => tree.root.findByType(VillageBookPicker);
  expect(picker().props.books).toHaveLength(1);
  expect(JSON.stringify(picker().props.books)).not.toContain('PRIVATE');
  tap('닫기');
  mockBooks = '[]';
  await receive('pick');
  expect(picker().props.books).toEqual([]);
  expect(visibleText()).not.toContain(entry.book.title);
  expect(visibleText()).not.toContain('기록 전용');
  expect(mockLoadReading).not.toHaveBeenCalled();
  expect(villageTransfer.picker).toBeUndefined();
});

test('only book taps open outside Village without changing the active WebView', async () => {
  await start();
  const original = tree.root.findByType(WebView);
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  const tapLink = (url: string, navigationType = 'click', isTopFrame = true) =>
    expect(web().onShouldStartLoadWithRequest({ url, navigationType, isTopFrame })).toBe(false);
  try {
    const apple = 'https://books.apple.com/us/book/bad-feminist/id731597025';
    tapLink(entry.book.link);
    tapLink(apple);
    tapLink(apple, 'other');
    tapLink(apple, 'click', false);
    tapLink('https://books.apple.com.evil.example/us/book/id731597025');
    tapLink('https://www.yes24.com/product/goods/1?redirect=other');
    tapLink('https://www.yes24.com/');
    expect(open.mock.calls).toEqual([[entry.book.link], [apple]]);
    expect(tree.root.findByType(WebView)).toBe(original);
  } finally {
    open.mockRestore();
  }
});

test('pull to refresh starts a new visit only outside editing', async () => {
  await start();
  const original = tree.root.findByType(WebView);
  const reload = () => web().onShouldStartLoadWithRequest({
    url: web().source.uri,
    isTopFrame: true,
    navigationType: 'reload',
  });
  expect(web().pullToRefreshEnabled).toBe(true);
  await receive('editing', { open: true });
  expect(web().pullToRefreshEnabled).toBe(false);
  act(() => { expect(reload()).toBe(false); });
  expect(tree.root.findByType(WebView)).toBe(original);
  await receive('editing', { open: false });
  act(() => { expect(reload()).toBe(false); });
  const [visible, replacement] = tree.root.findAllByType(WebView);
  expect(visible).toBe(original);
  expect(replacement.props.pullToRefreshEnabled).toBe(false);
  viewId = undefined;
  await act(async () => {
    replacement.props.onLoad({ nativeEvent: { url: replacement.props.source.uri } });
  });
  await receive('ready', cases.ready.payload, 'start', replacement.props);
  viewId = last().viewId;
  await receive('connected', {}, 'connected', replacement.props);
  expect(tree.root.findAllByType(WebView)[0]).toBe(original);
  expect(mockWeb.injectJavaScript).toHaveBeenLastCalledWith(expect.stringContaining('document.fonts.ready'));
  await receive('painted', {}, 'connected', replacement.props);
  expect(tree.root.findByType(WebView)).toBe(replacement);
  expect(loaders()).toHaveLength(0);
  expect(web().pullToRefreshEnabled).toBe(true);
});

test('only a current deployment check may remount a retained tab', async () => {
  mockWeb.injectJavaScript.mockClear();
  await start();
  const focus = async (value: boolean) => {
    mockFocused = value;
    await act(async () => tree.update(<Village />));
  };
  expect(mockWeb.injectJavaScript).toHaveBeenCalledTimes(1);
  await focus(false);
  await focus(true);
  expect(mockWeb.injectJavaScript).toHaveBeenCalledTimes(2);
  const script = mockWeb.injectJavaScript.mock.calls.at(-1)![0];
  const packet = JSON.parse(JSON.parse(script.match(/postMessage\((.*)\);/)[1]));
  expect(packet.viewId).toBe(viewId);
  const original = tree.root.findByType(WebView);
  await receive('refresh', {}, 'wrong');
  expect(tree.root.findByType(WebView)).toBe(original);
  await receive('refresh', {}, packet.requestId);
  const [visible, replacement] = tree.root.findAllByType(WebView);
  expect(visible).toBe(original);
  act(() => replacement.props.onError());
  expect(tree.root.findByType(WebView)).toBe(original);
  expect(web().pullToRefreshEnabled).toBe(true);
  expect(loaders()).toHaveLength(0);
});

test('renewal uses the same account and sends only a ticket to the WebView', async () => {
  await start();
  mockRpc.mockClear();
  await receive('renew');
  expect(mockLogin).not.toHaveBeenCalled();
  expect(mockRpc).toHaveBeenCalledWith('issue_village_ticket', { document_id: viewId });
  expect(last().type).toBe('daylight.notes.ticket.v1');
  expect(last().payload).toEqual({ code: 'test-code' });
});

test.each([null, { id: 'another-reader' }])('renewal stops if the original session is lost or replaced (%j)', async user => {
  await start();
  mockRpc.mockClear();
  mockCurrentUser.mockResolvedValueOnce(user);
  await receive('renew');
  expect(mockLogin).not.toHaveBeenCalled();
  expect(mockRpc).not.toHaveBeenCalled();
  expect(last().type).not.toBe('daylight.notes.ticket.v1');
});

test.each([null, { id: 'old', is_anonymous: true }, {
  id: 'unsupported', is_anonymous: false, identities: [{provider:'email'}],
}])('guests read without a ticket or picker %j', async user => {
  mockCurrentUser.mockResolvedValueOnce(user);
  mockRpc.mockClear();
  await openWebView();
  expect(last().payload).toMatchObject({ guest: true });
  expect(last().payload).not.toHaveProperty('link');
  expect(last().payload.features).not.toContain('webAccount');
  expect(last().payload.features).toContain('authAck');
  expect(last().payload.code).toBeUndefined();
  expect(mockRpc).not.toHaveBeenCalled();
  await receive('connected');
  await receive('pick');
  expect(tree.root.findAllByType(VillageBookPicker)).toHaveLength(0);
  await receive('login', { provider: 'google' });
  expect(mockLogin).toHaveBeenCalledWith('google');
  const received = JSON.parse(mockWeb.postMessage.mock.calls.at(-2)![0]);
  expect(received.type).toBe('daylight.notes.authPending.v1');
  expect(received.requestId).toBe(last().requestId);
  expect(last().payload).toEqual({ result: 'cancelled' });
});

test.each(['google', 'apple'])('only the provider is used for login with %s', async provider => {
  mockCurrentUser.mockResolvedValueOnce(null);
  await openWebView();
  await receive('connected');
  mockLogin.mockClear();
  await receive('login', {provider, intent:'existing'});
  expect(mockLogin).toHaveBeenCalledTimes(1);
  expect(mockLogin).toHaveBeenCalledWith(provider);
  expect(last().payload).toEqual({result:'cancelled'});
});
