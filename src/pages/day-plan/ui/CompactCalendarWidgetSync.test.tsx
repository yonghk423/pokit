import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { NativeModules } from 'react-native';
import { useAppleCalendar } from '@features/apple-calendar/appleCalendar';
import { readCalendarRange } from '@features/apple-calendar/readCalendarRange';
import { useDeviceEvents } from '@features/apple-calendar/useDeviceEvents';
import { useAppLocaleStore } from '@shared/lib/i18n';
import { CompactCalendarWidgetSync } from './CompactCalendarWidgetSync';

jest.mock('@features/subscriptions/model/subscriptionStore', () => ({
  selectIsPro: () => false, useSubscriptionStore: () => false,
}));
jest.mock('@features/apple-calendar/readCalendarRange', () => ({ readCalendarRange: jest.fn() }));
jest.mock('../lib/calendarStoreDownload', () => ({ diaryImages: () => undefined }));
jest.mock('../model/heroCalendarDesign', () => ({ useHeroCalendarCover: () => null }));

it('shares the initial calendar read and never publishes a temporary empty widget', async () => {
  const today = new Date(2026, 11, 21, 12);
  const sync = jest.fn();
  const previous = NativeModules.PokitWidgetSync;
  const savedIds = useAppleCalendar.getState().ids;
  let resolve!: (value: Awaited<ReturnType<typeof readCalendarRange>>) => void;
  jest.mocked(readCalendarRange).mockImplementation(() => new Promise(done => { resolve = done; }));
  function Home() {
    const ko = useAppLocaleStore(state => state.locale === 'ko');
    useDeviceEvents(2026, 11, ko, true, true);
    return <CompactCalendarWidgetSync design="basic-cream" today={today} />;
  }
  let tree!: ReactTestRenderer;
  try {
    useAppleCalendar.setState({ ids: ['work'] });
    NativeModules.PokitWidgetSync = { syncCompactCalendarWidget: sync };
    await act(async () => { tree = create(<Home />); });
    expect(readCalendarRange).toHaveBeenCalledTimes(1);
    expect(sync).not.toHaveBeenCalled();
    await act(async () => { resolve({ error: '', events: [
      { id: 'meeting', title: 'Meeting', calendarId: 'work', startDate: today, endDate: today },
    ] }); });
    expect(sync).toHaveBeenCalledTimes(1);
    expect(JSON.parse(sync.mock.calls[0][0]).events).toMatchObject([{ title: 'Meeting', date: '2026-12-21' }]);
    act(() => useAppleCalendar.setState({ ids: [] }));
    expect(JSON.parse(sync.mock.calls[1][0]).events).toEqual([]);
  } finally {
    act(() => tree?.unmount());
    NativeModules.PokitWidgetSync = previous;
    useAppleCalendar.setState({ ids: savedIds });
  }
});
