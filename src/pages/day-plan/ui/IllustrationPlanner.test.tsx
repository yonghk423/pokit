import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { StyleSheet, Text, View } from 'react-native';
import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';
import { tapHaptic } from '@shared/lib/haptics/tapHaptic';
import { readCanvasEvents, saveCanvasEvents } from '../model/heroCanvasEvents';
import { IllustrationPlanner } from './IllustrationPlanner';

jest.mock('@features/subscriptions/model/subscriptionStore', () => ({ selectIsPro: () => false }));
jest.mock('@shared/ui/native-hhmm-wheel-picker/NativeHhmmWheelPicker', () => ({ NativeHhmmWheelPicker: () => null }));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
  FadeInDown: { duration: () => ({ withInitialValues: () => ({ reduceMotion: () => undefined }) }) },
  ReduceMotion: { System: 'system' },
  Easing: { inOut: () => undefined, cubic: () => undefined },
  useSharedValue: (value: number) => require('react').useRef({ value }).current,
  useAnimatedStyle: (style: () => unknown) => style(),
  withTiming: (value: number) => value,
}));

jest.mock('@shared/ui/app-modal', () => ({ AppModal: ({ children }: { children: unknown }) => children }));

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 34 }) }));

jest.mock('./CalendarRangePlans', () => ({
  PlanContext: jest.requireActual('react').createContext([]),
  PlanAccentContext: jest.requireActual('react').createContext('#ffffff'),
  markerColor: (base: string) => base,
}));
jest.mock('./HeroCalendarPhoto', () => ({ HeroCalendarPhoto: () => null }));
jest.mock('@shared/lib/haptics/tapHaptic', () => ({ tapHaptic: jest.fn() }));

it('reads events across months, keeps events after unstar and opens the selected event day', () => {
  const birthday = { id: 'birthday', title: 'Birthday', important: true };
  const open = jest.fn();
  const selectPeriod = jest.fn();
  const anchor = new Date(2026, 10, 29, 12);
  saveCanvasEvents('2026-12-01', [birthday, { id: 'ordinary', title: 'Shopping' }]);
  saveCanvasEvents('2026-12-07', [{ ...birthday, title: 'Outside range' }]);
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<IllustrationPlanner controls={{ period: 14, selectedDate: '2026-12-01', onOpenEvents: open, onPeriodChange: selectPeriod }}
    agendaSurface={{ paper: '#E8F3FAEF', ink: '#345B70' }} anchor={anchor} today={new Date(2026, 11, 3, 12)} width={350} diaries={[]} linkedEvents={[]} ink="#28231D" onMove={jest.fn()} onSelectDate={jest.fn()} />); });
  try {
    const labels = (title: string) => tree.root.findAllByType(Text).filter(node => node.props.children === title);
    expect(labels('Shopping')).toHaveLength(1);
    expect(labels('Outside range')).toHaveLength(0);
    expect(labels('Birthday')).toHaveLength(1);
    expect(StyleSheet.flatten(labels('Birthday')[0].props.style).color).toBe('#345B70');
    const agenda = tree.root.findByProps({ testID: 'planner-agenda' });
    expect((StyleSheet.flatten(agenda.props.style)?.backgroundColor ?? 'transparent')).toBe('#E8F3FAEF');
    const row = tree.root.findByProps({ testID: 'illustration-planner-event-2026-12-01-birthday' });
    const star = tree.root.findByProps({ testID: 'illustration-planner-star-2026-12-01-birthday', accessibilityRole: 'checkbox' });
    act(() => star.props.onPress());
    expect(tree.root.findAllByProps({ testID: 'illustration-planner-star-2026-12-01-birthday' })).toHaveLength(0);
    expect(readCanvasEvents('2026-12-01')[0].important).toBe(false);
    expect(open).not.toHaveBeenCalled();
    act(() => row.props.onPress());
    expect(open).toHaveBeenCalledWith('2026-12-01');
    const oneDay = tree.root.findByProps({ testID: 'illustration-planner-period-1D' });
    act(() => oneDay.props.onPress());
    expect(selectPeriod).toHaveBeenCalledWith(1, '2026-12-01');
    act(() => saveCanvasEvents('2026-12-01', [{ ...birthday, important: false }]));
    expect(labels('Birthday')).toHaveLength(1);
  } finally {
    act(() => tree.unmount());
    saveCanvasEvents('2026-12-01', []);
    saveCanvasEvents('2026-12-07', []);
  }
});

it('shows the full current week in day view, including events in the adjacent month', () => {
  const day = new Date(2027, 0, 1, 12);
  saveCanvasEvents('2026-12-28', [{ id: 'monday', title: 'December event' }]);
  saveCanvasEvents('2027-01-04', [{ id: 'outside', title: 'Next week' }]);
  let tree!: ReactTestRenderer;
  try {
    act(() => { tree = create(<IllustrationPlanner controls={{ period: 1, selectedDate: '2027-01-01',
      onOpenEvents: jest.fn(), onPeriodChange: jest.fn() }} anchor={day} today={day} width={350}
      diaries={[]} linkedEvents={[]} ink="#28231D" onSelectDate={jest.fn()} />); });
    expect(tree.root.findByProps({ testID: 'illustration-calendar-day-2027-01-01' }).props.accessibilityState.selected).toBe(true);
    expect(tree.root.findByProps({ testID: 'illustration-planner-event-2026-12-28-monday' })).toBeDefined();
    expect(tree.root.findAllByProps({ testID: 'illustration-planner-event-2027-01-04-outside' })).toHaveLength(0);
  } finally {
    act(() => tree?.unmount());
    saveCanvasEvents('2026-12-28', []);
    saveCanvasEvents('2027-01-04', []);
  }
});

it('shows only the current week in the agenda across all five layouts', () => {
  const anchor = new Date(2026, 10, 29, 12);
  saveCanvasEvents('2026-11-29', [{ id: 'previous-week', title: 'Previous week', important: true }]);
  saveCanvasEvents('2026-12-05', [{ id: 'selected-week', title: 'Selected week', important: true }]);
  saveCanvasEvents('2026-12-10', [{ id: 'next-week', title: 'Next week', important: true }]);
  const today = new Date(2026, 11, 3, 12);
  const linked = { id: 'external', calendarId: 'calendar', title: 'Linked event this week',
    startDate: today, endDate: today };
  const screen = (period: 1 | 7 | 14 | 21 | 28, viewed = anchor) =>
    <IllustrationPlanner controls={{ period, selectedDate: getLocalDateKey(viewed),
      onOpenEvents: jest.fn(), onPeriodChange: jest.fn() }} anchor={viewed} today={today} width={350}
      diaries={[]} linkedEvents={[]} agendaLinkedEvents={[linked]} ink="#28231D" onMove={jest.fn()} onSelectDate={jest.fn()} />;
  let tree!: ReactTestRenderer;
  act(() => { tree = create(screen(1)); });
  try {
    for (const period of [1, 7, 14, 21, 28] as const) {
      for (const month of [anchor, new Date(2027, 0, 3, 12)]) {
        act(() => tree.update(screen(period, month)));
        expect(tree.root.findAllByProps({ testID: 'illustration-planner-event-2026-11-29-previous-week' })).toHaveLength(0);
        expect(tree.root.findByProps({ testID: 'illustration-planner-event-2026-12-05-selected-week' })).toBeDefined();
        expect(tree.root.findAllByProps({ children: linked.title })).toHaveLength(0);
        const title = tree.root.findByProps({ testID: 'planner-agenda-title' }).props.accessibilityLabel;
        expect(title).toContain('iOS 1');
        expect(title).not.toContain('Gmail');
        expect(tree.root.findAllByProps({ testID: 'illustration-planner-event-2026-12-10-next-week' })).toHaveLength(0);
        const select = (tab: string) => act(() =>
          tree.root.findByProps({ testID: `weekly-agenda-tab-${tab}`, accessibilityRole: 'tab' }).props.onPress());
        select('ios');
        expect(tree.root.findAllByProps({ children: linked.title }).length).toBeGreaterThan(0);
        expect(tree.root.findAllByProps({ testID: 'illustration-planner-event-2026-12-05-selected-week' })).toHaveLength(0);
        select('main');
      }
    }
  } finally {
    act(() => tree.unmount());
    for (const date of ['2026-11-29', '2026-12-05', '2026-12-10']) saveCanvasEvents(date, []);
  }
});

it('keeps events hidden until each period has a measured layout and then shows only the matching presentation', () => {
  const anchor = new Date(2026, 10, 29, 12);
  const props = { anchor, today: anchor, width: 340, ink: '#222', diaries: [], linkedEvents: [], onMove: jest.fn(), onSelectDate: jest.fn() };
  const render = (period: 7 | 14 | 21 | 28, selectedDate = '2026-11-29') => <IllustrationPlanner {...props} controls={{
    period, selectedDate, onOpenEvents: jest.fn(), onPeriodChange: jest.fn(),
  }} />;
  let tree!: ReactTestRenderer;
  saveCanvasEvents('2026-11-29', [{ id: 'event', title: 'Event', important: true }]);
  act(() => { tree = create(render(7)); });
  const agenda = () => tree.root.findByProps({ testID: 'planner-agenda-container' });
  const summaries = () => tree.root.findAllByProps({ testID: 'calendar-agenda-summary' });
  const measure = (id: string, height: number) => tree.root.findByProps({ testID: id }).props.onLayout({ nativeEvent: { layout: { height } } });
  try {
    for (const period of [7, 14, 21, 28, 14, 7, 28] as const) {
      act(() => tree.update(render(period)));
      expect(agenda().props.accessibilityElementsHidden).toBe(true);
      expect(StyleSheet.flatten(agenda().props.style).opacity).toBe(0);
      expect(summaries().length).toBeGreaterThan(0);
      const grid = 24 + period / 7 * 58;
      act(() => { measure('planner-body', 300); measure('planner-weekdays', 24); measure('planner-agenda', 170); });
      expect(agenda().props.accessibilityElementsHidden).toBe(true);
      act(() => measure('planner-date-grid', grid));
      const compact = grid + 170 > 301;
      expect(agenda().props.accessibilityElementsHidden).toBe(compact);
      expect(summaries().length > 0).toBe(compact);
      const toggle = () => tree.root.findByProps({ testID: 'planner-agenda-toggle', accessibilityRole: 'button' }).props.onPress();
      act(toggle);
      act(() => measure('planner-agenda', 0));
      act(toggle);
      expect(agenda().props.accessibilityElementsHidden).toBe(compact);
      expect(summaries().length > 0).toBe(compact);
      const scroll = () => tree.root.findByProps({ testID: 'planner-scroll' }).props;
      act(() => scroll().onContentSizeChange(340, 240));
      expect(scroll().scrollEnabled).toBe(false);
      act(() => scroll().onContentSizeChange(340, 350));
      expect(scroll().scrollEnabled).toBe(true);
      act(() => measure('planner-body', 600));
      expect(agenda().props.accessibilityElementsHidden).toBe(false);
      expect(summaries()).toHaveLength(0);
    }
  } finally {
    act(() => tree.unmount());
    saveCanvasEvents('2026-11-29', []);
  }
});

it('saves a compact-view quick event on the chosen date and adds it to the same agenda', () => {
  const anchor = new Date(2026, 10, 29, 12);
  const open = jest.fn();
  const screen = (selectedDate: string, today = anchor) => <IllustrationPlanner controls={{ period: 28, selectedDate,
    onOpenEvents: open, onPeriodChange: jest.fn() }} anchor={anchor} today={today}
    width={350} diaries={[]} linkedEvents={[]} ink="#28231D" onSelectDate={jest.fn()} />;
  let tree!: ReactTestRenderer;
  act(() => { tree = create(screen('2026-11-29')); });
  const node = (id: string) => tree.root.findByProps({ testID: id });
  try {
    act(() => {
      for (const [id, height] of [['planner-body', 250], ['planner-weekdays', 24], ['planner-date-grid', 216], ['planner-agenda', 150]] as const) {
        node(id).props.onLayout({ nativeEvent: { layout: { height } } });
      }
    });
    jest.mocked(tapHaptic).mockClear();
    act(() => node('calendar-quick-add').props.onPress());
    expect(tapHaptic).toHaveBeenLastCalledWith();
    expect(node('calendar-event-save').props.disabled).toBe(true);
    act(() => node('calendar-event-date').props.onPress());
    act(() => node('polaroid-date-next').props.onPress());
    act(() => node('polaroid-date-day-5').props.onPress());
    act(() => node('calendar-event-title').props.onChangeText('  Family dinner  '));
    const draftStar = tree.root.findByProps({ testID: 'calendar-event-important', accessibilityRole: 'checkbox' });
    act(() => draftStar.props.onPress());
    act(() => node('calendar-event-time').props.onPress());
    expect(tapHaptic).toHaveBeenLastCalledWith();
    const columns = node('calendar-event-time-wheel').findAllByType(View)
      .filter(column => column.props.accessibilityRole === 'adjustable');
    expect(columns.map(column => column.props.accessibilityValue.text).slice(1)).toEqual(['9', '00']);
    act(() => columns.forEach(column => column.props.onAccessibilityAction({ nativeEvent: { actionName: 'increment' } })));
    jest.mocked(tapHaptic).mockClear();
    act(() => node('calendar-event-save').props.onPress());
    expect(tapHaptic).not.toHaveBeenCalled();
    expect(readCanvasEvents('2026-11-29')).toEqual([]);
    const [event] = readCanvasEvents('2026-12-05');
    expect(event).toMatchObject({ title: 'Family dinner', time: '22:01', important: true });
    expect(open).not.toHaveBeenCalled();
    act(() => tree.update(screen('2026-12-05', new Date(2026, 11, 3, 12))));
    expect(node('planner-scroll').findAllByProps({ testID: 'calendar-agenda-summary' })).toHaveLength(0);
    act(() => node('calendar-agenda-summary').props.onPress());
    act(() => node('calendar-agenda-item-' + event.id).props.onPress());
    expect(open).toHaveBeenCalledWith('2026-12-05');
  } finally {
    act(() => tree.unmount());
    saveCanvasEvents('2026-12-05', []);
  }
});

it.each([false, true])('uses the available space for taller cream 4W cells (thumbnail %s)', preview => {
  const anchor = new Date(2026, 11, 1, 12);
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<IllustrationPlanner preview={preview} gridRule="#D9CFBC" anchor={anchor} today={anchor}
      width={328} ink="#373127" diaries={[]} linkedEvents={[]} onSelectDate={jest.fn()}
      controls={{ period: 28, selectedDate: '2026-12-01', onOpenEvents: jest.fn(), onPeriodChange: jest.fn() }} />);
  });
  const measure = (id: string, height: number) =>
    tree.root.findByProps({ testID: id }).props.onLayout({ nativeEvent: { layout: { height } } });
  const minHeight = () => StyleSheet.flatten(
    tree.root.findAllByProps({ testID: 'illustration-calendar-day-2026-12-01' })[0].props.style,
  ).minHeight;
  try {
    act(() => { measure('planner-weekdays', 24); measure('planner-body', 350); });
    expect(minHeight()).toBe(60);
    act(() => measure('planner-body', 550));
    expect(minHeight()).toBe(84);
    expect(tree.root.findAllByProps({ testID: 'calendar-agenda-summary' }).length).toBeGreaterThan(0);
  } finally {
    act(() => tree.unmount());
  }
});

it.each([7, 28] as const)('pins overflowing café agendas below the artwork at %i days', period => {
  const onCafeSpace = jest.fn();
  const anchor = new Date(2026, 11, 13);
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<IllustrationPlanner cafe onCafeSpace={onCafeSpace} anchor={anchor} today={anchor} width={340} ink="#222"
      diaries={[]} linkedEvents={[]} onMove={jest.fn()} onSelectDate={jest.fn()}
      controls={{ period, selectedDate: '2026-12-13', onOpenEvents: jest.fn(), onPeriodChange: jest.fn() }} />);
  });
  try {
    const node = (testID: string) => tree.root.findByProps({ testID });
    act(() => {
      node('planner-body').props.onLayout({ nativeEvent: { layout: { height: 300 } } });
      node('planner-weekdays').props.onLayout({ nativeEvent: { layout: { height: 24 } } });
      node('planner-agenda').props.onLayout({ nativeEvent: { layout: { height: 460 } } });
    });
    act(() => node('planner-date-grid').props.onLayout({ nativeEvent: { layout: { height: 180 } } }));
    expect(onCafeSpace).toHaveBeenLastCalledWith(68);
    expect(node('planner-agenda-container').props.accessibilityElementsHidden).toBe(true);
    expect(tree.root.findAllByProps({ testID: 'calendar-agenda-summary' })).not.toHaveLength(0);
  } finally { act(() => tree.unmount()); }
});
