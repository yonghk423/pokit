import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';
import { readCanvasEvents } from '@pages/day-plan/model/heroCanvasEvents';
import {
  deviceEvents,
  useAppleCalendar,
} from '@features/apple-calendar/appleCalendar';
export async function localCalendarEntries(now: Date) {
  const cursor = new Date(now);
  cursor.setHours(0, 0, 0, 0);
  const start = new Date(cursor);
  const entries = [];
  for (let i = 0; i < 8; i++, cursor.setDate(cursor.getDate() + 1)) {
    const date = getLocalDateKey(cursor);
    for (const event of readCanvasEvents(date)) {
      entries.push({
        date,
        title: event.title.slice(0, 180),
      });
    }
  }
  const linked = await deviceEvents(useAppleCalendar.getState().ids, start, cursor).catch(() => []);
  for (const event of linked) {
    entries.push({
      date: getLocalDateKey(new Date(Math.max(+start, +new Date(event.startDate)))),
      title: event.title.slice(0, 180),
      location: event.location?.slice(0, 300),
    });
  }
  return entries.filter((e) => e.title.trim()).sort((a, b) =>
    a.date.localeCompare(b.date)
  ).slice(0, 64);
}
