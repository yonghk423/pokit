import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';

export type DeviceEvent = { id: string; calendarId: string; title: string; location?: string; url?: string; startDate: string | Date; endDate: string | Date; allDay?: boolean; occurrenceStart?: string | Date; calendarTitle?: string; sourceName?: string; sourceType?: string };
/** EventKit end dates are exclusive, including multi-day all-day events. */
export function overlapsCalendarRange(event: DeviceEvent, start: Date, end: Date) {
  const from = new Date(event.startDate).getTime(), to = new Date(event.endDate).getTime();
  return from < end.getTime() && (to > start.getTime() || (from === to && from >= start.getTime()));
}

function calendarOrder(a: DeviceEvent, b: DeviceEvent) {
  return Number(!!b.allDay) - Number(!!a.allDay) || +new Date(a.startDate) - +new Date(b.startDate);
}

export function eventsOnDay(events: DeviceEvent[], day: Date) {
  const start = new Date(day.getFullYear(), day.getMonth(), day.getDate());
  const end = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
  return events.filter(event => overlapsCalendarRange(event, start, end))
    .sort(calendarOrder);
}

/** Group occurrences into the local dates they occupy within [start, end). */
export function calendarDaySections(events: DeviceEvent[], start: Date, end: Date) {
  const sections = new Map<string, { key: string; day: Date; data: DeviceEvent[] }>();
  for (const event of events) {
    if (!overlapsCalendarRange(event, start, end)) continue;
    const from = +new Date(event.startDate);
    const until = Math.min(+end, +new Date(event.endDate));
    const day = new Date(Math.max(+start, from));
    day.setHours(0, 0, 0, 0);
    // A zero-duration occurrence still belongs to its start day.
    do {
      const key = getLocalDateKey(day);
      const section = sections.get(key);
      if (section) section.data.push(event);
      else sections.set(key, { key, day: new Date(day), data: [event] });
      day.setHours(24, 0, 0, 0);
    } while (+day < until);
  }
  return Array.from(sections.values()).sort((a, b) => +a.day - +b.day)
    .map(section => ({ ...section, data: section.data.sort(calendarOrder) }));
}
