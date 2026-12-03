import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';
import { buildWeekCalendarRow } from '@entities/day-plan/lib/workStudySchedule';
import { readCanvasEvents } from '@pages/day-plan/model/heroCanvasEvents';
import { overlapsCalendarRange } from '@features/apple-calendar/calendarDates';
import {
  deviceEvents,
  useAppleCalendar,
} from '@features/apple-calendar/appleCalendar';
export async function localCalendarEntries(anchor: Date) {
  const days = buildWeekCalendarRow(anchor);
  const start = new Date(days[0]);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(start.getDate() + 7);
  const entries = [];
  for (const day of days) {
    const date = getLocalDateKey(day);
    for (const event of readCanvasEvents(date)) {
      entries.push({
        date,
        title: event.title.slice(0, 180),
      });
    }
  }
  const linked = await deviceEvents(useAppleCalendar.getState().ids, start, end).catch(() => []);
  for (const event of linked) {
    if (!overlapsCalendarRange(event, start, end)) continue;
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
