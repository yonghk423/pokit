import { useMemo, useSyncExternalStore } from 'react';
import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';
import { eventsOnDay, type DeviceEvent } from '@features/apple-calendar/calendarDates';
import { translateUiText } from '@shared/lib/i18n/lib/translateUiText';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { useRangeCanvasEvents, type CanvasEvent } from './heroCanvasEvents';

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
  const stars = new Set<string>(localStorageClient.getJson<string[]>(storageKey) ?? []);
  const key = linkedEventKey(event);
  if (stars.has(key)) stars.delete(key);
  else stars.add(key);
  localStorageClient.setJson(storageKey, [...stars]);
  listeners.forEach(listener => listener());
}

export function useLinkedEventStars() {
  const raw = useSyncExternalStore(subscribe, snapshot, snapshot);
  return useMemo(() => new Set<string>(JSON.parse(raw)), [raw]);
}

export function usePlannerEvents(days: Date[], linked: DeviceEvent[]) {
  const keys = useMemo(() => days.map(getLocalDateKey), [days]);
  const own = useRangeCanvasEvents(keys);
  const stars = useLinkedEventStars();
  const agenda: { date: string; event: CanvasEvent; linked?: boolean }[] = own.filter(item => item.event.important);
  const seen = new Set<string>();
  const favorites = linked.filter(event => stars.has(linkedEventKey(event)));
  for (const day of days) {
    for (const event of eventsOnDay(favorites, day)) {
      const id = linkedEventKey(event);
      if (seen.has(id)) continue;
      seen.add(id);
      const start = new Date(event.startDate);
      const date = getLocalDateKey(day);
      const time = !event.allDay && getLocalDateKey(start) === date
        ? [start.getHours(), start.getMinutes()].map(n => String(n).padStart(2, '0')).join(':') : undefined;
      agenda.push({ date, linked: true, event: { id, title: event.title?.trim() || translateUiText("제목 없는 일정"), time } });
    }
  }
  agenda.sort((a, b) => a.date.localeCompare(b.date) || (a.event.time ?? '').localeCompare(b.event.time ?? ''));
  return { own, agenda };
}
