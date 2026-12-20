import { ScrollView, StyleSheet } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { SettingsChatSheet } from './SettingsChatSheet';
import { SettingsPage } from './SettingsPage';

jest.mock('expo-router', () => ({ useRouter: () => ({}), useLocalSearchParams: () => ({}), useFocusEffect: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('react-native-reanimated', () => ({ Easing: jest.requireActual('react-native').Easing, ReduceMotion: {} }));
jest.mock('@entities/day-plan', () => ({ useDayPlanDraftStore: () => ({}), formatHhmmClockKo: () => '' }));
jest.mock('@features/subscriptions', () => ({ useSubscriptionStore: jest.fn() }));
jest.mock('react-native-purchases', () => ({}));
jest.mock('react-native-purchases-ui', () => ({}));
jest.mock('@features/apple-calendar/CalendarConnectionsSection', () => ({ CalendarConnectionsSection: () => null }));
jest.mock('@features/drive-backup/DriveBackupSection', () => ({ DriveBackupSection: () => null }));
jest.mock('./AssistantReminderSection', () => ({ AssistantReminderSection: () => null }));
jest.mock('./SettingsChatSheet', () => ({ SettingsChatSheet: () => null }));
jest.mock('@shared/lib/support', () => ({ getDisplayedAppVersionLabel: () => 'test' }));
jest.mock('@shared/lib/i18n', () => ({ t: (key: string) => key, useAppLocaleStore: () => 'ko' }));
jest.mock('@shared/ui/themed-text', () => ({ ThemedText: jest.requireActual('react-native').Text }));
jest.mock('@shared/ui/themed-view', () => ({ ThemedView: jest.requireActual('react-native').View }));

it.each([true, false])('opens the chatbot from a floating button outside the settings list and closes it (Pro=%s)', isPro => {
  jest.requireMock('@features/subscriptions').useSubscriptionStore.mockReturnValue(isPro);
  let screen!: ReactTestRenderer;
  act(() => { screen = create(<SettingsPage />); });
  try {
    const rows = screen.root.findByType(ScrollView).findAll(node =>
      node.props.accessibilityRole === 'button' && typeof node.props.onPress === 'function');
    expect(rows[0].props.accessibilityLabel).toBe('settings.a11y.announcements');
    expect(rows.some(row => row.props.testID === 'settings-chat')).toBe(false);
    const button = screen.root.findByProps({ testID: 'settings-chat' });
    expect(button.props.accessibilityLabel).toBe('settings.chatTitle');
    expect(StyleSheet.flatten(button.props.style)).toMatchObject({ position: 'absolute', bottom: 16, right: 18 });
    expect(screen.root.findAllByType(SettingsChatSheet)).toHaveLength(0);
    act(() => button.props.onPress());
    const chat = screen.root.findByType(SettingsChatSheet);
    expect(chat.props.locale).toBe('ko');
    act(() => chat.props.onClose());
    expect(screen.root.findAllByType(SettingsChatSheet)).toHaveLength(0);
  } finally { act(() => screen.unmount()); }
});
