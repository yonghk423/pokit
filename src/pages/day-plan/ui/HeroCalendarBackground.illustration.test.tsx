import { measureCalendarViewport } from './heroCalendarBackgroundTestUtils';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { applyHeroCalendarDesign, type HeroCalendarDesign } from '../model/heroCalendarDesign';
import { HeroCalendarBackground } from './HeroCalendarBackground';
import { CalendarPaper } from './HeroCalendarDesigns';
import { HeroIllustrationCalendar } from './HeroIllustrationCalendar';

jest.mock('../lib/illustrationCalendarAssets', () => ({
  getLoadedIllustrationCalendarAssets: () => null,
  loadIllustrationCalendarAssets: async (themeId: string) => ({ background: `file:///${themeId}.webp` }),
}));

it.each<[HeroCalendarDesign, string]>([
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
    act(() => applyHeroCalendarDesign(design));
    await checkIllustration();
    act(() => tree.unmount());
    act(() => { tree = create(<HeroCalendarBackground {...props} />); });
    await checkIllustration();
  } finally { act(() => tree.unmount()); }
});
