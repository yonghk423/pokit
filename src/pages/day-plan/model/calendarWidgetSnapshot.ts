import { NativeModules, Platform } from 'react-native';
import { useAppSessionStore } from '@shared/lib/app-session';
import { getClockNow } from '@shared/lib/time/appClock';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import type { ComicDiary } from '../lib/heroDiaryStorage';
import type { HeroCalendarDesign } from './heroCalendarDesign';

type CalendarContext = { month: Date; today: Date; eventDates: string[] };
type SavedContext = { month: number; today: number; eventDates: string[] };
export type CalendarWidgetSnapshot = CalendarContext & {
  design: HeroCalendarDesign;
  diaries: ComicDiary[];
  revision: number;
};

const contextKey = 'pokit:calendar-widget-context';
let snapshot: CalendarWidgetSnapshot | null = null;
let contextSignature: string | undefined;
let revision = 0;
const listeners = new Set<() => void>();
const pending = new Map<number, () => void>();

useAppSessionStore.subscribe(() => {
  snapshot = null;
  contextSignature = undefined;
  pending.forEach(finish => finish());
  listeners.forEach(listener => listener());
});

export const calendarWidgetAvailable = () => Platform.OS === 'ios' && Boolean(
  NativeModules.PokitWidgetSync?.syncCalendarWidgetImageForFamily || NativeModules.PokitWidgetSync?.syncCalendarWidgetImage,
);
export const getCalendarWidgetSnapshot = () => snapshot;
export function subscribeCalendarWidgetSnapshot(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function publish(value: CalendarWidgetSnapshot) {
  snapshot = value;
  listeners.forEach(listener => listener());
}

export function updateCalendarWidget(input: Omit<CalendarWidgetSnapshot, 'revision'>) {
  if (!calendarWidgetAvailable()) return;
  const saved: SavedContext = { month: input.month.getTime(), today: input.today.getTime(), eventDates: input.eventDates };
  const signature = JSON.stringify(saved);
  if (signature !== contextSignature) {
    contextSignature = signature;
    localStorageClient.setJson(contextKey, saved);
  }
  const current = snapshot;
  if (current?.design === input.design && current.diaries === input.diaries &&
    current.month.getTime() === saved.month && current.today.getTime() === saved.today &&
    current.eventDates.join(',') === input.eventDates.join(',')) return;
  publish({ ...input, revision });
}

export function finishCalendarWidgetSnapshot(published: number) {
  pending.forEach((finish, requested) => { if (published >= requested) finish(); });
}

export const isCalendarWidgetSnapshotPending = (requested: number | undefined) => requested !== undefined && pending.has(requested);

export function updateCalendarWidgetAfterPhotoDeletion(diaries: ComicDiary[], design: HeroCalendarDesign): Promise<void> {
  if (!calendarWidgetAvailable()) return Promise.resolve();
  const saved = localStorageClient.getJson<SavedContext>(contextKey);
  const today = getClockNow();
  const context = snapshot ?? (saved ? {
    month: new Date(saved.month), today: new Date(saved.today), eventDates: saved.eventDates,
  } : {
    month: new Date(today.getFullYear(), today.getMonth(), 1, 12), today, eventDates: [],
  });
  const requested = ++revision;
  return new Promise(resolve => {
    const finish = () => {
      clearTimeout(timeout);
      pending.delete(requested);
      resolve();
    };
    // Keep the update pending in the host if iOS suspends the app during capture.
    const timeout = setTimeout(finish, 5000);
    pending.set(requested, finish);
    publish({ ...context, design: snapshot?.design ?? design, diaries, revision: requested });
  });
}
