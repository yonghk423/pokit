import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { CALENDAR_DESIGNS, CalendarPaper } from './HeroCalendarDesigns';
import { HeroIllustrationCalendar } from './HeroIllustrationCalendar';
import { IllustrationPlanner } from './IllustrationPlanner';
import { CALENDAR_GRID_LAYOUTS } from '../lib/illustrationCalendarLayouts';
import { CITY_CALENDAR_THEMES, supportsCalendarPlanner } from '../model/heroCalendarDesign';
import { RETIRED_CALENDAR_DESIGNS } from '../model/retiredCalendarDesigns';
import { type PlannerPeriod } from '../model/illustrationPlanner';

jest.mock('@shared/ui/native-hhmm-wheel-picker/NativeHhmmWheelPicker', () => ({ NativeHhmmWheelPicker: () => null }));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
  FadeInDown: { duration: () => ({ withInitialValues: () => ({ reduceMotion: () => undefined }) }) },
  ReduceMotion: { System: 'system' },
}));

jest.mock('./CalendarRangePlans', () => ({
  DateInk: () => null,
  PlanContext: jest.requireActual('react').createContext([]),
  PlanAccentContext: jest.requireActual('react').createContext('#fff'),
  markerColor: (color: string) => color,
}));
jest.mock('@features/subscriptions', () => ({ useSubscriptionStore: () => false, selectCanTestProStoreItems: () => false }));
jest.mock('../lib/storeArtwork', () => ({ useStoreArtwork: () => ({ artwork: { board: 1 } }) }));
jest.mock('../lib/calendarStoreDownload', () => ({ installedPaper: () => null, diaryImages: () => undefined }));
jest.mock('./WeatherSummary', () => ({ WeatherSummary: () => null }));
jest.mock('./usePremiumPackPaywall', () => ({ usePremiumPackPaywall: () => ({}) }));
jest.mock('../lib/illustrationCalendarAssets', () => ({
  getLoadedIllustrationCalendarAssets: () => ({ background: 'file:///test.webp' }),
  loadIllustrationCalendarAssets: async () => ({ background: 'file:///test.webp' }),
}));

const anchor = new Date(2026, 10, 29, 12);
const common = { month: anchor, today: anchor, diaries: [], onSelectDate: jest.fn() };
const themes = [
  ...CALENDAR_DESIGNS.filter(item => !RETIRED_CALENDAR_DESIGNS.has(item.id)).map(item => ({ paper: item.id, themeId: '' })),
  ...CITY_CALENDAR_THEMES.filter(item => supportsCalendarPlanner(item.design)).map(item => ({ paper: null, themeId: item.themeId })),
];
it.each(themes)('switches all periods in $paper $themeId', async ({ paper, themeId }) => {
  let tree: ReactTestRenderer | undefined;
  const selectPeriod = jest.fn();
  try {
    for (const period of [7, 14, 21, 28, 1] as PlannerPeriod[]) {
      const controls = { period, selectedDate: '2026-11-29', onOpenEvents: jest.fn(), onPeriodChange: selectPeriod };
      const renderRange = (width: number, ink: string) => <IllustrationPlanner {...common} controls={controls} anchor={anchor}
        width={width} ink={ink} linkedEvents={[]} />;
      const screen = paper ? <CalendarPaper {...common} design={paper} renderRange={renderRange} wallpaper layoutWidth={375} layoutHeight={605} />
        : <HeroIllustrationCalendar {...common} themeId={themeId} planner={controls} width={375} height={720} bottomInset={100} onMoveMonth={jest.fn()} />;
      await act(async () => { if (tree) tree.update(screen); else tree = create(screen); });
      const root = tree!.root;
      const planner = root.findByType(IllustrationPlanner);
      expect(planner.props.width).toBeGreaterThan(200);
      if (themeId.startsWith('season-winter-')) {
        const [, top, , height] = CALENDAR_GRID_LAYOUTS[themeId];
        expect(720 - planner.parent!.props.style.bottom).toBeLessThanOrEqual(720 * (top + height) + 1);
      }
      const dates = root.findAll(node => typeof node.props.onPress === 'function' && node.props.testID?.startsWith('illustration-calendar-day-'));
      expect(new Set(dates.map(node => node.props.testID)).size).toBe(period);
      const active = period === 1 ? '1D' : period / 7 + 'W';
      expect(root.findByProps({ testID: 'illustration-planner-period-' + active }).props.accessibilityState.selected).toBe(true);
      const target = period === 1 ? '1W' : '1D';
      act(() => root.findByProps({ testID: 'illustration-planner-period-' + target }).props.onPress());
      expect(selectPeriod).toHaveBeenLastCalledWith(period === 1 ? 7 : 1, '2026-11-29');
    }
  } finally { if (tree) act(() => tree!.unmount()); }
});

it('leaves room for four weeks below the Photo Paper cover on iPhone 17e', () => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<CalendarPaper {...common} design="photo" wallpaper layoutWidth={390}
      layoutHeight={488} renderRange={() => null} />);
  });
  try {
    const cover = tree.root.findByProps({ testID: 'calendar-cover-picker' });
    const height = cover.props.style.height;
    expect(height).toBeGreaterThanOrEqual(44);
    // The 488pt viewport includes the paper frame. Above 120pt the cover
    // displaced the final date row on the 17e simulator.
    expect(height).toBeLessThanOrEqual(120);
  } finally { act(() => tree.unmount()); }
});
