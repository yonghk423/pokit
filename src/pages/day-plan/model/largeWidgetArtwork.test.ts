import { calendarPackThemes } from '../lib/cityCalendarPack';
import { ILLUSTRATION_CALENDAR_CATEGORIES } from './illustrationCalendarCategories';
import { isPlainCalendar } from './colorCalendars';
import { isPhotoCalendar } from './freePhotoCalendars';
import { largeWidgetArtwork } from './largeWidgetArtwork';
import { CALENDAR_DESIGNS } from '../ui/HeroCalendarDesigns';
import { RETIRED_CALENDAR_DESIGNS } from './retiredCalendarDesigns';
jest.mock('../ui/CalendarRangePlans', () => ({}));
jest.mock('@features/subscriptions', () => ({}));
jest.mock('../lib/calendarStoreDownload', () => ({}));
jest.mock('../lib/illustrationCalendarAssets', () => ({}));
jest.mock('../ui/IllustrationPlanner', () => ({}));
jest.mock('expo-file-system/legacy', () => ({ documentDirectory: 'file:///docs/' }));
jest.mock('../ui/usePremiumPackPaywall', () => ({}));

it('maps selectable designs to dedicated widget art or a live paper renderer', () => {
  const active = CALENDAR_DESIGNS.filter(({ id }) => !RETIRED_CALENDAR_DESIGNS.has(id));
  const livePapers = active.filter(({ id }) => !largeWidgetArtwork(id));
  expect(livePapers.filter(({ id }) => id !== 'photo' && !isPlainCalendar(id) && !isPhotoCalendar(id)).map(({ id }) => id)).toEqual([]);
  const artwork = new Set(active.map(({ id }) => largeWidgetArtwork(id)).filter(Boolean));
  for (const category of ILLUSTRATION_CALENDAR_CATEGORIES) {
    for (const pack of category.packs) {
      if (pack === 'poster-collection') continue;
      const designs = calendarPackThemes(pack);
      expect(designs.length).toBeGreaterThan(0);
      const reference = largeWidgetArtwork(designs[0].design);
      expect(reference).toBeDefined();
      expect(artwork.has(reference)).toBe(false);
      for (const theme of designs) expect(largeWidgetArtwork(theme.design)).toBe(reference);
      artwork.add(reference);
    }
  }
  expect(artwork.size).toBe(26);
});


it('reuses the selected downloaded poster for the widget', () => {
  for (const theme of calendarPackThemes('poster-collection')) {
    expect(largeWidgetArtwork(theme.design)).toMatchObject({
      source: 'file:///docs/calendar-themes/poster-collection-v1/' + theme.themeId + '/background.webp', compactFocusY: .22,
    });
  }
});
