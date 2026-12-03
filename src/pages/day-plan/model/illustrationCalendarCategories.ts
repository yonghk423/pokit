import type { CalendarPackId } from '../lib/cityCalendarPack';

export const ILLUSTRATION_CALENDAR_CATEGORIES = [
  {
    id: 'character',
    labelKey: 'comicCalendar.categoryCharacterIllustration',
    packs: ['city', 'everyday', 'warm-sepia', 'citypop-retro', 'textured-watercolor'],
  },
  { id: 'poster', labelKey: 'comicCalendar.posterCollection00', packs: ['poster-collection'] },
  { id: 'season', labelKey: 'comicCalendar.categorySeason', packs: ['season-spring', 'season-summer', 'season-autumn', 'season-winter'] },
] as const satisfies readonly { id: string; labelKey: string; packs: readonly CalendarPackId[] }[];

export type IllustrationCalendarCategoryId = typeof ILLUSTRATION_CALENDAR_CATEGORIES[number]['id'];
