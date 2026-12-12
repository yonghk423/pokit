import { useMemo, useSyncExternalStore } from 'react';
import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';
import { calendarSourceLabel } from '@features/apple-calendar/calendarSourceLabel';
import { eventsOnDay, type DeviceEvent } from '@features/apple-calendar/calendarDates';
import { translateUiText } from '@shared/lib/i18n/lib/translateUiText';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { toggleCanvasEventStar, useRangeCanvasEvents, type CanvasEvent } from './heroCanvasEvents';

const storageKey = 'pokit:linked-calendar-stars-v1';
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
const snapshot = () => localStorageClient.getItemRaw(storageKey) ?? '[]';

export const linkedEventKey = (event: DeviceEvent) =>
  JSON.stringify([event.calendarId, event.id, event.occurrenceStart ? +new Date(event.occurrenceStart) : null]);

export function toggleLinkedEventStar(event: DeviceEvent) {
  toggleLinkedStar(linkedEventKey(event));
}

function toggleLinkedStar(key: string) {
  const stars = new Set<string>(localStorageClient.getJson<string[]>(storageKey) ?? []);
  if (stars.has(key)) stars.delete(key);
  else stars.add(key);
  localStorageClient.setJson(storageKey, [...stars]);
  listeners.forEach(listener => listener());
}

export function togglePlannerEventStar(date: string, id: string, linked?: boolean) {
  if (linked) toggleLinkedStar(id);
  else toggleCanvasEventStar(date, id);
}

export function useLinkedEventStars() {
  const raw = useSyncExternalStore(subscribe, snapshot, snapshot);
  return useMemo(() => new Set<string>(JSON.parse(raw)), [raw]);
}

type LinkedCalendarTab = 'gmail' | 'ios';
export type PlannerCalendarTab = 'main' | LinkedCalendarTab;
export type PlannerAgendaEntry = {
  date: string;
  event: CanvasEvent;
  linked?: boolean;
  calendarTab?: LinkedCalendarTab;
  location?: string;
  savedUrl?: string;
};

function plannerCalendarTab(event: DeviceEvent): LinkedCalendarTab {
  const google = event.calendarId.startsWith('google:') || event.calendarId.startsWith('google-task:') ||
    calendarSourceLabel(event.sourceName, event.sourceType, false) === 'Google Calendar';
  return google ? 'gmail' : 'ios';
}

export function usePlannerEvents(days: Date[], linked: DeviceEvent[], repeatAcrossDays = false) {
  const keys = useMemo(() => days.map(getLocalDateKey), [days]);
  const own = useRangeCanvasEvents(keys);
  const stars = useLinkedEventStars();
  const agenda: PlannerAgendaEntry[] = [...own];
  const seen = new Set<string>();
  for (const day of days) {
    const date = getLocalDateKey(day);
    for (const event of eventsOnDay(linked, day)) {
      const id = linkedEventKey(event);
      const occurrence = repeatAcrossDays ? `${date}:${id}` : id;
      if (seen.has(occurrence)) continue;
      seen.add(occurrence);
      const start = new Date(event.startDate);
      const time = !event.allDay && getLocalDateKey(start) === date
        ? [start.getHours(), start.getMinutes()].map(n => String(n).padStart(2, '0')).join(':') : undefined;
      agenda.push({ date, linked: true, calendarTab: plannerCalendarTab(event), location: event.location, savedUrl: event.url, event: { id, title: event.title?.trim() || translateUiText("제목 없는 일정"), time, important: stars.has(id) } });
    }
  }
  agenda.sort((a, b) => a.date.localeCompare(b.date) || (a.event.time ?? '').localeCompare(b.event.time ?? ''));
  return { own, agenda };
}
