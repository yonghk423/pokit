import { useSyncExternalStore } from 'react';

const counts = new Map<string, number>();
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function recommendationActivityKey(mode: 'plans' | 'daily' | 'food' | 'exhibitions' | 'netflix' | 'music', ...scope: string[]) {
  return JSON.stringify([mode, ...scope]);
}

export function useRecommendationActivity(key: string) {
  return useSyncExternalStore(subscribe, () => counts.has(key), () => false);
}

export function startRecommendationActivity(key: string) {
  counts.set(key, (counts.get(key) ?? 0) + 1);
  listeners.forEach(listener => listener());
  return () => {
    const count = counts.get(key)!;
    if (count === 1) counts.delete(key);
    else counts.set(key, count - 1);
    listeners.forEach(listener => listener());
  };
}

export async function trackRecommendation<T>(key: string, request: () => PromiseLike<T>): Promise<T> {
  const finish = startRecommendationActivity(key);
  try {
    return await request();
  } finally {
    finish();
  }
}
