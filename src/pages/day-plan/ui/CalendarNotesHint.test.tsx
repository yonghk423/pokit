import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { ScrollView } from 'react-native';
import { clearPokitLocalStorage, localStorageClient } from '@shared/lib/storage/localStorageClient';
import { initializeDiaryWritingGuide, readCalendarGuide } from '@shared/lib/storage/diaryWritingGuideStorage';
import { CalendarPlansPanel } from './CalendarRangePlans';
import { HeroCalendarBackground } from './HeroCalendarBackground';

jest.mock('./IllustrationPlanner', () => ({ IllustrationPlanner: () => null }));
jest.mock('../model/calendarWidgetSnapshot', () => ({ updateCalendarWidget: jest.fn() }));
jest.mock('@shared/lib/i18n', () => ({ useTranslation: () => ({ locale: 'en', t: (key: string) => key }) }));
jest.mock('@shared/ui/themed-text', () => ({ ThemedText: jest.requireActual('react-native').Text }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0 }) }));
jest.mock('@features/apple-calendar/useDeviceEvents', () => ({ useDeviceEvents: () => ({ events: [] }) }));
jest.mock('../model/heroCanvasEvents', () => ({ useCanvasEventDates: () => [] }));
jest.mock('../model/freePhotoCalendars', () => ({ freePhotoCalendar: () => null }));
jest.mock('../model/premiumCalendarPapers', () => ({ isPremiumPaper: () => false, isRaisedCalendar: () => false }));
jest.mock('../model/heroCalendarDesign', () => ({ useHeroCalendarDesign: () => 'bold', isIllustrationCalendarDesign: () => false, CITY_CALENDAR_THEMES: [] }));
jest.mock('./FreePhotoCalendarPaper', () => ({ FreePhotoCalendarPaper: () => null }));
jest.mock('./HeroCalendarDesigns', () => ({ CalendarPaper: () => null }));
jest.mock('./HeroIllustrationCalendar', () => ({ HeroIllustrationCalendar: () => null }));
jest.mock('./HeroCalendarWidgetSync', () => ({ HeroCalendarWidgetSync: () => null }));
jest.mock('./CompactCalendarWidgetSync', () => ({ CompactCalendarWidgetSync: () => null }));
jest.mock('./HeroCalendarNote', () => ({ HeroCalendarNote: () => null }));

jest.mock('./CalendarRangePlans', () => {
  const { createContext } = jest.requireActual('react');
  return { CalendarPlansPanel: () => null, PlanAccentContext: createContext(null), PlanContext: createContext([]), readPlans: () => [] };
});

afterEach(clearPokitLocalStorage);

it('does not offer either swipe or the calendar intro to an upgraded installation', () => {
  localStorageClient.setItemRaw('pokit:calendar-intro:v1', 'done');
  initializeDiaryWritingGuide();
  const day = new Date(2026, 11, 20);
  let tree!: ReactTestRenderer;
  try {
    act(() => { tree = create(<HeroCalendarBackground date={day} month={day} diaries={[]}
      lastVisibleSize={{ current: { width: 390, height: 700 } }} isDark={false} onSelectDate={jest.fn()} />); });
    expect(tree.root.findAllByProps({ testID: 'calendar-notes-guide' })).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'calendar-plans-guide' })).toHaveLength(0);
    expect(readCalendarGuide()).toBeUndefined();
  } finally { act(() => tree?.unmount()); }
});

it('opens both panels by tap and returns to the calendar for the period guide after completing a plan', () => {
  initializeDiaryWritingGuide();
  const day = new Date(2026, 11, 20);
  const planner = { period: 14 as const, selectedDate: '2026-12-20', onOpenEvents: jest.fn(), onPeriodChange: jest.fn() };
  let tree!: ReactTestRenderer;
  const hint = (testID: string) => tree.root.findAllByProps({ testID })[0]?.props;
  try {
    act(() => { tree = create(<HeroCalendarBackground planner={planner} date={day} month={day} diaries={[]}
      lastVisibleSize={{ current: { width: 320, height: 560 } }} isDark={false} onSelectDate={jest.fn()} />); });
    const scrollTo = jest.spyOn(tree.root.findByType(ScrollView).instance, 'scrollTo');
    expect(hint('calendar-notes-guide').accessibilityHint).toBe('comicCalendar.notesHint');
    expect(hint('calendar-plans-guide')).toBeUndefined();
    act(() => hint('calendar-notes-guide').onPress());
    const scroll = hint('calendar-note-scroll');
    expect(scrollTo).toHaveBeenLastCalledWith({ y: scroll.snapToOffsets[2], animated: true });
    act(() => scroll.onScroll({ nativeEvent: { contentOffset: { y: scroll.snapToOffsets[1] } } }));
    expect(hint('calendar-plans-guide').accessibilityHint).toBe('comicCalendar.plansHint');
    act(() => hint('calendar-plans-guide').onPress());
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 0, animated: true });
    expect(hint('calendar-plans-guide')).toBeUndefined();
    act(() => scroll.onScroll({ nativeEvent: { contentOffset: { y: 0 } } }));
    act(() => tree.root.findByType(CalendarPlansPanel).props.onTutorialComplete());
    expect(scrollTo).toHaveBeenLastCalledWith({ y: scroll.snapToOffsets[1], animated: true });
    act(() => scroll.onScroll({ nativeEvent: { contentOffset: { y: scroll.snapToOffsets[1] } } }));
    expect(readCalendarGuide()).toBe('period');
  } finally {
    act(() => tree?.unmount());
  }
});

it('shows first-time plans guidance independently for someone who has opened notes', () => {
  const notesKey = 'pokit:calendar-notes-opened-v1';
  initializeDiaryWritingGuide();
  const plansKey = 'pokit:calendar-plans-opened-v1';
  localStorageClient.setItemRaw(notesKey, 'opened');
  localStorageClient.removeItem(plansKey);
  const params = { date: new Date(2026, 10, 1), month: new Date(2026, 10, 1), diaries: [], isDark: false, onSelectDate: jest.fn(), lastVisibleSize: { current: { width: 390, height: 700 } } };
  const scrollTo = jest.fn();
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HeroCalendarBackground {...params} />, { createNodeMock: () => ({ scrollTo }) }); });
  const plansHints = () => tree.root.findAllByProps({ accessibilityLabel: 'comicCalendar.swipeDownForPlans' });
  try {
    expect(tree.root.findAllByProps({ accessibilityLabel: 'comicCalendar.swipeUpForNotes' })).toHaveLength(0);
    expect(plansHints().length).toBeGreaterThan(0);
    act(() => plansHints()[0].props.onPress());
    expect(plansHints()).toHaveLength(0);
    expect(localStorageClient.getItemRaw(plansKey)).toBe('opened');
    act(() => tree.update(<HeroCalendarBackground {...params} focused={false} />));
    act(() => tree.update(<HeroCalendarBackground {...params} />));
    expect(plansHints()).toHaveLength(0);
  } finally {
    act(() => tree.unmount());
    localStorageClient.removeItem(notesKey);
    localStorageClient.removeItem(plansKey);
  }
});

it.each(['tap', 'swipe'])('shows the hint once and dismisses it on %s', action => {
  const key = 'pokit:calendar-notes-opened-v1';
  const plansKey = 'pokit:calendar-plans-opened-v1';
  initializeDiaryWritingGuide();
  localStorageClient.removeItem(key);
  localStorageClient.removeItem(plansKey);
  const params = { date: new Date(2026, 10, 1), month: new Date(2026, 10, 1), diaries: [], isDark: false, onSelectDate: jest.fn(), lastVisibleSize: { current: { width: 390, height: 700 } } };
  const scrollTo = jest.fn();
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HeroCalendarBackground {...params} visible={false} />, { createNodeMock: () => ({ scrollTo }) }); });
  const hints = () => tree.root.findAllByProps({ accessibilityLabel: 'comicCalendar.swipeUpForNotes' });
  const plansHints = () => tree.root.findAllByProps({ accessibilityLabel: 'comicCalendar.swipeDownForPlans' });
  try {
    expect(localStorageClient.getItemRaw(key)).toBeNull();
    act(() => tree.update(<HeroCalendarBackground {...params} />));
    expect(hints().length).toBeGreaterThan(0);
    expect(plansHints()).toHaveLength(0);
    expect(localStorageClient.getItemRaw(key)).toBeNull();
    act(() => tree.update(<HeroCalendarBackground {...params} focused={false} />));
    act(() => tree.update(<HeroCalendarBackground {...params} />));
    expect(hints().length).toBeGreaterThan(0);
    const scroll = tree.root.findByProps({ testID: 'calendar-note-scroll' }).props;
    const notesOffset = scroll.snapToOffsets[2];
    expect(notesOffset - scroll.snapToOffsets[1]).toBeGreaterThan(500);
    const scrollToOffset = (y: number) => scroll.onScroll({ nativeEvent: { contentOffset: { y } } });
    act(() => scrollToOffset(0));
    expect(localStorageClient.getItemRaw(plansKey)).toBeNull();
    act(() => scrollToOffset(364));
    if (action === 'tap') {
      act(() => hints()[0].props.onPress());
      expect(localStorageClient.getItemRaw(plansKey)).toBeNull();
    } else {
      act(() => { scroll.onScrollBeginDrag({ nativeEvent: { contentOffset: { y: 364 } } }); scrollToOffset(420); });
      expect(localStorageClient.getItemRaw(key)).toBeNull();
      act(() => scrollToOffset(notesOffset));
    }
    expect(hints()).toHaveLength(0);
    expect(localStorageClient.getItemRaw(key)).toBe('opened');
    expect(plansHints()).toHaveLength(0);
    act(() => { scroll.onScrollBeginDrag({ nativeEvent: { contentOffset: { y: notesOffset } } }); scrollToOffset(0); });
    expect(localStorageClient.getItemRaw(plansKey)).toBeNull();
    act(() => scrollToOffset(364));
    expect(plansHints().length).toBeGreaterThan(0);
    act(() => tree.update(<HeroCalendarBackground {...params} visible={false} />));
    act(() => tree.update(<HeroCalendarBackground {...params} />));
    expect(hints()).toHaveLength(0);
  } finally { act(() => tree.unmount()); }
});

jest.mock('@shared/ui/native-hhmm-wheel-picker/NativeHhmmWheelPicker', () => ({ NativeHhmmWheelPicker: () => null }));
jest.mock('react-native-reanimated', () => ({
  Easing: { inOut: () => undefined, cubic: () => undefined },
  __esModule: true, default: { View: jest.requireActual('react-native').View },
  FadeInDown: { duration: () => ({ withInitialValues: () => ({ reduceMotion: () => undefined }) }) },
  useSharedValue: () => jest.requireActual('react').useMemo(() => ({ value: 0 }), []),
  useAnimatedStyle: (style: () => unknown) => style(),
  withTiming: jest.fn(), withRepeat: jest.fn(), ReduceMotion: { System: 'system' },
}));
jest.mock('react-native-gesture-handler', () => ({
  GestureDetector: ({ children }: { children: unknown }) => children,
  Gesture: { Race: jest.fn(), Pan: () => { const gesture = { enabled: jest.fn().mockReturnThis(), maxPointers: jest.fn().mockReturnThis(), activeOffsetY: jest.fn().mockReturnThis(), failOffsetX: jest.fn().mockReturnThis(), activeOffsetX: jest.fn().mockReturnThis(), failOffsetY: jest.fn().mockReturnThis(), runOnJS: jest.fn().mockReturnThis(), onEnd: jest.fn().mockReturnThis() }; return gesture; } },
}));
