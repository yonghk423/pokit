import { StyleSheet } from 'react-native';
import { VillageArtwork } from './VillageArtwork';
import { isPlainCalendar } from '../model/colorCalendars';
import { useState } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { CALENDAR_DESIGNS, CalendarPaper } from './HeroCalendarDesigns';
import { HeroIllustrationCalendar } from './HeroIllustrationCalendar';
import { IllustrationPlanner } from './IllustrationPlanner';
import { CalendarAgendaReveal } from './CalendarAgendaReveal';
import { CITY_CALENDAR_THEMES, supportsCalendarPlanner } from '../model/heroCalendarDesign';
import { calendarPackThemes, type CalendarPackId } from '../lib/cityCalendarPack';
import { POSTER_COLLECTION_ID } from '../model/posterCollectionThemes';
import { RETIRED_CALENDAR_DESIGNS } from '../model/retiredCalendarDesigns';
import { type PlannerControls, type PlannerPeriod } from '../model/illustrationPlanner';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@shared/ui/native-hhmm-wheel-picker/NativeHhmmWheelPicker', () => ({ NativeHhmmWheelPicker: () => null }));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
  FadeInDown: { duration: () => ({ withInitialValues: () => ({ reduceMotion: () => undefined }) }) },
  ReduceMotion: { System: 'system' },
  Easing: { inOut: (easing: unknown) => easing, cubic: jest.fn() },
  useSharedValue: (value: number) => jest.requireActual('react').useRef({ value, set(next: number) { this.value = next; } }).current,
  useAnimatedStyle: (style: () => object) => style(),
  withTiming: (value: number) => value,
}));

jest.mock('./CalendarRangePlans', () => ({
  DateInk: () => null,
  PlanContext: jest.requireActual('react').createContext([]),
  PlanAccentContext: jest.requireActual('react').createContext('#fff'),
  markerColor: (color: string) => color,
}));
jest.mock('@features/subscriptions', () => ({ useSubscriptionStore: () => false, selectCanTestProStoreItems: () => false }));
jest.mock('@features/subscriptions/model/subscriptionStore', () => ({ selectIsPro: () => false }));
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
function PaperWithAgenda({ design, controls }: { design: typeof CALENDAR_DESIGNS[number]['id']; controls: PlannerControls }) {
  const [collapsed, setCollapsed] = useState(false);
  const onToggle = () => setCollapsed(value => !value);
  return <CalendarPaper {...common} design={design} agendaControl={{ collapsed, onToggle }} wallpaper layoutWidth={375} layoutHeight={605}
    renderRange={(width, ink) => <IllustrationPlanner village={design === 'basic-cream'} {...common} controls={{ ...controls, agendaCollapsed: collapsed, onToggleAgenda: onToggle }}
      anchor={anchor} width={width} ink={ink} linkedEvents={[]} onMove={isPlainCalendar(design) ? jest.fn() : undefined} />} />;
}

it.each(themes)('switches all periods in $paper $themeId', async ({ paper, themeId }) => {
  let tree: ReactTestRenderer | undefined;
  const selectPeriod = jest.fn();
  try {
    let compact = false;
    for (const period of [7, 14, 21, 28, 1] as PlannerPeriod[]) {
      const controls = { period, selectedDate: '2026-11-29', onOpenEvents: jest.fn(), onPeriodChange: selectPeriod };
      const screen = paper ? <PaperWithAgenda design={paper} controls={controls} />
        : <HeroIllustrationCalendar {...common} themeId={themeId} planner={controls} width={375} height={720} bottomInset={100} onMoveMonth={jest.fn()} />;
      await act(async () => { if (tree) tree.update(screen); else tree = create(screen); });
      const root = tree!.root;
      const planner = root.findByType(IllustrationPlanner);
      expect(planner.props.width).toBeGreaterThan(200);
      const measure = (testID: string, height: number) =>
        planner.findByProps({ testID }).props.onLayout({ nativeEvent: { layout: { height } } });
      const summaryVisible = () => planner.findAllByProps({ testID: 'calendar-agenda-summary' }).length > 0;
      if (period === 7) {
        act(() => { measure('planner-body', 420); measure('planner-weekdays', 22); measure('planner-agenda', 180); });
      } else {
        expect(summaryVisible()).toBe(compact);
      }
      act(() => measure('planner-grid-measure', period === 28 ? 270 : 155));
      compact = period === 28 || (themeId === 'daylight-cafe-winter' && period === 21);
      if (themeId === 'daylight-cafe-winter' && compact) {
        const scroll = planner.findByProps({ testID: 'planner-scroll' });
        expect(scroll.findByProps({ testID: 'calendar-agenda-summary' })).toBeTruthy();
      }
      expect(summaryVisible()).toBe(compact);
      expect(planner.findByProps({ testID: 'planner-agenda-container' }).props.accessibilityElementsHidden).toBe(compact);
      if (themeId.startsWith('season-')) {
        expect(root.findByProps({ testID: 'illustration-planner-viewport' }).props.style)
          .toMatchObject({ top: 0, bottom: 104 });
      }
      const dates = root.findAll(node => typeof node.props.onPress === 'function' && node.props.testID?.startsWith('illustration-calendar-day-'));
      expect(new Set(dates.map(node => node.props.testID)).size).toBe(period);
      const active = period === 1 ? '1D' : period / 7 + 'W';
      expect(root.findByProps({ testID: 'illustration-planner-period-' + active }).props.accessibilityState.selected).toBe(true);
      const agendaButton = () => root.findAll(node => node.props.testID === 'planner-agenda-toggle' && typeof node.props.onPress === 'function')[0];
      expect(agendaButton().props.accessibilityState.expanded).toBe(period === 7);
      if (period === 7 || period === 1) {
        act(() => agendaButton().props.onPress());
        expect(agendaButton().props.accessibilityState.expanded).toBe(period === 1);
        expect(root.findAllByType(CalendarAgendaReveal).every(reveal => reveal.props.collapsed === (period === 7))).toBe(true);
      }
      const target = period === 1 ? '1W' : '1D';
      act(() => root.findByProps({ testID: 'illustration-planner-period-' + target }).props.onPress());
      expect(selectPeriod).toHaveBeenLastCalledWith(period === 1 ? 7 : 1, '2026-11-29');
    }
  } finally { if (tree) act(() => tree!.unmount()); }
});

it.each([[320, 430], [375, 605], [430, 740], [760, 330]])(
  'keeps the same background image and frame across range changes on a %d × %d paper', (width, height) => {
    let tree!: ReactTestRenderer;
    const screen = (period: PlannerPeriod) => <CalendarPaper {...common} design="basic-cream" wallpaper
      layoutWidth={width} layoutHeight={height}
      renderRange={(plannerWidth, ink) => <IllustrationPlanner key={period} village {...common} anchor={anchor}
        width={plannerWidth} ink={ink} linkedEvents={[]} controls={{ period, selectedDate: '2026-11-29',
          onPeriodChange: jest.fn(), onOpenEvents: jest.fn() }} />} />;
    act(() => { tree = create(screen(7)); });
    try {
      const original = tree.root.findByType(VillageArtwork);
      const frame = original.props.frame;
      expect(frame.left).toBeGreaterThanOrEqual(0);
      expect(frame.bottom).toBeGreaterThanOrEqual(0);
      expect(frame.left + frame.width).toBeLessThanOrEqual(width);
      expect(frame.bottom + frame.height).toBeLessThanOrEqual(height);
      const layer = tree.root.findByProps({ testID: 'village-art-street' });
      expect(StyleSheet.flatten(layer.props.style).position).toBe('absolute');
      expect(layer.props.pointerEvents).toBe('none');
      for (const next of [14, 21, 28, 1, 7] as const) {
        act(() => tree.update(screen(next)));
        const current = tree.root.findByType(VillageArtwork);
        expect(current).toBe(original);
        expect(current.props.frame).toBe(frame);
      }
    } finally { act(() => tree.unmount()); }
  },
);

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


it('shows a linked event on the poster calendar date and in its collapsible agenda', async () => {
  let tree!: ReactTestRenderer;
  const controls = { period: 7 as const, selectedDate: '2026-11-29', onOpenEvents: jest.fn(), onPeriodChange: jest.fn() };
  const event = {
    id: 'poster-fixture', calendarId: 'test', title: 'Record shop visit',
    startDate: new Date(2026, 10, 29, 13), endDate: new Date(2026, 10, 29, 14),
  };
  await act(async () => {
    tree = create(<HeroIllustrationCalendar {...common} themeId="poster-collection-01-record-shop"
      planner={controls} linkedEvents={[event]} width={375} height={720} bottomInset={100} onMoveMonth={jest.fn()} />);
  });
  try {
    const date = tree.root.findAll(node => node.props.testID === 'illustration-calendar-day-2026-11-29' && typeof node.props.onPress === 'function')[0];
    expect(date.props.accessibilityLabel).toContain('이벤트');
    expect(date.findAllByProps({ testID: 'poster-calendar-selected-date' }).length).toBeGreaterThan(0);
    act(() => tree.root.findByProps({ testID: 'weekly-agenda-tab-ios', accessibilityRole: 'tab' }).props.onPress());
    expect(tree.root.findAll(node => node.props.testID?.startsWith('illustration-planner-event-') && typeof node.props.onPress === 'function')).toHaveLength(1);
    const agenda = tree.root.findByType(CalendarAgendaReveal);
    expect(agenda.props.collapsed).toBe(false);
    act(() => tree.root.findAll(node => node.props.testID === 'planner-agenda-toggle' && typeof node.props.onPress === 'function')[0].props.onPress());
    expect(agenda.props.collapsed).toBe(true);
  } finally { act(() => tree.unmount()); }
});

const packs: CalendarPackId[] = ['city', 'everyday', 'warm-sepia', 'citypop-retro', 'textured-watercolor',
  'season-spring', 'season-summer', 'season-autumn', 'season-winter', POSTER_COLLECTION_ID];
const representatives = packs.map(pack => calendarPackThemes(pack)[0]);
const fontAuditDesigns = [
  ...themes.filter(item => item.paper),
  ...representatives.map(item => ({ paper: null, themeId: item.themeId })),
];

it.each(fontAuditDesigns)('follows every font without following the size setting in $paper $themeId', async ({ paper, themeId }) => {
  const { APP_FONT_IDS, APP_FONT_SIZE_IDS, resolveAppFontFamily, useAppFontStore } = jest.requireActual('@shared/lib/ui-font');
  const { Text, StyleSheet } = jest.requireActual('react-native');
  const initial = useAppFontStore.getState();
  const controls = { period: 7 as const, selectedDate: '2026-11-29', onOpenEvents: jest.fn(), onPeriodChange: jest.fn() };
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(paper ? <PaperWithAgenda design={paper} controls={controls} />
    : <HeroIllustrationCalendar {...common} themeId={themeId} planner={controls} width={375} height={720} onMoveMonth={jest.fn()} />); });
  const typography = () => tree.root.findAllByType(Text).filter(node => {
    const label = [node.props.children].flat().join('');
    return /^(NOV|Nov|November|2026|11|1D|[1-4]W)/.test(label) &&
      node.props.allowFontScaling === false &&
      (node.props.testID === 'photo-calendar-heading' || /2026|^NOV$|^Nov$|^[1-4][DW]$/.test(label));
  }).map(node => StyleSheet.flatten(node.props.style));
  try {
    const baseline = typography().map(style => style.fontSize);
    expect(baseline.length).toBeGreaterThanOrEqual(themeId === representatives[0].themeId ? 1 : 6);
    for (const fontId of APP_FONT_IDS) for (const sizeId of APP_FONT_SIZE_IDS) {
      act(() => { useAppFontStore.getState().setFontId(fontId); useAppFontStore.getState().setSizeId(sizeId); });
      const styles = typography();
      expect(styles.map(style => style.fontSize)).toEqual(baseline);
      expect(styles.every(style => style.fontFamily === resolveAppFontFamily(fontId, '400'))).toBe(true);
    }
  } finally {
    act(() => { tree.unmount(); initial.setFontId(initial.fontId); initial.setSizeId(initial.sizeId); });
  }
});
