import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';
import { HeroCanvasNote } from './HeroCanvasNote';
import { ComicDayPage } from './ComicDayPage';
import { HeroCalendarBackground } from './HeroCalendarBackground';
import { AssistantRecommendationSheet } from '@features/daily-recommendation/AssistantRecommendationSheet';

const mockParams: Record<string, string | undefined> = {};
const mockRouter = { setParams: jest.fn(params => Object.assign(mockParams, params)) };
jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) => jest.requireActual('react').useEffect(effect, [effect]),
  useIsFocused: () => true,
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }));
jest.mock('@entities/day-plan', () => jest.requireActual('@entities/day-plan/lib/localDateKey'));
jest.mock('@features/announcement-home-nudge', () => ({ AnnouncementHomeOverlay: () => null, useAnnouncementHomeNudge: () => ({}) }));
jest.mock('../model/heroCalendarDesign', () => ({
  useHeroCalendarDesign: () => 'bold', supportsCalendarPlanner: () => true, setCalendarBackdropVisible: jest.fn(),
}));
jest.mock('../model/calendarHeaderInk', () => ({ calendarHeaderInk: () => ({}) }));
jest.mock('@features/daily-recommendation/AssistantMark', () => ({ AssistantMark: () => null }));
jest.mock('@features/daily-recommendation/AssistantRecommendationSheet', () => ({ AssistantRecommendationSheet: () => null }));
jest.mock('@shared/ui/app-wallpaper', () => ({ AppWallpaperBackground: () => null }));
jest.mock('@shared/lib/time/useTodayDate', () => ({ useTodayDate: () => new Date(2026, 11, 3, 12) }));
jest.mock('../model/dayPlanTabBridge', () => ({ useDayPlanTabBridge: () => ({ registerComicDiaryLight: jest.fn(), tabBarHeight: 0 }) }));
jest.mock('./HeroCalendarBackground', () => ({ HeroCalendarBackground: () => null }));
jest.mock('./HeroCameraPrintAnimation', () => ({ CAMERA_PRINT_DURATION: 1000 }));
jest.mock('./HeroCanvasNote', () => ({ HeroCanvasNote: () => null }));
jest.mock('../model/diaryTheme', () => ({ useDiaryTheme: () => undefined }));
jest.mock('./ProDiaryDecoration', () => ({ ProDiaryDecoration: () => null }));
jest.mock('./IndependentHeroPlanner', () => ({
  IndependentComicPlanner: ({ homeCalendar }: { homeCalendar: (diaries: never[]) => React.ReactNode }) => homeCalendar([]),
}));

it.each(['dailyReminder', 'assistantReminder'])('returns from a diary to today without a bulb or recommendation sheet for %s', param => {
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<ComicDayPage />); });
  try {
    const calendar = () => tree.root.findByType(HeroCalendarBackground).props;
    expect(tree.root.findAllByProps({ testID: 'open-diary-assistant' })).toHaveLength(0);
    act(() => calendar().onSelectDate('2026-12-31'));
    expect(tree.root.findByType(HeroCanvasNote).props.date).toBe('2026-12-31');
    mockParams[param] = 'diary-assistant-daily:1';
    act(() => tree.update(<ComicDayPage />));
    expect(mockParams[param]).toBeUndefined();
    expect(tree.root.findAllByType(HeroCanvasNote)).toHaveLength(0);
    expect(calendar()).toMatchObject({ visible: true, focused: true, selectedDate: '2026-12-03' });
    expect(tree.root.findAllByProps({ testID: 'open-diary-assistant' })).toHaveLength(0);
    expect(tree.root.findAllByType(AssistantRecommendationSheet)).toHaveLength(0);
  } finally {
    delete mockParams[param];
    act(() => tree.unmount());
  }
});

it('starts on a single two-week home calendar and respects later choices', () => {
  let tree!: ReactTestRenderer;
  try {
    act(() => { tree = create(<ComicDayPage />); });
    const calendar = () => tree.root.findByType(HeroCalendarBackground).props.planner;
    expect(tree.root.findAllByType(HeroCalendarBackground)).toHaveLength(1);
    expect(calendar().period).toBe(14);
    act(() => calendar().onPeriodChange(7, '2026-12-03'));
    expect(calendar().period).toBe(7);
  } finally {
    act(() => tree?.unmount());
  }
});

it('keeps month arrows, period swipes and returning from a diary on the same selected date', () => {
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<ComicDayPage />); });
  const calendar = () => tree.root.findByType(HeroCalendarBackground).props;
  const expectDate = (key: string) => {
    expect(calendar().planner.selectedDate).toBe(key);
    expect(getLocalDateKey(calendar().month)).toBe(key);
  };
  try {
    expect(tree.root.findAllByType(AssistantRecommendationSheet)).toHaveLength(0);
    expect(calendar().planner.period).toBe(14);
    expectDate('2026-12-03');
    act(() => calendar().onNextMonth());
    expectDate('2027-01-03');
    act(() => calendar().planner.onMovePeriod(1));
    expectDate('2027-01-17');
    act(() => calendar().planner.onPeriodChange(28, '2027-01-17'));
    act(() => calendar().onPreviousMonth());
    expectDate('2026-12-17');
    act(() => calendar().onSelectDate('2026-12-31'));
    expect(tree.root.findByType(HeroCanvasNote).props.date).toBe('2026-12-31');
    act(() => tree.root.findByProps({ testID: 'comic-return-calendar' }).props.onPress());
    expect(getLocalDateKey(calendar().date)).toBe('2026-12-03');
    expect(calendar().planner.selectedDate).toBe('2026-12-31');
    expect(getLocalDateKey(calendar().month)).toBe('2026-12-17');
    expect(calendar().planner.period).toBe(28);
    act(() => { calendar().onNextMonth(); calendar().onNextMonth(); });
    expectDate('2027-02-28');
  } finally {
    act(() => tree.unmount());
  }
});

it('moves by month in all diary tabs and retains the linked calendar filter', () => {
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<ComicDayPage />); });
  const note = () => tree.root.findByType(HeroCanvasNote).props;
  const next = () => tree.root.findByProps({ testID: 'comic-next-day' }).props.onPress();
  try {
    act(() => tree.root.findByType(HeroCalendarBackground).props.onSelectDate('2026-12-31'));
    act(next);
    expect(note().date).toBe('2027-01-31');
    act(next);
    expect(note().date).toBe('2027-02-28');
    act(() => note().onTabChange('event'));
    act(next);
    expect(note().date).toBe('2027-03-28');
    expect(note().openEvents).toBe(true);
    expect(note().showMonthEvents).toBe(true);
    act(() => note().onTabChange('calendar'));
    act(() => note().calendarFilterState[1]('Apple'));
    act(next);
    expect(note().date).toBe('2027-04-28');
    expect(note().calendarFilterState[0]).toBe('Apple');
    expect(note().openEvents).toBe('calendar');
  } finally {
    act(() => tree.unmount());
  }
});

it('reads the month’s stories once across repeated tab switches and refreshes for another date', () => {
  const read = jest.spyOn(jest.requireActual('../lib/heroNoteArchive'), 'loadOtherStoryDays').mockReturnValue([]);
  const idle = jest.spyOn(jest.requireActual('@shared/lib/scheduleIdleTask'), 'scheduleIdleTask').mockImplementation((work: unknown) => {
    (work as () => void)();
    return { cancel: jest.fn() };
  });
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<ComicDayPage />); });
  const note = () => tree.root.findByType(HeroCanvasNote).props;
  try {
    act(() => tree.root.findByType(HeroCalendarBackground).props.onSelectDate('2026-12-11'));
    for (let pass = 0; pass < 3; pass++) {
      act(() => note().onTabChange('event'));
      act(() => note().onTabChange('story'));
    }
    expect(read.mock.calls).toEqual([['2026-12-11']]);
    act(() => note().onStoryDatePress('2026-12-09'));
    expect(read.mock.calls).toEqual([['2026-12-11'], ['2026-12-09']]);
  } finally { act(() => tree.unmount()); idle.mockRestore(); read.mockRestore(); }
});
