import { useMemo, useSyncExternalStore } from 'react';
import { getLocalDateKey, parseLocalDateKeyToDate } from '@entities/day-plan/lib/localDateKey';
import { buildWeekCalendarRow } from '@entities/day-plan/lib/workStudySchedule';
import { useTodayDate } from '@shared/lib/time/useTodayDate';
import { canvasEventCreatedOn, readCanvasEvents, subscribeCanvasEvents } from '@pages/day-plan/model/heroCanvasEvents';
import { savedRecommendationUrl } from '../../../supabase/functions/daily-recommendation/venueSearch';
import type { PlanInput } from '../../../supabase/functions/daily-recommendation/planCardTypes';

type SourceEvent = Omit<PlanInput, 'date' | 'clarification'> & { id: string; createdOn?: string };
type Listener = (date?: string) => void;

// Each source owns consent and sync. Return only ready, authorized events synchronously.
// When a day changes (including a late sync), notify with its local YYYY-MM-DD key.
export type PlanSource = {
  id: string;
  readDay: (date: string) => readonly SourceEvent[];
  subscribe: (listener: Listener) => () => void;
};

export const daylight: PlanSource = {
  id: 'daylight',
  subscribe: subscribeCanvasEvents,
  readDay: date => readCanvasEvents(date).map(event => ({
    id: event.id, title: event.title, time: event.time ?? '',
    savedUrl: event.recommendation && savedRecommendationUrl(event.recommendation), createdOn: canvasEventCreatedOn(event),
  })),
};

// Send the time with new requests, but moving an event within the day keeps its card.
export function planSignature(date: string, title: string, _time = '', location = '', savedUrl = '') {
  return JSON.stringify([date, title.trim(), location, savedUrl]);
}

export function matchesPlanSignature(stored: string | undefined, signature: string) {
  if (!stored) return false;
  if (stored === signature) return true;
  try {
    // Older installations stored [date, title, time, location, savedUrl].
    const legacy = JSON.parse(stored);
    return Array.isArray(legacy) && legacy.length === 5 &&
      JSON.stringify([legacy[0], legacy[1], legacy[3], legacy[4]]) === signature;
  } catch {
    return false;
  }
}

export type PlanEntry = SourceEvent & { date: string; signature: string };

export function createPlanAgenda(sources: readonly PlanSource[]) {
  function read(dates: readonly string[]): PlanEntry[] {
    const entries = new Map<string, PlanEntry>();
    for (const date of dates) {
      for (const source of sources) {
        for (const event of source.readDay(date)) {
          if (!event.title.trim()) continue;
          // Preserve existing Daylight cache keys. Other sources may reuse the same event ID.
          const id = source.id === daylight.id ? event.id : JSON.stringify([source.id, event.id]);
          const signature = planSignature(date, event.title, event.time, event.location, event.savedUrl);
          entries.set(id, { ...event, id, date, signature });
        }
      }
    }
    return [...entries.values()];
  }

  function subscribe(listener: Listener) {
    const unsubscribe = sources.map(source => source.subscribe(listener));
    return () => unsubscribe.forEach(stop => stop());
  }

  return { read, subscribe };
}

// The same allowlist drives background requests, retries and the AI sheet.
export const planAgenda = createPlanAgenda([daylight]);

export function planWeekDates(now: Date) {
  return buildWeekCalendarRow(now).map(getLocalDateKey);
}

function createWeekStore(dates: string[]) {
  const read = () => planAgenda.read(dates).sort((a, b) =>
    a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
  let entries = read();
  function subscribe(notify: () => void) {
    const update = (date?: string) => {
      if (date && !dates.includes(date)) return;
      entries = read();
      notify();
    };
    const stop = planAgenda.subscribe(update);
    update(); // Include changes between render and subscription.
    return stop;
  }
  return { subscribe, snapshot: () => entries };
}

// The bulb follows the same week and sources as the sheet, even while browsing another month.
export function useCurrentPlanWeek() {
  const today = getLocalDateKey(useTodayDate());
  const days = useMemo(() => buildWeekCalendarRow(parseLocalDateKeyToDate(today)!), [today]);
  const store = useMemo(() => createWeekStore(days.map(getLocalDateKey)), [days]);
  const agenda = useSyncExternalStore(store.subscribe, store.snapshot, store.snapshot);
  return { today, days, agenda };
}
