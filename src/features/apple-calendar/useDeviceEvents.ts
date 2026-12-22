import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { selectIsPro, useSubscriptionStore } from '@features/subscriptions/model/subscriptionStore';
import { calendarError, useAppleCalendar } from './appleCalendar';
import { canUseGoogleCalendar, hasCalendarProAccess } from './calendarProAccess';
import type { DeviceEvent } from './calendarDates';
import { useGoogleCalendar } from './googleCalendar';
import { readCalendarRange } from './readCalendarRange';

type MonthResult = { events: DeviceEvent[]; error: string; nearby: boolean; partial: boolean };
const emptyEvents: DeviceEvent[] = [];
const emptyIds: string[] = [];
const listeners = new Map<() => void, number>();

// The calendar, diary and widget share one in-memory view of the current selection.
// Never persist event details or allow a previous connection's response to repopulate it.
let selection = '';
const months = new Map<number, MonthResult>();
const pending = new Map<number, { nearby: boolean; done: Promise<void>; fallback?: MonthResult }>();
function clearSelection() {
  selection = '';
  months.clear();
  pending.clear();
}
useAppleCalendar.subscribe((next, prev) => {
  if (next.ids !== prev.ids) clearSelection();
});
useGoogleCalendar.subscribe((next, prev) => {
  if (next.email !== prev.email || next.tasksEmail !== prev.tasksEmail) clearSelection();
});

function snapshot(month: number): MonthResult | undefined {
  const exact = months.get(month);
  if (exact) return exact;
  // An adjacent request finishing first can cover only part of a week spanning
  // two months. Do not mistake it for this month's complete initial result.
  const running = pending.get(month);
  if (running) return running.fallback;
  for (const center of [month - 1, month + 1]) {
    const adjacent = months.get(center);
    if (adjacent?.nearby && !adjacent.partial && !adjacent.error) return adjacent;
  }
}

function publish(index: number, result: MonthResult) {
  const previous = months.get(index);
  if (previous?.nearby === result.nearby && previous.partial === result.partial && previous.error === result.error &&
    previous.events.length === result.events.length && JSON.stringify(previous.events) === JSON.stringify(result.events)) return;
  months.delete(index);
  months.set(index, result);
  // Browsing far ahead must not evict the still-mounted current week or widget.
  if (months.size > 12) {
    const visible = new Set(listeners.values());
    for (const month of months.keys()) {
      if (!visible.has(month)) months.delete(month);
      if (months.size <= 12) break;
    }
  }
  listeners.forEach((_, notify) => notify());
}

export function useDeviceEvents(year: number, month: number, ko: boolean, enabled = true, nearbyMonths = false) {
  const isPro = useSubscriptionStore(selectIsPro);
  const selected = useAppleCalendar(state => state.ids);
  const ids = hasCalendarProAccess() ? selected : emptyIds;
  const google = useGoogleCalendar(state => state.email);
  const email = canUseGoogleCalendar(isPro) ? google : null;
  const tasksEmail = useGoogleCalendar(state => state.tasksEmail);
  const tasks = !!email && tasksEmail === email;
  const connected = enabled && (!!email || ids.length > 0);
  const source = JSON.stringify([ids, google, tasksEmail, email, ko]);
  const index = year * 12 + month;
  const subscribe = useCallback((notify: () => void) => {
    if (connected) listeners.set(notify, index);
    return () => { listeners.delete(notify); };
  }, [connected, index]);
  const read = () => connected && source === selection ? snapshot(index) : undefined;
  const result = useSyncExternalStore(subscribe, read, read);

  const refresh = useCallback(async () => {
    if (!connected || selection !== source) return;
    // A detail view may reuse the planner's wider request, but must never narrow it.
    const nearby = nearbyMonths || !!months.get(index)?.nearby;
    const running = pending.get(index);
    if (running && (running.nearby || !nearby)) return running.done;
    const fallback = snapshot(index);
    const start = new Date(year, month - Number(nearby), 1);
    const end = new Date(year, month + 1 + Number(nearby), 1);
    const done = readCalendarRange(start, end, ids, email, tasks, ko, events => {
      if (pending.get(index)?.done !== done) return;
      // Keep complete snapshots intact during a background refresh.
      const current = snapshot(index);
      if (!current || current.partial) publish(index, { events, error: '', nearby, partial: true });
    })
      .catch(error => ({ events: [], error: calendarError(error, ko) }))
      .then(next => {
        if (pending.get(index)?.done !== done) return;
        pending.delete(index);
        publish(index, { ...next, nearby, partial: false });
      });
    pending.set(index, { nearby, done, fallback });
    return done;
  }, [connected, source, index, year, month, nearbyMonths, ids, email, tasks, ko]);

  useEffect(() => {
    if (selection !== source) {
      clearSelection();
      selection = source;
    }
    if (!connected) return;
    void refresh();
    // Refresh on return even when the iOS widget bridge isn't mounted.
    // Transient inactive states (such as a system dialog) don't start another read.
    let backgrounded = AppState.currentState === 'background';
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'background') backgrounded = true;
      if (state === 'active' && backgrounded) {
        backgrounded = false;
        void refresh();
      }
    });
    return () => subscription.remove();
  }, [source, connected, refresh]);

  // A cache miss is pending on the first render, before the read effect starts.
  // Revalidation (including a previously empty month) keeps the last settled UI.
  return { connected, googleConnected: connected && !!email, events: result?.events ?? emptyEvents, error: result?.error ?? '',
    loading: connected && (!result || result.partial), refresh };
}
