import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';
import { ComicDayPage } from './ComicDayPage';
import { HeroCalendarBackground } from './HeroCalendarBackground';
import { AssistantRecommendationSheet } from '@features/daily-recommendation/AssistantRecommendationSheet';

jest.mock('expo-router', () => ({ useFocusEffect: () => {}, useIsFocused: () => true, useRouter: () => ({}), useLocalSearchParams: () => ({}) }));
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
jest.mock('./ProDiaryDecoration', () => ({ ProDiaryDecoration: () => null }));
jest.mock('./IndependentHeroPlanner', () => ({
  IndependentComicPlanner: ({ homeCalendar }: { homeCalendar: (diaries: never[]) => React.ReactNode }) => homeCalendar([]),
}));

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
    expectDate('2026-12-03');
    act(() => calendar().onNextMonth());
    expectDate('2027-01-03');
    act(() => calendar().planner.onMovePeriod(1));
    expectDate('2027-01-10');
    act(() => calendar().planner.onPeriodChange(28, '2027-01-10'));
    act(() => calendar().onPreviousMonth());
    expectDate('2026-12-10');
    act(() => calendar().onSelectDate('2026-12-31'));
    act(() => tree.root.findByProps({ testID: 'comic-return-calendar' }).props.onPress());
    expect(calendar().planner.selectedDate).toBe('2026-12-31');
    expect(getLocalDateKey(calendar().month)).toBe('2026-12-10');
    expect(calendar().planner.period).toBe(28);
    act(() => { calendar().onNextMonth(); calendar().onNextMonth(); });
    expectDate('2027-02-28');
  } finally {
    act(() => tree.unmount());
  }
});
