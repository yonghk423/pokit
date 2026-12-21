import { isCafeCalendar } from '../model/winterCafe';
import { POSTER_COLLECTION_LAYOUTS } from './posterCollectionLayouts';
import { CALENDAR_ARTWORK_LAYOUTS, CALENDAR_ARTWORK_SIZES, type CalendarRegion } from './illustrationCalendarLayouts';
export { CALENDAR_ARTWORK_SIZES };
const ARTWORK_SIZES: Record<string, readonly [number, number]> = CALENDAR_ARTWORK_SIZES;

export function calendarRegionFrame([left, top, width, height]: CalendarRegion, canvasWidth: number, canvasHeight: number) {
  return { left: left * canvasWidth, top: top * canvasHeight, width: width * canvasWidth, height: height * canvasHeight };
}

/** Fill the screen with one aspect-preserving image; overlay coordinates use this same frame. */
export function fitCalendarArtwork(themeId: string, width: number, height: number, topInset = 0, bottomInset = 0) {
  const layout = CALENDAR_ARTWORK_LAYOUTS[themeId];
  if (Object.hasOwn(POSTER_COLLECTION_LAYOUTS, themeId)) {
    const gridBottom = layout.grid[1] + layout.grid[3];
    return { width, height: Math.max(1, Math.min(height, (height - bottomInset - 8) / gridBottom)), left: 0, top: 0 };
  }
  const [sourceWidth, sourceHeight] = ARTWORK_SIZES[themeId] ?? [852, 1846];
  // Snow is an unframed background: cover the complete screen, while dates use
  // viewport coordinates so narrow devices never crop a calendar column.
  if (themeId.startsWith('season-winter-')) {
    return { width, height, left: 0, top: 0 };
  }
  const scale = Math.max(width / sourceWidth, height / sourceHeight);
  const frameWidth = sourceWidth * scale, frameHeight = sourceHeight * scale;
  const minTop = Math.max(height - frameHeight, topInset + 8 - (layout?.month[1] ?? .43) * frameHeight);
  const gridBottom = layout ? layout.grid[1] + layout.grid[3] : .86;
  const maxTop = Math.min(0, height - bottomInset - 8 - gridBottom * frameHeight);
  // Shift the complete artwork and all of its controls together. Never add a second background.
  const top = Math.max(height - frameHeight, Math.min(0, Math.min(maxTop, Math.max(minTop, (height - frameHeight) / 2))));
  return { width: frameWidth, height: frameHeight, left: (width - frameWidth) / 2, top };
}

/** One shared layout for every day, regardless of whether a photo/event exists. */
export function calendarCellContents(width: number, height: number, themeId?: string) {
  const inset = Math.min(width, height) * .06;
  const numberSize = Math.min(width * .40, height * .40, 26);
  const numberHeight = numberSize * 1.18;
  const numberTop = inset;
  // Leave room for the date ring and the tilted photo on the café paper.
  const photoTop = numberTop + (isCafeCalendar(themeId) ? numberHeight + numberSize * .06 + inset : numberHeight * .72);
  // Expand only the photo; the date and calibrated cell coordinates stay unchanged.
  const photoHeight = height - photoTop - inset;
  const photoWidth = width * .82;
  return { numberSize, numberHeight, numberTop, photoTop, photoHeight, photoWidth };
}

