import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { useFocusEffect } from 'expo-router';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';

export type CanvasEvent = { id: string; title: string; time?: string; important?: boolean; pen?: string; paper?: string; inlineTitle?: string; illustrations?: string[]; illustration?: string };
const monthSnapshots = new Map<string, string>();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const notify = () => listeners.forEach(listener => listener());
export function readCanvasEvents(date: string): CanvasEvent[] {
  const saved = localStorageClient.getJson<CanvasEvent[]>(`pokit:canvas-events:${date}`);
  return Array.isArray(saved) ? saved : [];
}
export function useRangeCanvasEvents(keys: string[]) {
  const snapshot = useCallback(() => JSON.stringify(keys.map(date => localStorageClient.getItemRaw(`pokit:canvas-events:${date}`))), [keys]);
  const serialized = useSyncExternalStore(subscribe, snapshot, snapshot);
  return useMemo(() => {
    const days = JSON.parse(serialized) as (string | null)[];
    return days.flatMap((raw, index) => {
      if (!raw) return [];
      try {
        const events: CanvasEvent[] = JSON.parse(raw);
        return events.filter(event => event.title?.trim()).map(event => ({ date: keys[index], event }));
      } catch { return []; }
    });
  }, [keys, serialized]);
}
export function saveCanvasEvents(date: string, events: CanvasEvent[]) {
  localStorageClient.setJson(`pokit:canvas-events:${date}`, events);
  monthSnapshots.delete(date.slice(0, 7));
  notify();
}
export function appendCanvasEvent(date: string, event: Omit<CanvasEvent, 'id'>) {
  const next = [...readCanvasEvents(date), { ...event, id: `${Date.now()}:${Math.random().toString(36).slice(2)}` }];
  saveCanvasEvents(date, next);
  return next;
}

export function canvasEventDates(year: number, month: number): string[] {
  return Array.from({ length: new Date(year, month + 1, 0).getDate() }, (_, i) => getLocalDateKey(new Date(year, month, i + 1, 12)))
    .filter(date => readCanvasEvents(date).some(event => event.title.trim()));
}
export function useCanvasEventDates(year: number, month: number) {
  useFocusEffect(useCallback(() => { monthSnapshots.clear(); notify(); }, []));
  const monthKey = getLocalDateKey(new Date(year, month, 1, 12)).slice(0, 7);
  const snapshot = () => {
    const cached = monthSnapshots.get(monthKey);
    if (cached !== undefined) return cached;
    const value = canvasEventDates(year, month).join(',');
    monthSnapshots.set(monthKey, value);
    return value;
  };
  const dates = useSyncExternalStore(subscribe, snapshot, snapshot);
  return dates ? dates.split(',') : [];
}
