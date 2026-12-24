import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { AppState, Keyboard, StyleSheet, Text, View } from 'react-native';
import { withTiming } from 'react-native-reanimated';
import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';
import { AppPresentationReadyContext } from '@shared/lib/app-presentation';
import { clearPokitLocalStorage, localStorageClient } from '@shared/lib/storage/localStorageClient';
import { finishCalendarIntroStep, initializeDiaryWritingGuide, markCalendarPanelOpened, readCalendarIntro, subscribeDiaryWritingGuide } from '@shared/lib/storage/diaryWritingGuideStorage';
import { useSyncExternalStore } from 'react';
import { tapHaptic } from '@shared/lib/haptics/tapHaptic';
import { readCanvasEvents, saveCanvasEvents } from '../model/heroCanvasEvents';
import { POSTER_COLLECTION_THEMES } from '../model/posterCollectionThemes';
import { IllustrationPlanner } from './IllustrationPlanner';

jest.mock('@features/subscriptions/model/subscriptionStore', () => ({ selectIsPro: () => false }));
jest.mock('@shared/ui/native-hhmm-wheel-picker/NativeHhmmWheelPicker', () => ({ NativeHhmmWheelPicker: () => null }));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
  FadeInDown: { duration: () => ({ withInitialValues: () => ({ reduceMotion: () => undefined }) }) },
  ReduceMotion: { System: 'system' },
  Easing: { inOut: () => undefined, cubic: () => undefined },
  useSharedValue: (value: number) => jest.requireActual('react').useRef({ value, set(next: number) { this.value = next; } }).current,
  useAnimatedStyle: (style: () => unknown) => style(),
  withTiming: jest.fn((value: number) => value),
}));

jest.mock('@shared/ui/app-modal', () => ({ AppModal: ({ children }: { children: unknown }) => children }));

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 34 }) }));

jest.mock('./CalendarRangePlans', () => ({
  PlanContext: jest.requireActual('react').createContext([]),
  PlanAccentContext: jest.requireActual('react').createContext('#ffffff'),
  markerColor: (base: string) => base,
}));
jest.mock('@shared/lib/haptics/tapHaptic', () => ({ tapHaptic: jest.fn() }));

const previousAppState = AppState.currentState;
afterEach(clearPokitLocalStorage);

it('keeps the winter café 2W photo frameless while loading and after display', () => {
  const today = new Date(2026, 11, 25, 12);
  const date = '2026-12-25';
  const ink = '#FFF8E8';
  const onSelectDate = jest.fn();
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<IllustrationPlanner winterCafe anchor={today} today={today} width={370} ink={ink}
      diaries={[{ id: 'diary', date, title: '', characterId: 'protagonist-1', createdAt: 1, updatedAt: 1,
        scenes: [{ id: 'photo', image: '05-work', artworkUri: 'file:///winter.jpg', title: '', memo: '', time: '', todos: [], paper: '', pen: '' }] }]}
      linkedEvents={[]} onSelectDate={onSelectDate}
      controls={{ period: 14, selectedDate: date, onPeriodChange: jest.fn(), onOpenEvents: jest.fn() }} />);
  });
  try {
    const photo = tree.root.findByProps({ uri: 'file:///winter.jpg' });
    const frame = () => StyleSheet.flatten(photo.parent!.props.style);
    const surface = () => StyleSheet.flatten(photo.findAllByType(View)[0].props.style);
    const skeleton = photo.findByProps({ testID: 'calendar-photo-skeleton' });
    const style = StyleSheet.flatten(skeleton.props.style);
    expect(style.backgroundColor).toBe(ink);
    expect(style.opacity).toBeGreaterThan(0);
    expect(style.opacity).toBeLessThan(0.2);
    expect(skeleton.props.pointerEvents).toBe('none');
    const initial = frame();
    expect(initial.width).toBe(initial.height);
    expect(initial.backgroundColor).toBe('transparent');
    expect(initial.padding ?? 0).toBe(0);
    expect(surface().backgroundColor ?? 'transparent').toBe('transparent');
    act(() => tree.root.findByProps({ testID: 'illustration-calendar-day-' + date }).props.onPress());
    expect(onSelectDate).toHaveBeenCalledWith(date);
    act(() => photo.findAll(node => !!node.props.onDisplay && !!node.props.source)[0].props.onDisplay());
    expect(photo.findAllByProps({ testID: 'calendar-photo-skeleton' })).toHaveLength(0);
    expect(frame()).toEqual(initial);
    expect(surface().backgroundColor ?? 'transparent').toBe('transparent');
  } finally { act(() => tree.unmount()); }
});

it.each([
  ['village', { village: true, gridRule: '#ccc' }],
  ['winter café', { winterCafe: true }],
  ['poster', { posterDateStyle: POSTER_COLLECTION_THEMES[0] }],
] as const)('keeps the %s date mark on today when another diary is opened', (_, theme) => {
  const onSelectDate = jest.fn();
  const anchor = new Date(2026, 11, 23, 12);
  const calendar = (selectedDate: string, today = anchor) => <IllustrationPlanner {...theme}
    anchor={anchor} today={today} width={350} ink="#222" diaries={[]} linkedEvents={[]}
    onSelectDate={onSelectDate} controls={{ period: 7, selectedDate, onPeriodChange: jest.fn(), onOpenEvents: jest.fn() }} />;
  let tree!: ReactTestRenderer;
  const day = (date: string) => tree.root.findByProps({ testID: `illustration-calendar-day-${date}` });
  const marked = (date: string) => day(date).findAllByType(View).some(view =>
    StyleSheet.flatten(view.props.style)?.borderWidth === 1
  ) || day(date).findAllByProps({ testID: 'poster-calendar-selected-date' }).length > 0;
  act(() => { tree = create(calendar('2026-12-23')); });
  try {
    act(() => day('2026-12-22').props.onPress());
    expect(onSelectDate).toHaveBeenCalledWith('2026-12-22');
    act(() => tree.update(calendar('2026-12-22')));
    expect(marked('2026-12-23')).toBe(true);
    expect(marked('2026-12-22')).toBe(false);
    act(() => tree.update(calendar('2026-12-22', new Date(2026, 11, 24))));
    expect(marked('2026-12-23')).toBe(false);
    expect(marked('2026-12-24')).toBe(true);
    act(() => tree.update(calendar('2026-12-22', new Date(2027, 0, 22))));
    expect(marked('2026-12-22')).toBe(false);
  } finally {
    act(() => tree.unmount());
  }
});

it.each([
  ['village', { village: true, gridRule: '#ccc' }],
  ['café', { cafe: true }],
  ['winter café', { winterCafe: true }],
] as const)('centers the %s month between equal control widths even when the agenda is collapsed', (_, theme) => {
  const anchor = new Date(2026, 8, 1, 12);
  const render = (agendaCollapsed: boolean) => <IllustrationPlanner {...theme}
    anchor={anchor} today={anchor} width={288} ink="#222" diaries={[]} linkedEvents={[]}
    onMove={jest.fn()} onSelectDate={jest.fn()} controls={{
      period: 14, selectedDate: '2026-09-01', onOpenEvents: jest.fn(), onPeriodChange: jest.fn(), agendaCollapsed,
    }} />;
  let tree!: ReactTestRenderer;
  act(() => { tree = create(render(false)); });
  try {
    for (const collapsed of [false, true]) {
      if (collapsed) act(() => tree.update(render(true)));
      const month = tree.root.find(node => node.type === Text && [node.props.children].flat().join('') === 'September 2026');
      const toggle = tree.root.findByProps({ testID: 'planner-agenda-toggle' });
      expect(toggle.props.accessibilityState.expanded).toBe(!collapsed);
      expect(StyleSheet.flatten(month.props.style)).toMatchObject({
        textAlign: 'center', marginStart: StyleSheet.flatten(toggle.props.style).width,
      });
      expect(month.props.adjustsFontSizeToFit).toBe(true);
    }
  } finally {
    act(() => tree.unmount());
  }
});

function startCalendarIntro() {
  initializeDiaryWritingGuide();
  AppState.currentState = 'active';
  markCalendarPanelOpened('notes');
  markCalendarPanelOpened('plans');
}

function resetCalendarIntro() {
  AppState.currentState = previousAppState;
  localStorageClient.removeItem('pokit:calendar-notes-opened-v1');
  localStorageClient.removeItem('pokit:calendar-plans-opened-v1');
  localStorageClient.removeItem('pokit:calendar-intro:v2');
}

it.each([['1W', 7], ['4W', 28], ['timeout', null]] as const)(
  'teaches the range buttons on the live 2W calendar and advances after %s', (label, days) => {
    jest.useFakeTimers();
    startCalendarIntro();
    const change = jest.fn();
    const today = new Date(2026, 11, 20);
    function Screen() {
      const calendarIntro = useSyncExternalStore(subscribeDiaryWritingGuide, readCalendarIntro);
      return <AppPresentationReadyContext.Provider value>
        <IllustrationPlanner anchor={today} today={today} width={320} ink="#222" diaries={[]} linkedEvents={[]}
          gridRule="#aaa" onMove={jest.fn()} onSelectDate={jest.fn()} controls={{
            period: 14, selectedDate: '2026-12-20', onOpenEvents: jest.fn(), onPeriodChange: change, calendarIntro,
          }} />
      </AppPresentationReadyContext.Provider>;
    }
    let tree!: ReactTestRenderer;
    const tab = (name: string) => tree.root.findByProps({ testID: `illustration-planner-period-${name}` });
    try {
      act(() => { tree = create(<Screen />); });
      expect(tree.root.findByProps({ testID: 'calendar-period-guide' }).props.pointerEvents).toBe('none');
      expect(tab('2W').props.accessibilityState.selected).toBe(true);
      for (const name of ['1W', '4W']) expect(tab(name).findByProps({ testID: 'calendar-guide-ring' })).toBeDefined();
      expect(tree.root.findAllByProps({ testID: 'calendar-quick-add-guide' })).toHaveLength(0);
      if (days) {
        act(() => tab(label).props.onPress());
        expect(change).toHaveBeenCalledWith(days, '2026-12-20');
      } else {
        const changeState = jest.mocked(AppState.addEventListener).mock.calls.filter(([event]) => event === 'change').at(-1)![1];
        act(() => changeState('background'));
        act(() => { jest.advanceTimersByTime(30000); });
        expect(readCalendarIntro()).toBe('period');
        act(() => changeState('active'));
        act(() => { jest.advanceTimersByTime(7000); });
        expect(change).not.toHaveBeenCalled();
      }
      expect(readCalendarIntro()).toBe('quickAdd');
      expect(tree.root.findAllByProps({ testID: 'calendar-period-guide' })).toHaveLength(0);
    } finally {
      act(() => tree?.unmount());
      resetCalendarIntro();
      jest.useRealTimers();
    }
  },
);

it.each([false, true])('guides only the visible add button and opens the editor directly (compact %s)', compact => {
  jest.useFakeTimers();
  startCalendarIntro();
  finishCalendarIntroStep('period');
  const select = jest.fn();
  const today = new Date(2026, 11, 20);
  const screen = (ready: boolean, collapsed = false, preview = false) =>
    <AppPresentationReadyContext.Provider value={ready}>
      <IllustrationPlanner preview={preview} anchor={today} today={today} width={320} ink="#222"
        diaries={[]} linkedEvents={[]} onSelectDate={select}
        controls={{ period: 7, selectedDate: '2026-12-20', onOpenEvents: select, onPeriodChange: jest.fn(),
          agendaCollapsed: collapsed, calendarIntro: 'quickAdd' }} />
    </AppPresentationReadyContext.Provider>;
  let tree!: ReactTestRenderer;
  const node = (testID: string) => tree.root.findByProps({ testID });
  const measure = (id: string, height: number) => node(id).props.onLayout({ nativeEvent: { layout: { height } } });
  const hasGuide = () => tree.root.findAllByProps({ testID: 'calendar-quick-add-guide' }).length > 0;
  try {
    act(() => { tree = create(screen(false)); });
    act(() => { measure('planner-body', 320); measure('planner-weekdays', 24); measure('planner-agenda', 150); });
    act(() => measure('planner-grid-measure', compact ? 240 : 90));
    act(() => { jest.advanceTimersByTime(8000); });
    expect(hasGuide()).toBe(false);
    act(() => tree.update(screen(true, true)));
    act(() => { jest.advanceTimersByTime(8000); });
    expect(hasGuide()).toBe(false);
    act(() => tree.update(screen(true, false, true)));
    act(() => { jest.advanceTimersByTime(8000); });
    expect(readCalendarIntro()).toBe('quickAdd');
    act(() => tree.update(screen(true)));
    act(() => { jest.advanceTimersByTime(700); });
    expect(hasGuide()).toBe(true);
    expect(node('calendar-quick-add-guide').props.pointerEvents).toBe('none');
    expect(node('calendar-quick-add').props.accessibilityHint).toBeTruthy();
    expect(node('planner-agenda-container').props.accessibilityElementsHidden).toBe(compact);
    act(() => node('calendar-quick-add').props.onPress());
    expect(readCalendarIntro()).toBe('connect');
    expect(select).not.toHaveBeenCalled();
    expect(node('calendar-event-editor')).toBeDefined();
  } finally {
    act(() => tree?.unmount());
    resetCalendarIntro();
    jest.useRealTimers();
  }
});

it.each([false, true])('follows quick add with a guide to the calendar tabs (compact %s)', compact => {
  jest.useFakeTimers();
  startCalendarIntro();
  finishCalendarIntroStep('period');
  const today = new Date(2026, 11, 20);
  function Screen() {
    const calendarIntro = useSyncExternalStore(subscribeDiaryWritingGuide, readCalendarIntro);
    return <AppPresentationReadyContext.Provider value>
      <IllustrationPlanner anchor={today} today={today} width={320} ink="#222" diaries={[]} linkedEvents={[]} onSelectDate={jest.fn()}
        controls={{ period: 7, selectedDate: '2026-12-20', onOpenEvents: jest.fn(), onPeriodChange: jest.fn(), calendarIntro }} />
    </AppPresentationReadyContext.Provider>;
  }
  let tree!: ReactTestRenderer;
  const node = (testID: string) => tree.root.findByProps({ testID });
  const measure = (id: string, height: number) => node(id).props.onLayout({ nativeEvent: { layout: { height } } });
  const wait = (ms: number) => act(() => { jest.advanceTimersByTime(ms); });
  try {
    act(() => { tree = create(<Screen />); });
    act(() => { measure('planner-body', 320); measure('planner-weekdays', 24); measure('planner-agenda', 150); });
    act(() => measure('planner-grid-measure', compact ? 240 : 90));
    wait(700);
    expect(node('calendar-quick-add-guide')).toBeDefined();
    wait(7000);
    wait(700);
    expect(tree.root.findAllByProps({ testID: 'calendar-quick-add-guide' })).toHaveLength(0);
    expect(node('calendar-connect-guide').props.pointerEvents).toBe('none');
    if (compact) act(() => node('calendar-agenda-summary').props.onPress());
    const tabs = tree.root.findAllByProps({ testID: 'weekly-agenda-tab-gmail', accessibilityRole: 'tab' });
    const google = tabs.find(tab => tab.props.accessibilityHint);
    expect(google).toBeDefined();
    expect(tree.root.findAllByProps({ testID: 'weekly-agenda-tab-ios' }).some(tab => tab.props.accessibilityHint)).toBe(true);
    if (compact) act(() => google!.props.onPress());
    else wait(7000);
    expect(readCalendarIntro()).toBeUndefined();
    expect(tree.root.findAllByProps({ testID: 'calendar-connect-guide' })).toHaveLength(0);
    if (compact) {
      const sheet = tree.root.findByProps({ accessibilityViewIsModal: true });
      expect(sheet.findByProps({ testID: 'weekly-agenda-open-settings' })).toBeDefined();
    }
  } finally {
    act(() => tree?.unmount());
    resetCalendarIntro();
    jest.useRealTimers();
  }
});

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
        expect(tree.root.findByProps({ testID: 'planner-agenda-title' }).props.children).toBe('11/30–12/6');
        for (const source of ['main', 'ios']) {
          const tab = tree.root.findByProps({ testID: `weekly-agenda-tab-${source}` });
          expect(tab.findByProps({ testID: `calendar-agenda-count-${source}` }).props.children).toBe('1');
        }
        expect(tree.root.findAllByProps({ testID: 'calendar-agenda-count-gmail' })).toHaveLength(0);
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

it('keeps the last measured agenda until the next period fits or overflows', () => {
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
    expect(agenda().props.accessibilityElementsHidden).toBe(true);
    expect(summaries()).toHaveLength(0);
    act(() => { measure('planner-body', 320); measure('planner-weekdays', 24); measure('planner-agenda', 170); });
    const gridNode = tree.root.findByProps({ testID: 'planner-date-grid' });
    let previousCompact: boolean | undefined;
    for (const period of [7, 14, 21, 28, 14, 7, 28] as const) {
      act(() => tree.update(render(period)));
      expect(tree.root.findByProps({ testID: 'planner-date-grid' })).toBe(gridNode);
      if (previousCompact !== undefined) {
        expect(agenda().props.accessibilityElementsHidden).toBe(previousCompact);
        expect(summaries().length > 0).toBe(previousCompact);
      }
      const grid = 24 + period / 7 * 58;
      act(() => measure('planner-grid-measure', grid));
      const compact = grid + 170 > 321;
      previousCompact = compact;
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
    }
    act(() => measure('planner-body', 600));
    expect(agenda().props.accessibilityElementsHidden).toBe(false);
    expect(summaries()).toHaveLength(0);
  } finally {
    act(() => tree.unmount());
    saveCanvasEvents('2026-11-29', []);
  }
});

it('only hints at slow switches and ignores late grid measurements after rapid taps', () => {
  jest.useFakeTimers();
  const anchor = new Date(2026, 11, 16);
  const onCafeSpace = jest.fn();
  const render = (period: 7 | 14 | 21 | 28) => <IllustrationPlanner cafe onCafeSpace={onCafeSpace}
    controls={{ period, selectedDate: '2026-12-16', onOpenEvents: jest.fn(), onPeriodChange: jest.fn() }}
    anchor={anchor} today={anchor} width={340} ink="#222" diaries={[]} linkedEvents={[]} onSelectDate={jest.fn()} />;
  let tree!: ReactTestRenderer;
  const node = (testID: string) => tree.root.findByProps({ testID });
  const layout = (height: number) => ({ nativeEvent: { layout: { height } } });
  const skeleton = () => tree.root.findAllByProps({ testID: 'planner-layout-skeleton' });
  const summary = () => tree.root.findAllByProps({ testID: 'calendar-agenda-summary' });
  try {
    act(() => { tree = create(render(7)); });
    act(() => {
      node('planner-body').props.onLayout(layout(420));
      node('planner-weekdays').props.onLayout(layout(22));
      node('planner-agenda').props.onLayout(layout(180));
    });
    act(() => node('planner-grid-measure').props.onLayout(layout(110)));
    act(() => tree.update(render(14)));
    const stale = node('planner-grid-measure').props.onLayout;
    act(() => jest.advanceTimersByTime(40));
    expect(skeleton()).toHaveLength(0);
    act(() => tree.update(render(21)));
    act(() => stale(layout(300)));
    expect(summary()).toHaveLength(0);
    expect(node('planner-agenda-container').props.pointerEvents).toBe('auto');
    act(() => jest.advanceTimersByTime(120));
    expect(skeleton().length).toBeGreaterThan(0);
    act(() => node('planner-grid-measure').props.onLayout(layout(260)));
    expect(skeleton()).toHaveLength(0);
    const compact = node('calendar-agenda-summary');
    expect(onCafeSpace).toHaveBeenLastCalledWith(108);
    act(() => tree.update(render(28)));
    expect(node('calendar-agenda-summary')).toBe(compact);
    expect(onCafeSpace).toHaveBeenLastCalledWith(108);
    act(() => node('planner-grid-measure').props.onLayout(layout(310)));
    act(() => stale(layout(100)));
    act(() => jest.advanceTimersByTime(200));
    expect(onCafeSpace).toHaveBeenLastCalledWith(58);
    expect(node('calendar-agenda-summary')).toBe(compact);
    expect(skeleton()).toHaveLength(0);
    act(() => tree.update(render(7)));
    jest.mocked(withTiming).mockClear();
    act(() => node('planner-grid-measure').props.onLayout(layout(110)));
    expect(withTiming).not.toHaveBeenCalledWith(110, expect.anything());
    expect(summary()).toHaveLength(0);
    expect(node('planner-agenda-container').props.accessibilityElementsHidden).toBe(false);
  } finally {
    act(() => tree?.unmount());
    jest.useRealTimers();
  }
});

it('opens quick add under the header and keeps the keyboard anchored above a long agenda', () => {
  jest.useFakeTimers();
  const date = new Date(2026, 11, 22, 12);
  const key = getLocalDateKey(date);
  const events = Array.from({ length: 33 }, (_, i) => ({ id: 'meeting-' + i, title: 'Meeting ' + i, important: true }));
  let tree!: ReactTestRenderer;
  const listen = jest.spyOn(Keyboard, 'addListener');
  const visible = jest.spyOn(Keyboard, 'isVisible').mockReturnValue(false);
  const node = (testID: string) => tree.root.findByProps({ testID });
  const measure = (id: string, height: number, y = 0) => node(id).props.onLayout({ nativeEvent: { layout: { height, y } } });
  try {
    saveCanvasEvents(key, events);
    act(() => {
      tree = create(<IllustrationPlanner winterCafe anchor={date} today={date} width={350} ink="#FFF8E8"
        controls={{ period: 14, selectedDate: key, onPeriodChange: jest.fn(), onOpenEvents: jest.fn() }}
        diaries={[]} linkedEvents={[]} onSelectDate={jest.fn()} />);
    });
    act(() => {
      measure('planner-body', 420);
      measure('planner-scroll', 420);
      measure('planner-weekdays', 24);
      measure('planner-agenda-header', 48);
      measure('planner-agenda', 220);
    });
    act(() => measure('planner-grid-measure', 140));
    // A longer list stays inline after a source tab is selected.
    act(() => node('weekly-agenda-tab-main').props.onPress());
    act(() => measure('planner-agenda', 1600));
    act(() => node('calendar-quick-add').props.onPress());
    const ids = tree.root.findAll(n => typeof n.type === 'string' && !!n.props.testID).map(n => n.props.testID);
    const editor = ids.indexOf('calendar-event-editor');
    expect(ids.indexOf('calendar-quick-add')).toBeGreaterThanOrEqual(0);
    expect(editor).toBeGreaterThan(ids.indexOf('calendar-quick-add'));
    expect(editor).toBeLessThan(ids.indexOf('weekly-agenda-tab-main'));
    expect(editor).toBeLessThan(ids.indexOf('illustration-planner-event-' + key + '-meeting-0'));
    const list = node('planner-scroll').instance;
    act(() => { measure('planner-quick-editor', 190, 188); jest.advanceTimersByTime(80); });
    expect(list.scrollTo).toHaveBeenLastCalledWith({ y: 0, animated: true });
    act(() => { measure('planner-quick-editor', 350, 188); jest.advanceTimersByTime(80); });
    expect(list.scrollTo).toHaveBeenLastCalledWith({ y: 130, animated: true });
    const showKeyboard = listen.mock.calls.find(([name]) => name === 'keyboardDidShow')![1];
    act(() => showKeyboard({} as never));
    expect(list.scrollTo).toHaveBeenLastCalledWith({ y: 188, animated: true });
    expect(node('planner-agenda-container').props.accessibilityElementsHidden).toBe(false);
    act(() => node('calendar-event-title').props.onChangeText('Draft'));
    act(() => node('calendar-event-cancel').props.onPress());
    expect(readCanvasEvents(key)).toHaveLength(events.length);
  } finally {
    act(() => tree?.unmount());
    listen.mockRestore();
    visible.mockRestore();
    jest.useRealTimers();
    saveCanvasEvents(key, []);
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
      for (const [id, height] of [['planner-body', 250], ['planner-weekdays', 24], ['planner-agenda', 150]] as const) {
        node(id).props.onLayout({ nativeEvent: { layout: { height } } });
      }
    });
    act(() => node('planner-grid-measure').props.onLayout({ nativeEvent: { layout: { height: 216 } } }));
    jest.mocked(tapHaptic).mockClear();
    act(() => node('calendar-quick-add').props.onPress());
    expect(tapHaptic).toHaveBeenLastCalledWith();
    expect(node('calendar-event-save').props.disabled).toBe(true);
    act(() => node('calendar-event-date').props.onPress());
    act(() => node('polaroid-date-next').props.onPress());
    act(() => node('polaroid-date-day-5').props.onPress());
    const title = node('calendar-event-title');
    expect(title.props).toMatchObject({ multiline: true, submitBehavior: 'newline' });
    expect(title.props.onSubmitEditing).toBeUndefined();
    const inputStyle = StyleSheet.flatten(title.props.style);
    expect(inputStyle.minHeight).toBe(inputStyle.lineHeight * 2);
    expect(inputStyle.maxHeight).toBe(inputStyle.lineHeight * 5);
    act(() => title.props.onChangeText('  Family dinner\nBring dessert  '));
    expect(readCanvasEvents('2026-12-05')).toEqual([]);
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
    expect(event).toMatchObject({ title: 'Family dinner\nBring dessert', time: '22:01', important: true });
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
    act(() => node('planner-grid-measure').props.onLayout({ nativeEvent: { layout: { height: 180 } } }));
    expect(onCafeSpace).toHaveBeenLastCalledWith(68);
    expect(node('planner-agenda-container').props.accessibilityElementsHidden).toBe(true);
    expect(tree.root.findAllByProps({ testID: 'calendar-agenda-summary' })).not.toHaveLength(0);
  } finally { act(() => tree.unmount()); }
});

it('moves the winter light with the selected period and keeps the café cup off the weekly agenda', () => {
  const anchor = new Date(2026, 11, 21);
  const onPeriodChange = jest.fn();
  const render = (period: 1 | 7 | 14 | 21 | 28) => <IllustrationPlanner winterCafe
    controls={{ period, selectedDate: '2026-12-21', onOpenEvents: jest.fn(), onPeriodChange }}
    anchor={anchor} today={anchor} width={361} ink="#FFF8E8" diaries={[]} linkedEvents={[]} onSelectDate={jest.fn()} />;
  let tree!: ReactTestRenderer;
  act(() => { tree = create(render(14)); });
  try {
    for (const days of [1, 7, 14, 21, 28] as const) {
      const label = days === 1 ? '1D' : days / 7 + 'W';
      const tab = () => tree.root.findByProps({ testID: 'illustration-planner-period-' + label });
      act(() => tab().props.onPress());
      expect(onPeriodChange).toHaveBeenLastCalledWith(days, '2026-12-21');
      act(() => tree.update(render(days)));
      expect(tab().props.accessibilityState.selected).toBe(true);
      expect(tree.root.findByProps({ testID: 'winter-cafe-light-period' })).toBeTruthy();
      expect(tree.root.findByProps({ testID: 'winter-cafe-light-agenda' })).toBeTruthy();
      expect(tree.root.findAllByProps({ testID: 'cafe-period-cup' })).toHaveLength(0);
    }
  } finally { act(() => tree.unmount()); }
});
