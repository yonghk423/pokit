import { act, create } from 'react-test-renderer';
import { HeroInlineNote } from './HeroInlineNote';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
jest.mock('@features/subscriptions/model/subscriptionStore', () => ({ selectIsPro: () => true, useSubscriptionStore: { getState: () => ({}) } }));
jest.mock('@shared/lib/i18n/model/localeStore', () => ({
  getAppLocale: () => 'ko',
  useAppLocaleStore: (select: (state: { locale: string }) => unknown) => select({ locale: 'ko' }),
}));
jest.mock('@shared/lib/ui-font', () => ({ useEffectiveAppFontId: () => 'hiMelody', useAppFontSizeScale: () => 1 }));
jest.mock('@shared/ui/themed-text', () => ({ ThemedText: 'Text' }));
jest.mock('react-native-webview', () => ({ WebView: 'WebView' }));
jest.mock('expo-asset', () => ({ Asset: { fromModule: (source: number) => ({ downloadAsync: () => source === 999 ? new Promise(() => {}) : Promise.resolve({ localUri: 'file:///font.ttf', type: 'ttf' }) }) } }));
jest.mock('expo-file-system/legacy', () => ({ EncodingType: { Base64: 'base64' }, readAsStringAsync: jest.fn(async () => 'font-data') }));
jest.mock('@shared/lib/storage/localStorageClient', () => ({ localStorageClient: { getJson: jest.fn(() => null), getItemRaw: jest.fn(() => ''), setJson: jest.fn(), setItemRaw: jest.fn() } }));
jest.mock('@shared/lib/app-alert', () => ({ AppAlert: { alert: jest.fn() } }));
it('shows guidance only for an empty, unfocused editor', () => {
  let tree: ReturnType<typeof create>;
  act(() => { tree = create(<HeroInlineNote storageKey="test" randomPrompts sources={{}} ink="#222222" placeholder="안내" onFocusChange={() => {}} onIllustrationInserted={() => {}} />); });
  const hint = () => tree!.root.findAllByProps({ testID: 'hero-writing-prompt-dice' }).length;
  const message = (value: object) => act(() => tree!.root.findByProps({ testID: 'hero-canvas-note' }).props.onMessage({ nativeEvent: { data: JSON.stringify(value) } }));
  expect(tree!.root.findAllByProps({ testID: 'hero-note-skeleton' }).length).toBeGreaterThan(0);
  expect(hint()).toBe(0);
  message({ type: 'initialized' });
  expect(tree!.root.findAllByProps({ testID: 'hero-note-skeleton' })).toHaveLength(0);
  expect(hint()).toBeGreaterThan(0);
  act(() => tree!.root.findByProps({ testID: 'hero-writing-prompt-dice' }).props.onPress());
  expect(localStorageClient.setJson).toHaveBeenCalledWith('test:writing-prompt', expect.any(Number));
  expect(localStorageClient.setItemRaw).not.toHaveBeenCalled();
  message({ type: 'focus', focused: true });
  expect(hint()).toBe(0);
  message({ type: 'change', document: { text: '기록', icons: [] } });
  message({ type: 'focus', focused: false });
  expect(hint()).toBe(0);
  message({ type: 'change', document: { text: '', icons: [] } });
  expect(hint()).toBeGreaterThan(0);
  act(() => tree!.unmount());
});

it('starts displaying long text without waiting for slow decoration files', async () => {
  const text = 'A long saved note. '.repeat(5000) + '\uFFFC';
  jest.mocked(localStorageClient.getJson).mockImplementation(key => key.endsWith(':inline') ? { text, icons: ['star'] } : null);
  const injectJavaScript = jest.fn();
  let tree!: ReturnType<typeof create>;
  await act(async () => { tree = create(<HeroInlineNote storageKey="long-note" sources={{ star: 999 }} ink="#222222" placeholder="Notes" onFocusChange={() => {}} onIllustrationInserted={() => {}} />, { createNodeMock: element => (element.props as { testID?: string }).testID === 'hero-canvas-note' ? { injectJavaScript } : null }); });
  await act(async () => tree.root.findByProps({ testID: 'hero-canvas-note' }).props.onMessage({ nativeEvent: { data: JSON.stringify({ type: 'ready' }) } }));
  expect(injectJavaScript.mock.calls.some(([script]) => script.startsWith('window.note.initialize('))).toBe(true);
  expect(injectJavaScript.mock.calls.some(([script]) => script.startsWith('window.note.images('))).toBe(false);
  expect(tree.root.findAllByProps({ testID: 'hero-note-skeleton' }).length).toBeGreaterThan(0);
  act(() => tree.root.findByProps({ testID: 'hero-canvas-note' }).props.onMessage({ nativeEvent: { data: JSON.stringify({ type: 'initialized' }) } }));
  expect(tree.root.findAllByProps({ testID: 'hero-note-skeleton' })).toHaveLength(0);
  act(() => tree.unmount());
});

it('reads the monthly story before mounting a WebView and focuses the editor on the first tap', async () => {
  const document = { text: 'morning\uFFFC walk', icons: ['star'] };
  jest.mocked(localStorageClient.getJson).mockImplementation(key => key === 'day:inline' ? document : null);
  const injectJavaScript = jest.fn();
  let tree!: ReturnType<typeof create>;
  await act(async () => { tree = create(<HeroInlineNote storageKey="day" previewBeforeEdit sources={{ star: 999 }}
    ink="#222" placeholder="Write" onFocusChange={() => {}} onIllustrationInserted={() => {}} />,
    { createNodeMock: element => (element.props as { testID?: string }).testID === 'hero-canvas-note' ? { injectJavaScript } : null }); });
  try {
    const preview = tree.root.findByProps({ testID: 'hero-story-preview' });
    expect(preview.findAll(node => node.props.document === document).length).toBeGreaterThan(0);
    expect(tree.root.findAllByProps({ testID: 'hero-note-skeleton' })).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'hero-canvas-note' })).toHaveLength(0);
    act(() => preview.props.onPress());
    const message = (payload: object) => tree.root.findByProps({ testID: 'hero-canvas-note' }).props.onMessage(
      { nativeEvent: { data: JSON.stringify(payload) } });
    await act(async () => message({ type: 'ready' }));
    expect(tree.root.findByProps({ testID: 'hero-story-preview' })).toBeDefined();
    const init = injectJavaScript.mock.calls.map(([script]) => script).find(script => script.startsWith('window.note.initialize('));
    expect(init).toContain(JSON.stringify(document));
    expect(init).toContain('"fontUri":null');
    await act(async () => message({ type: 'initialized' }));
    expect(injectJavaScript).toHaveBeenCalledWith('window.note.focus();true;');
    expect(tree.root.findAllByProps({ testID: 'hero-story-preview' })).toHaveLength(0);
    act(() => message({ type: 'change', document: { text: 'updated', icons: [] } }));
    expect(localStorageClient.setItemRaw).toHaveBeenCalledWith('day', 'updated');
  } finally { act(() => tree.unmount()); }
});

it('shows and changes an empty day’s question before starting the editor', () => {
  jest.mocked(localStorageClient.getJson).mockReturnValue(null);
  let tree!: ReturnType<typeof create>;
  const guideKey = 'pokit:diary-writing-guide:v1';
  jest.mocked(localStorageClient.getItemRaw).mockImplementation(key => key === guideKey ? 'dice' : '');
  act(() => { tree = create(<HeroInlineNote storageKey="empty-day" previewBeforeEdit randomPrompts showDiceGuide sources={{}}
    ink="#222" placeholder="Write" onFocusChange={() => {}} onIllustrationInserted={() => {}} />); });
  try {
    expect(tree.root.findByProps({ testID: 'diary-writing-guide-dice' })).toBeDefined();
    act(() => tree.root.findByProps({ testID: 'hero-writing-prompt-dice' }).props.onPress());
    expect(localStorageClient.setJson).toHaveBeenCalledWith('empty-day:writing-prompt', expect.any(Number));
    expect(localStorageClient.setItemRaw).toHaveBeenCalledWith(guideKey, 'done');
    expect(tree.root.findAllByProps({ testID: 'hero-canvas-note' })).toHaveLength(0);
  } finally {
    act(() => tree.unmount());
    jest.mocked(localStorageClient.getItemRaw).mockReturnValue('');
  }
});
