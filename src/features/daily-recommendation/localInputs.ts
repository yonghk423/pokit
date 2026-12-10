import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';
import { buildWeekCalendarRow } from '@entities/day-plan/lib/workStudySchedule';
import { linkedEventKey } from '@pages/day-plan/model/linkedEventStars';
import { overlapsCalendarRange } from '@features/apple-calendar/calendarDates';
import { useAppleCalendar } from '@features/apple-calendar/appleCalendar';
import { hasCalendarProAccess, hasGoogleCalendarAccess } from '@features/apple-calendar/calendarProAccess';
import { useGoogleCalendar } from '@features/apple-calendar/googleCalendar';
import { readCalendarRange } from '@features/apple-calendar/readCalendarRange';

export async function linkedCalendarEntries(anchor: Date) {
  const start = new Date(buildWeekCalendarRow(anchor)[0]);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(start.getDate() + 7);
  const { email, tasksEmail } = useGoogleCalendar.getState();
  const { events: linked } = await readCalendarRange(start, end, hasCalendarProAccess() ? useAppleCalendar.getState().ids : [],
    email && hasGoogleCalendarAccess() ? email : null, !!email && tasksEmail === email, false);
  return linked.filter(event => event.title?.trim() && overlapsCalendarRange(event, start, end)).map(event => {
    const begins = new Date(event.startDate);
    const date = getLocalDateKey(new Date(Math.max(+start, +begins)));
    const time = event.allDay || getLocalDateKey(begins) !== date ? '' :
      [begins.getHours(), begins.getMinutes()].map(part => String(part).padStart(2, '0')).join(':');
    return { id: linkedEventKey(event), date, time, title: event.title.trim(), location: event.location, savedUrl: event.url };
  });
}
