import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';
import { buildWeekCalendarRow } from '@entities/day-plan/lib/workStudySchedule';
import { calendarNoteStyle } from './calendarNoteStyle';
import { PHOTO_CALENDARS } from './freePhotoCalendars';
import type { HeroCalendarDesign } from './heroCalendarDesign';
import { largeWidgetArtwork } from './largeWidgetArtwork';
import { shiftPlannerDate } from './illustrationPlanner';
import { premiumPapers, isPremiumPaper } from './premiumCalendarPapers';

const photoThumbnails = new Map<string, number>(PHOTO_CALENDARS.map(theme => [theme.id, theme.thumbnail]));

export function compactCalendarWidgetTheme(design: HeroCalendarDesign) {
  const { paper, ink, accent, rule, id } = calendarNoteStyle(design);
  const premium = isPremiumPaper(design) ? premiumPapers[design] : undefined;
  const widgetArtwork = largeWidgetArtwork(design);
  const photoThumbnail = photoThumbnails.get(design);
  const scene = widgetArtwork?.compactFocusY !== undefined || photoThumbnail !== undefined;
  const asset = design === 'kraft-clip' ? require('../../../../assets/pro-store-previews/kraft-clip.webp') as number
    : widgetArtwork?.source ?? photoThumbnail;
  return {
    design,
    presentation: scene ? 'scene' : design === 'kraft-clip' ? 'clip' : design === 'photo' ? 'photo' : 'paper',
    focusY: widgetArtwork?.compactFocusY ?? (design === 'photo' ? .5 : .14),
    paper: id === 'city' && premium ? premium.paper : paper,
    ink, accent, rule,
    asset,
  };
}

// Cache the current week and the following three weeks so WidgetKit can
// advance the date and week even when the app has not been opened overnight.
export function compactCalendarWidgetDays(today: Date) {
  const monday = buildWeekCalendarRow(today)[0];
  return Array.from({ length: 28 }, (_, offset) => shiftPlannerDate(monday, offset));
}

export function compactCalendarWidgetDayKeys(today: Date) {
  return compactCalendarWidgetDays(today).map(getLocalDateKey);
}
