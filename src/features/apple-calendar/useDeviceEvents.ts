import { readCalendarRange } from './readCalendarRange';
import { selectIsPro, useSubscriptionStore } from '@features/subscriptions/model/subscriptionStore';
import { canUseGoogleCalendar, hasCalendarProAccess } from './calendarProAccess';
import { useGoogleCalendar } from './googleCalendar';
import { useCallback, useEffect, useState } from 'react';
import { calendarError, useAppleCalendar } from './appleCalendar';
import type { DeviceEvent } from './calendarDates';
export function useDeviceEvents(year: number, month: number, ko: boolean, enabled = true, nearbyMonths = false) {
  const isPro = useSubscriptionStore(selectIsPro);
  const canReadApple = enabled && hasCalendarProAccess();
  const canReadGoogle = enabled && canUseGoogleCalendar(isPro);
  const [refreshKey, setRefreshKey] = useState(0);
  const refresh = useCallback(() => setRefreshKey(value => value + 1), []);
  const [loading, setLoading] = useState(false);
  const email = useGoogleCalendar(state => state.email);
  const tasksEmail = useGoogleCalendar(state => state.tasksEmail);
  const ids = useAppleCalendar(state => state.ids);
  const connected = (canReadGoogle && !!email) || (canReadApple && ids.length > 0);
  type MonthResult = { events: DeviceEvent[]; error: string };
  const [cache, setCache] = useState(() => new Map<string, MonthResult>());
  const source = JSON.stringify([canReadGoogle, canReadApple, email, tasksEmail, ids, ko]);
  const key = useCallback((y: number, m: number) => JSON.stringify([source, y, m]), [source]);
  useEffect(() => {
    setCache(new Map());
  }, [source, connected]);
  useEffect(() => {
    if (!connected) return;
    let alive = true, revision = 0;
    const refresh = async () => {
      const current = ++revision;
      setLoading(true);
      try {
        const start = new Date(year, month - Number(nearbyMonths), 1), end = new Date(year, month + 1 + Number(nearbyMonths), 1);
        const {events, error} = await readCalendarRange(start, end, canReadApple ? ids : [],
          canReadGoogle ? email : null, tasksEmail === email, ko);
        if (alive && current === revision) {
          setCache(previous => {
            const next = new Map(previous);
            for (let offset = -Number(nearbyMonths); offset <= Number(nearbyMonths); offset++) {
              const date = new Date(year, month + offset, 1);
              if (offset === 0 || !error) next.set(key(date.getFullYear(), date.getMonth()), { events, error });
            }
            return next;
          });
        }
      } catch (error) {
        if (alive && current === revision) {
          setCache(previous => new Map(previous).set(key(year, month), {events: [], error: calendarError(error, ko)}));
        }
      }
      finally { if (alive && current === revision) setLoading(false); }
    };
    void refresh();
    return () => { alive = false; };
  }, [email, tasksEmail, ids, year, month, ko, refreshKey, connected, nearbyMonths, canReadApple, canReadGoogle, key]);
  // Clear synchronously on disconnect, even before the effect runs.
  return { connected, ...((connected && cache.get(key(year, month))) || { events: [], error: '' }), loading: connected && loading, refresh };
}
