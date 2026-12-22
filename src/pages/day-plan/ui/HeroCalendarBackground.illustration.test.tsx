import { measureCalendarViewport } from './heroCalendarBackgroundTestUtils';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Platform, StyleSheet } from 'react-native';
import * as calendarDesign from '../model/heroCalendarDesign';
import { WINTER_CAFE, winterCafeColors } from '../model/winterCafe';
import { CalendarPlansPanel } from './CalendarRangePlans';
import { HeroCalendarBackground } from './HeroCalendarBackground';
import { CalendarPaper } from './HeroCalendarDesigns';
import { HeroIllustrationCalendar } from './HeroIllustrationCalendar';

jest.mock('../lib/illustrationCalendarAssets', () => ({
  getLoadedIllustrationCalendarAssets: () => null,
  loadIllustrationCalendarAssets: async (themeId: string) => ({ background: `file:///${themeId}.webp` }),
}));

it.each([
  ['26.1', WINTER_CAFE, 59, 59],
  ['27.0', WINTER_CAFE, 62, 62],
  ['27.0', WINTER_CAFE, 0, 0],
  ['18.5', WINTER_CAFE, 47, 0],
  ['27.0', 'daylight-cafe', 62, 0],
] as const)('keeps the artwork and swipe positions aligned on iOS %s, %s, inset %i', async (version, design, inset, top) => {
  const os = jest.spyOn(Platform, 'Version', 'get').mockReturnValue(version);
  const safeArea = jest.requireMock<typeof import('react-native-safe-area-context')>('react-native-safe-area-context');
  const area = jest.spyOn(safeArea, 'useSafeAreaInsets').mockReturnValue({ top: inset, bottom: 34, left: 0, right: 0 });
  const theme = jest.spyOn(calendarDesign, 'useHeroCalendarDesign').mockReturnValue(design);
  const date = new Date(2026, 11, 22);
  let tree!: ReactTestRenderer;
  try {
    await act(async () => {
      tree = create(<HeroCalendarBackground date={date} month={date} diaries={[]} isDark={false}
        lastVisibleSize={{ current: { width: 390, height: 844 } }} onSelectDate={jest.fn()}
        planner={{ period: 14, selectedDate: '2026-12-22', onOpenEvents: jest.fn(), onPeriodChange: jest.fn() }} />);
    });
    const scroll = tree.root.findByProps({ testID: 'calendar-note-scroll' }).props;
    const frame = StyleSheet.flatten(scroll.style);
    const plans = tree.root.findByType(CalendarPlansPanel).props;
    const height = tree.root.findByType(HeroIllustrationCalendar).props.height;
    expect(frame.top).toBe(top);
    expect(frame.top + frame.height).toBe(height);
    expect(frame.top + plans.maxHeight - scroll.contentOffset.y).toBe(0);
    expect(frame.top + plans.topInset).toBe(inset + 42);
    expect(scroll.snapToOffsets[1]).toBe(Math.round(height * .52));
    if (top > 0) {
      expect(frame.overflow).toBe('visible');
      expect(tree.root.findByProps({ testID: 'hero-calendar-applied-design' }).props.style.backgroundColor).toBe(winterCafeColors.paper);
    }
  } finally {
    act(() => tree?.unmount());
    theme.mockRestore();
    area.mockRestore();
    os.mockRestore();
  }
});

it.each<[calendarDesign.HeroCalendarDesign, string]>([
  ['warm-sepia-open-panel-01', 'warm-sepia-open-panel-01-exercise'],
  ['warm-sepia-open-panel-100', 'warm-sepia-open-panel-100-kitchen-dance'],
  ['city-animation-everyday-01', 'everyday-cinema-01-platform'],
  ['city-animation-01', '01-rush-hour-commute'],
])('renders the applied illustration %s after reopening the calendar', async (design, themeId) => {
  const props = { date: new Date(2026, 10, 12), month: new Date(2026, 10, 1), isDark: false, diaries: [], onSelectDate: jest.fn() };
  let tree!: ReactTestRenderer;
  const checkIllustration = async () => {
    await measureCalendarViewport(tree, 390, 844);
    const calendar = tree.root.findByType(HeroIllustrationCalendar);
    expect(calendar.props).toMatchObject({ themeId, width: 390, height: 844 });
    expect(calendar.findByProps({ testID: 'illustration-calendar-artwork' }).props.source.uri).toBe(`file:///${themeId}.webp`);
    expect(tree.root.findAllByType(CalendarPaper)).toHaveLength(0);
  };
  act(() => { tree = create(<HeroCalendarBackground {...props} />); });
  try {
    act(() => calendarDesign.applyHeroCalendarDesign(design));
    await checkIllustration();
    act(() => tree.unmount());
    act(() => { tree = create(<HeroCalendarBackground {...props} />); });
    await checkIllustration();
  } finally { act(() => tree.unmount()); }
});
