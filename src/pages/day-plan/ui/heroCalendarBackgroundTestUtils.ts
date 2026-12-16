import 'react-native-gesture-handler/jestSetup';
import { act, type ReactTestRenderer } from 'react-test-renderer';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';

// Keep the native bridges local to the background suites. Design selection,
// storage, paper layout and the viewport callback are the real app code.
jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => jest.requireActual('react-native-reanimated/mock'));
jest.mock('react-native-webview', () => ({ WebView: jest.requireActual('react-native').View }));
jest.mock('@features/subscriptions/lib/downloadClient', () => ({ invokeDownload: jest.fn() }));
jest.mock('@features/subscriptions', () => ({
  useSubscriptionStore: () => false, selectCanTestProStoreItems: () => false,
}));
jest.mock('@features/subscriptions/model/subscriptionStore', () => ({
  useSubscriptionStore: () => false, selectIsPro: () => false,
}));
jest.mock('./usePremiumPackPaywall', () => ({ usePremiumPackPaywall: () => ({ modal: null }) }));
jest.mock('@features/apple-calendar/useDeviceEvents', () => ({ useDeviceEvents: () => ({ events: [] }) }));
jest.mock('expo-router', () => ({ useFocusEffect: jest.requireActual('react').useEffect }));
jest.mock('../model/calendarWidgetSnapshot', () => ({ updateCalendarWidget: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }) }));
jest.mock('@shared/lib/haptics/tapHaptic', () => ({ tapHaptic: jest.fn() }));

beforeEach(() => {
  localStorageClient.removeItem('pokit:calendar-design');
  localStorageClient.removeItem('pokit:calendar-cover:2026-11');
  localStorageClient.removeItem('pokit:calendar-notes-opened-v1');
});

export async function measureCalendarViewport(tree: ReactTestRenderer, width: number, height: number) {
  const viewport = tree.root.findByProps({ testID: 'calendar-viewport-measure' });
  await act(async () => { viewport.props.onLayout({ nativeEvent: { layout: { width, height } } }); });
}
