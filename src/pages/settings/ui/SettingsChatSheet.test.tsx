import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { AppModal } from '@shared/ui/app-modal';
import { inquiry } from '../lib/settingsInquiry';
import { SettingsChatSheet } from './SettingsChatSheet';

jest.mock('../lib/settingsInquiry', () => ({ ageGroups: ['20–29'], inquiry: jest.fn() }));
jest.mock('expo-modules-core', () => ({ ...jest.requireActual('expo-modules-core'), uuid: { v4: () => 'test-id' } }));
jest.mock('@shared/ui/app-modal', () => ({ AppModal: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('@shared/ui/icon-symbol/handdrawnControls', () => ({ HanddrawnControl: () => null }));
jest.mock('@shared/ui/themed-text', () => ({ ThemedText: jest.requireActual('react-native').Text }));
jest.mock('@shared/lib/i18n', () => ({ t: (key: string) => key }));

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); });

it.each(['ko', 'en', 'ja', 'zh-TW'] as const)('shows native %s help offline and offers optional age and nationality', async locale => {
  const close = jest.fn();
  const api = jest.mocked(inquiry).mockReset().mockResolvedValue([]);
  let screen!: ReactTestRenderer;
  act(() => { screen = create(<SettingsChatSheet locale={locale} onClose={close} />); });
  const button = (testID: string) => screen.root.findByProps({ testID }).props;
  try {
    act(() => button('chat-about').onPress());
    expect(screen.root.findAllByProps({ children: 'settings.chatAnswer' }).length).toBeGreaterThan(0);
    act(() => screen.root.findByType(AppModal).props.onRequestClose());
    expect(api).not.toHaveBeenCalled();
    await act(async () => { button('chat-feedback').onPress(); });
    expect(api).toHaveBeenCalledTimes(1);
    act(() => button('chat-input').onChangeText(' Hello '));
    expect(screen.root.findAllByProps({ testID: 'chat-consent' })).toHaveLength(0);
    expect(button('chat-send').disabled).toBe(false);
    act(() => button('chat-gender').onPress());
    act(() => button('gender-female').onPress());
    act(() => button('chat-age').onPress());
    act(() => button('age-20–29').onPress());
    act(() => button('chat-country').onPress());
    act(() => button('chat-search').onChangeText('nonexistent'));
    expect(screen.root.findAllByProps({ testID: 'country-KR' })).toHaveLength(0);
    expect(screen.root.findAllByProps({ children: 'settings.chatNoCountry' }).length).toBeGreaterThan(0);
    act(() => button('chat-search').onChangeText({ ko: '한국', en: 'south ko', ja: '韓国', 'zh-TW': '南韓' }[locale]));
    expect(button('country-KR')).toBeDefined();
    expect(screen.root.findAllByProps({ testID: 'country-JP' })).toHaveLength(0);
    act(() => button('chat-search').onChangeText(' kr '));
    act(() => button('country-KR').onPress());
    expect(api).toHaveBeenCalledTimes(1);
    expect(button('chat-send').disabled).toBe(false);
    await act(async () => { await button('chat-send').onPress(); });
    expect(api).toHaveBeenCalledWith('POST', { id: 'test-id', body: 'Hello', profile: { age: '20–29', country: 'KR', gender: 'female' }, locale }, expect.anything());
    expect(api).toHaveBeenCalledTimes(2);
    expect(button('chat-thanks').accessibilityLabel).toBe('settings.chatThanks');
    expect(screen.root.findAllByProps({ testID: 'chat-send' })).toHaveLength(0);
    act(() => jest.advanceTimersByTime(1999));
    expect(close).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(1));
    expect(close).toHaveBeenCalledTimes(1);
  } finally { act(() => screen.unmount()); }
});

it('preserves the draft and selection on failure and closes only after a successful retry', async () => {
  const close = jest.fn();
  const api = jest.mocked(inquiry).mockReset().mockResolvedValue([]);
  let screen!: ReactTestRenderer;
  act(() => { screen = create(<SettingsChatSheet locale="ko" onClose={close} />); });
  const button = (testID: string) => screen.root.findByProps({ testID }).props;
  try {
    await act(async () => { button('chat-feedback').onPress(); });
    act(() => button('chat-country').onPress());
    act(() => button('chat-search').onChangeText('Japan'));
    act(() => button('chat-search').onSubmitEditing());
    act(() => button('chat-input').onChangeText('test draft'));
    api.mockRejectedValueOnce(new Error('offline'));
    await act(async () => { await button('chat-send').onPress(); });
    expect(close).not.toHaveBeenCalled();
    expect(screen.root.findAllByProps({ testID: 'chat-thanks' })).toHaveLength(0);
    expect(button('chat-input').value).toBe('test draft');
    expect(button('chat-country').accessibilityLabel).toContain('일본');
    await act(async () => { screen.root.findByProps({ testID: 'chat-retry' }).props.onPress(); });
    await act(async () => { await button('chat-send').onPress(); });
    expect(button('chat-thanks').accessibilityLabel).toBe('settings.chatThanks');
    expect(screen.root.findAllByProps({ testID: 'chat-send' })).toHaveLength(0);
    act(() => jest.advanceTimersByTime(1999));
    expect(close).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(1));
    expect(close).toHaveBeenCalledTimes(1);
  } finally { act(() => screen.unmount()); }
});

it('cancels the pending close when the thank-you view is dismissed early', async () => {
  jest.mocked(inquiry).mockReset().mockResolvedValue([]);
  let screen!: ReactTestRenderer;
  const close = jest.fn(() => screen.unmount());
  act(() => { screen = create(<SettingsChatSheet locale="ko" onClose={close} />); });
  const button = (testID: string) => screen.root.findByProps({ testID }).props;
  await act(async () => { button('chat-feedback').onPress(); });
  act(() => button('chat-input').onChangeText('thanks'));
  await act(async () => { await button('chat-send').onPress(); });
  expect(button('chat-thanks')).toBeDefined();
  act(() => screen.root.findByType(AppModal).props.onRequestClose());
  act(() => jest.advanceTimersByTime(3000));
  expect(close).toHaveBeenCalledTimes(1);
});
