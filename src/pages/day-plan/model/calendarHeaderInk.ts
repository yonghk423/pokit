import { WINTER_CAFE, winterCafeColors } from './winterCafe';
import { colorCalendar } from './colorCalendars';
import { contrastingForeground } from '@shared/lib/colorMath';
import { PHOTO_CALENDARS } from './freePhotoCalendars';
import { isIllustrationCalendarDesign } from './heroCalendarDesign';

const black = '#000000';
const white = '#FFFFFF';

export function calendarHeaderInk(design: string) {
  if (design === WINTER_CAFE) return { color: winterCafeColors.ink, outlineColor: winterCafeColors.paper };
  const colorTheme = colorCalendar(design);
  if (colorTheme) return { color: colorTheme.ink, outlineColor: undefined };
  const photo = PHOTO_CALENDARS.find(theme => theme.id === design);
  const color = photo ? ('headerInk' in photo ? photo.headerInk : contrastingForeground(photo.ink, black, white)) : black;
  return {
    color,
    outlineColor: photo || isIllustrationCalendarDesign(design)
      ? color === black ? white : black
      : undefined,
  };
}
