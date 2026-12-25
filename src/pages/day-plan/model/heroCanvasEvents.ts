import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { useFocusEffect } from 'expo-router';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';

import { savedRecommendationUrl } from '../../../../supabase/functions/daily-recommendation/venueSearch';
import type { I18nKey } from '@shared/lib/i18n';

export type SavedRecommendation = { name: string; url: string; description: string; linkLabel: I18nKey };
export type CanvasEvent = { recommendation?: SavedRecommendation; id: string; createdOn?: string; needsPlanRecommendation?: boolean; title: string; time?: string; important?: boolean; pen?: string; paper?: string; inlineTitle?: string; illustrations?: string[]; illustration?: string };
const monthSnapshots = new Map<string, string>();
const listeners = new Set<(date?: string) => void>();
export const subscribeCanvasEvents = (listener: (date?: string) => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const notify = (date?: string) => listeners.forEach(listener => listener(date));
export function readCanvasEvents(date: string): CanvasEvent[] {
  const saved = localStorageClient.getJson<CanvasEvent[]>(`pokit:canvas-events:${date}`);
  return Array.isArray(saved) ? saved : [];
}
function makeRangeSnapshot(keys: string[]) {
  let previous: (string | null)[] = [];
  return () => {
    const days = keys.map(date => localStorageClient.getItemRaw(`pokit:canvas-events:${date}`));
    if (days.length === previous.length && days.every((raw, index) => raw === previous[index])) return previous;
    previous = days;
    return days;
  };
}
export function useRangeCanvasEvents(keys: string[]) {
  const snapshot = useMemo(() => makeRangeSnapshot(keys), [keys]);
  const days = useSyncExternalStore(subscribeCanvasEvents, snapshot, snapshot);
  return useMemo(() => days.flatMap((raw, index) => {
    if (!raw) return [];
    try {
      const events: CanvasEvent[] = JSON.parse(raw);
      return events.filter(event => event.title?.trim()).map(event => ({ date: keys[index], event }));
    } catch { return []; }
  }), [keys, days]);
}
export function saveCanvasEvents(date: string, events: CanvasEvent[]) {
  localStorageClient.setJson(`pokit:canvas-events:${date}`, events);
  monthSnapshots.delete(date.slice(0, 7));
  notify(date);
}
export function toggleCanvasEventStar(date: string, id: string) {
  const events = readCanvasEvents(date);
  const index = events.findIndex(event => event.id === id);
  if (index === -1) return events;
  events[index] = { ...events[index], important: !events[index].important };
  saveCanvasEvents(date, events);
  return events;
}
export function createCanvasEventId() {
  return `${Date.now()}:${Math.random().toString(36).slice(2)}`;
}
export function canvasEventCreatedOn(event: CanvasEvent) {
  if (event.createdOn) return event.createdOn;
  // Older diary events only recorded a timestamp in the generated ID.
  const timestamp = /^(\d{13}):[a-z0-9]+$/.exec(event.id)?.[1];
  return timestamp ? getLocalDateKey(new Date(Number(timestamp))) : undefined;
}

export function appendCanvasEvent(date: string, event: Omit<CanvasEvent, 'id' | 'createdOn' | 'needsPlanRecommendation'>, id = createCanvasEventId()) {
  const next = [...readCanvasEvents(date), { ...event, id, createdOn: getLocalDateKey(), needsPlanRecommendation: true }];
  saveCanvasEvents(date, next);
  return next;
}

export function saveRecommendationEvent(date: string, recommendation: SavedRecommendation) {
  const url = savedRecommendationUrl(recommendation);
  const exists = readCanvasEvents(date).some(event =>
    event.recommendation?.name === recommendation.name && savedRecommendationUrl(event.recommendation) === url);
  if (!exists) appendCanvasEvent(date, { title: recommendation.name, recommendation: { ...recommendation, url } });
}

export function canvasMonthDateKeys(year: number, month: number): string[] {
  return Array.from({ length: new Date(year, month + 1, 0).getDate() }, (_, i) => getLocalDateKey(new Date(year, month, i + 1, 12)));
}

export function canvasEventDates(year: number, month: number): string[] {
  return canvasMonthDateKeys(year, month).filter(date => readCanvasEvents(date).some(event => event.title.trim()));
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
  const dates = useSyncExternalStore(subscribeCanvasEvents, snapshot, snapshot);
  return useMemo(() => dates ? dates.split(',') : [], [dates]);
}
