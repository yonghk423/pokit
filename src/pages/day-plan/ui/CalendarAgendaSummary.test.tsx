import { linkedEventKey, toggleLinkedEventStar } from '../model/linkedEventStars';
import type { DeviceEvent } from '@features/apple-calendar/calendarDates';
import { useGoogleCalendar } from '@features/apple-calendar/googleCalendar';
import { router } from 'expo-router';
import { t } from '@shared/lib/i18n/model/translate';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { ImportantEventStar } from './EventStar';
import { CalendarAgendaSummary } from './CalendarAgendaSummary';
import { readCanvasEvents, saveCanvasEvents } from '../model/heroCanvasEvents';

jest.mock('@features/subscriptions/model/subscriptionStore', () => ({ selectIsPro: () => false }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 34 }) }));
jest.mock('@shared/ui/app-modal', () => ({ AppModal: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

it('does not flash an empty Google tab or show dots for a fast initial read', async () => {
  jest.useFakeTimers();
  const previousEmail = useGoogleCalendar.getState().email;
  const today = new Date(2026, 11, 12, 12);
  const controls = { period: 14 as const, selectedDate: '2026-12-12', onPeriodChange: jest.fn(), onOpenEvents: jest.fn() };
  const screen = (loading: boolean) => <CalendarAgendaSummary controls={{ ...controls, linkedAgendaLoading: loading }}
    today={today} accent="#777777" tab="gmail" onTabChange={jest.fn()} />;
  let tree!: ReactTestRenderer;
  const empty = () => tree.root.findAllByProps({ children: t('calendar.range.noEvents') });
  const dots = () => tree.root.findAll(node => typeof node.type === 'string' && node.props.testID === 'linked-agenda-loading');
  try {
    useGoogleCalendar.setState({ email: 'calendar@example.com' });
    act(() => { tree = create(screen(true)); });
    act(() => tree.root.findByProps({ testID: 'calendar-agenda-summary' }).props.onPress());
    act(() => { jest.advanceTimersByTime(200); });
    expect(empty()).toHaveLength(0);
    expect(dots()).toHaveLength(0);
    act(() => tree.update(screen(false)));
    act(() => { jest.advanceTimersByTime(100); });
    expect(empty().length).toBeGreaterThan(0);
    expect(dots()).toHaveLength(0);
    act(() => tree.update(screen(true)));
    await act(async () => { jest.advanceTimersByTime(250); });
    expect(dots().length).toBeGreaterThan(0);
    expect(empty()).toHaveLength(0);
    act(() => tree.update(screen(false)));
    expect(dots()).toHaveLength(0);
  } finally {
    act(() => { tree?.unmount(); useGoogleCalendar.setState({ email: previousEmail }); });
    jest.useRealTimers();
  }
});

it('offers connection settings only when the selected empty calendar is disconnected', () => {
  const previousEmail = useGoogleCalendar.getState().email;
  const today = new Date(2026, 11, 12, 12);
  const controls = { period: 14 as const, selectedDate: '2026-12-12', onPeriodChange: jest.fn(), onOpenEvents: jest.fn() };
  let tree!: ReactTestRenderer;
  act(() => {
    useGoogleCalendar.setState({ email: 'calendar@example.com' });
    tree = create(<CalendarAgendaSummary controls={controls} today={today} accent="#777777" />);
  });
  try {
    act(() => tree.root.findByProps({ testID: 'calendar-agenda-summary' }).props.onPress());
    act(() => tree.root.findByProps({ testID: 'weekly-agenda-tab-gmail', accessibilityRole: 'tab' }).props.onPress());
    const settings = { testID: 'weekly-agenda-open-settings', accessibilityRole: 'button' };
    expect(tree.root.findAllByProps(settings)).toHaveLength(0);
    act(() => useGoogleCalendar.setState({ email: null }));
    act(() => tree.root.findByProps(settings).props.onPress());
    expect(router.push).toHaveBeenCalledWith({ pathname: '/settings', params: { section: 'calendar' } });
    expect(tree.root.findAllByProps(settings)).toHaveLength(0);
  } finally {
    act(() => { tree.unmount(); useGoogleCalendar.setState({ email: previousEmail }); });
  }
});

it('opens events with or without stars in the current week and navigates to the chosen day', () => {
  const open = jest.fn();
  const day = new Date(2026, 10, 29, 12);
  const controls = { period: 14 as const, selectedDate: '2026-11-29', onPeriodChange: jest.fn(), onOpenEvents: open };
  saveCanvasEvents('2026-11-29', [{ id: 'a', title: 'Dinner', important: true }, { id: 'b', title: 'Shopping' }]);
  saveCanvasEvents('2026-11-28', [{ id: 'earlier', title: 'Earlier' }]);
  saveCanvasEvents('2026-12-01', [{ id: 'c', title: 'Birthday', important: true }]);
  saveCanvasEvents('2026-12-09', [{ id: 'd', title: 'Later', important: true }]);
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<CalendarAgendaSummary controls={controls} today={day} bottom={12} accent="#777777" />); });
  try {
    expect(tree.root.findAllByProps({ testID: 'calendar-agenda-item-a' })).toHaveLength(0);
    act(() => tree.root.findByProps({ testID: 'calendar-agenda-summary' }).props.onPress());
    expect(tree.root.findByProps({ testID: 'calendar-agenda-item-a' })).toBeDefined();
    const rowIds = tree.root.findAll(node => typeof node.props.onPress === 'function' &&
      node.props.testID?.startsWith('calendar-agenda-item-')).map(node => node.props.testID);
    expect([...new Set(rowIds)]).toEqual(['calendar-agenda-item-a', 'calendar-agenda-item-b', 'calendar-agenda-item-earlier']);
    const star = (id: string) => tree.root.findAllByType(ImportantEventStar).find(node => node.props.testID === 'calendar-agenda-star-' + id)!;
    expect(star('a').props.active).toBe(true);
    expect(star('b')).toBeUndefined();
    act(() => star('a').props.onPress());
    expect(star('a')).toBeUndefined();
    expect(readCanvasEvents('2026-11-29').find(event => event.id === 'a')?.important).toBeFalsy();
    expect(open).not.toHaveBeenCalled();
    act(() => saveCanvasEvents('2026-11-29', [{ id: 'a', title: 'Dinner' }, { id: 'b', title: 'Shopping' }, { id: 'new', title: 'New event' }]));
    expect(tree.root.findByProps({ testID: 'calendar-agenda-item-new' })).toBeDefined();
    expect(tree.root.findAllByProps({ testID: 'calendar-agenda-item-d' })).toHaveLength(0);
    act(() => tree.root.findByProps({ testID: 'calendar-agenda-item-a' }).props.onPress());
    expect(open).toHaveBeenCalledWith('2026-11-29');
    expect(tree.root.findAllByProps({ testID: 'calendar-agenda-item-c' })).toHaveLength(0);
  } finally {
    act(() => tree.unmount());
    for (const date of ['2026-11-28', '2026-11-29', '2026-12-01', '2026-12-09']) saveCanvasEvents(date, []);
  }
});

it('puts today above later and earlier dates in the agenda modal', () => {
  const today = new Date(2026, 11, 11, 12);
  const controls = { period: 14 as const, selectedDate: '2026-12-12', onPeriodChange: jest.fn(),
    onOpenEvents: jest.fn() };
  saveCanvasEvents('2026-12-09', [{ id: 'past', title: 'Past' }]);
  saveCanvasEvents('2026-12-11', [{ id: 'today', title: 'Today' }]);
  saveCanvasEvents('2026-12-12', [{ id: 'future', title: 'Future' }]);
  let tree!: ReactTestRenderer;
  try {
    act(() => { tree = create(<CalendarAgendaSummary controls={controls} today={today} accent="#777777" />); });
    act(() => tree.root.findByProps({ testID: 'calendar-agenda-summary' }).props.onPress());
    const rowIds = tree.root.findAll(node => typeof node.props.onPress === 'function' &&
      node.props.testID?.startsWith('calendar-agenda-item-')).map(node => node.props.testID);
    expect([...new Set(rowIds)]).toEqual(['calendar-agenda-item-today', 'calendar-agenda-item-future', 'calendar-agenda-item-past']);
  } finally {
    act(() => tree?.unmount());
    for (const date of ['2026-12-09', '2026-12-11', '2026-12-12']) saveCanvasEvents(date, []);
  }
});

it('keeps the current week when the selected date changes and follows the real week at midnight', () => {
  const open = jest.fn();
  const anchor = new Date(2026, 10, 29, 12);
  const controls = (selectedDate: string) => ({ period: 28 as const, selectedDate,
    onPeriodChange: jest.fn(), onOpenEvents: open });
  const screen = (selectedDate: string, today = anchor) => <CalendarAgendaSummary controls={controls(selectedDate)}
    today={today} accent="#777777" />;
  let tree!: ReactTestRenderer;
  try {
    saveCanvasEvents('2026-11-29', [{ id: 'week-one', title: 'Week one', important: true }]);
    saveCanvasEvents('2026-12-05', [{ id: 'week-two', title: 'Week two', important: true }]);
    saveCanvasEvents('2026-12-10', [{ id: 'week-three', title: 'Week three', important: true }]);
    act(() => { tree = create(screen('2026-11-29')); });
    expect(tree.root.findByProps({ testID: 'calendar-agenda-range' }).props.children).toBe('11/23–11/29');
    act(() => tree.root.findByProps({ testID: 'calendar-agenda-summary' }).props.onPress());
    expect(tree.root.findByProps({ testID: 'calendar-agenda-item-week-one' })).toBeDefined();
    expect(tree.root.findAllByProps({ testID: 'calendar-agenda-item-week-two' })).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'calendar-agenda-item-week-three' })).toHaveLength(0);

    act(() => tree.update(screen('2026-12-10')));
    expect(tree.root.findByProps({ testID: 'calendar-agenda-range' }).props.children).toBe('11/23–11/29');
    expect(tree.root.findByProps({ testID: 'calendar-agenda-item-week-one' })).toBeDefined();
    expect(tree.root.findAllByProps({ testID: 'calendar-agenda-item-week-three' })).toHaveLength(0);

    act(() => tree.update(screen('2026-12-10', new Date(2026, 10, 30, 12))));
    expect(tree.root.findByProps({ testID: 'calendar-agenda-range' }).props.children).toBe('11/30–12/6');
    expect(tree.root.findAllByProps({ testID: 'calendar-agenda-item-week-one' })).toHaveLength(0);
    expect(tree.root.findByProps({ testID: 'calendar-agenda-item-week-two' })).toBeDefined();
    expect(tree.root.findAllByProps({ testID: 'calendar-agenda-item-week-three' })).toHaveLength(0);
  } finally {
    act(() => tree?.unmount());
    for (const date of ['2026-11-29', '2026-12-05', '2026-12-10']) saveCanvasEvents(date, []);
  }
});

it('shows only the selected weekly agenda tab and removes disconnected events', () => {
  const open = jest.fn();
  const anchor = new Date(2026, 10, 29, 12);
  const google = { calendarId: 'google:test', id: 'google:a', title: 'Trip',
    startDate: new Date(2026, 10, 28), endDate: new Date(2026, 11, 2), allDay: true };
  const apple = { calendarId: 'icloud', id: 'series', title: 'Meeting', startDate: anchor,
    endDate: anchor, occurrenceStart: anchor };
  const later = { ...apple, startDate: google.endDate, endDate: google.endDate, occurrenceStart: google.endDate };
  const controls = { period: 14 as const, selectedDate: '2026-11-29', onOpenEvents: open, onPeriodChange: jest.fn() };
  const screen = (linkedEvents: DeviceEvent[]) => <CalendarAgendaSummary controls={controls}
    today={anchor} accent="#777777" linkedEvents={linkedEvents} />;
  let tree!: ReactTestRenderer;
  try {
    saveCanvasEvents('2026-11-29', [{ id: 'diary', title: 'Diary', important: true }]);
    act(() => { tree = create(screen([google, apple, later])); });
    act(() => { toggleLinkedEventStar(google); toggleLinkedEventStar(apple); });
    for (const source of ['main', 'gmail', 'ios']) {
      const visible = tree.root.findByProps({ testID: `calendar-agenda-count-${source}` }).props.children;
      expect(visible).toMatch(/1/);
      expect(visible).not.toMatch(/Gmail|iOS/);
    }
    act(() => tree.root.findByProps({ testID: 'calendar-agenda-summary' }).props.onPress());
    const item = (event: DeviceEvent) => 'calendar-agenda-item-' + linkedEventKey(event);
    const select = (tab: string) => act(() =>
      tree.root.findByProps({ testID: `weekly-agenda-tab-${tab}`, accessibilityRole: 'tab' }).props.onPress());
    expect(tree.root.findByProps({ testID: 'calendar-agenda-item-diary' })).toBeDefined();
    expect(tree.root.findAllByProps({ testID: item(google) })).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: item(apple) })).toHaveLength(0);
    select('gmail');
    expect(tree.root.findAllByProps({ testID: 'calendar-agenda-item-diary' })).toHaveLength(0);
    expect(tree.root.findByProps({ testID: item(google) })).toBeDefined();
    expect(tree.root.findAllByProps({ testID: item(apple) })).toHaveLength(0);
    act(() => tree.update(screen([{ ...google, title: 'Updated trip' }, apple, later])));
    expect(tree.root.findByProps({ testID: item(google) }).findAllByProps({ children: 'Updated trip' }).length).toBeGreaterThan(0);
    select('ios');
    expect(tree.root.findAllByProps({ testID: item(google) })).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: item(later) })).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'calendar-agenda-item-diary' })).toHaveLength(0);
    select('main');
    expect(tree.root.findByProps({ testID: 'calendar-agenda-item-diary' })).toBeDefined();
    expect(tree.root.findAllByProps({ testID: item(apple) })).toHaveLength(0);
    select('ios');
    act(() => tree.root.findByProps({ testID: item(apple) }).props.onPress());
    expect(open).toHaveBeenCalledWith('2026-11-29', 'calendar');
    act(() => tree.root.findByProps({ testID: 'calendar-agenda-summary' }).props.onPress());
    const appleStarId = 'calendar-agenda-star-' + linkedEventKey(apple);
    const appleStar = tree.root.findAllByType(ImportantEventStar).find(node => node.props.testID === appleStarId)!;
    act(() => appleStar.props.onPress());
    expect(tree.root.findAllByType(ImportantEventStar).some(node => node.props.testID === appleStarId)).toBe(false);
    expect(localStorageClient.getJson<string[]>('pokit:linked-calendar-stars-v1')).toEqual([linkedEventKey(google)]);
    expect(tree.root.findByProps({ testID: item(apple) })).toBeDefined();
    act(() => tree.update(screen([])));
    expect(tree.root.findAllByProps({ testID: 'calendar-agenda-count-gmail' })).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'calendar-agenda-count-ios' })).toHaveLength(0);
    expect(tree.root.findByProps({ testID: 'calendar-agenda-count-main' }).props.children).toMatch(/1/);
    expect(tree.root.findAllByProps({ testID: item(apple) })).toHaveLength(0);
  } finally {
    act(() => tree?.unmount());
    localStorageClient.removeItem('pokit:linked-calendar-stars-v1');
    saveCanvasEvents('2026-11-29', []);
  }
});

it('uses the selected dark calendar ink for the compact agenda', () => {
  const today = new Date(2026, 11, 5, 12);
  const theme = { ink: '#EEE6D8', rule: '#51687A', accent: '#BAA57B' };
  const controls = { period: 28 as const, selectedDate: '2026-12-05', onPeriodChange: jest.fn(),
    onOpenEvents: jest.fn(), agendaSummaryTheme: theme };
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<CalendarAgendaSummary controls={controls} today={today} accent={theme.accent} onAdd={jest.fn()} />); });
  try {
    expect(tree.root.findByProps({ testID: 'calendar-agenda-range' }).props.style)
      .toContainEqual({ color: theme.ink });
    const add = tree.root.findByProps({ testID: 'calendar-quick-add' });
    expect(add.findAllByProps({ stroke: theme.accent }).length).toBeGreaterThan(0);
    expect(add.findAllByProps({ fill: theme.ink }).length).toBeGreaterThan(0);
  } finally {
    act(() => tree.unmount());
  }
});
