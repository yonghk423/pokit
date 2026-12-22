import { useMemo, useSyncExternalStore } from 'react';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';

export type NoteColor = 'pen' | 'paper';
export type CanvasColors = Partial<Record<NoteColor, string>>;

const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function parseColors(raw: string | null): CanvasColors {
  if (!raw) return {};
  try {
    const { pen, paper } = JSON.parse(raw) ?? {};
    return {
      pen: typeof pen === 'string' ? pen : undefined,
      paper: typeof paper === 'string' ? paper : undefined,
    };
  } catch {
    return {};
  }
}

// The editor, month feed and archive can display the same day at once.
export function useCanvasColors(key: string) {
  const snapshot = () => localStorageClient.getItemRaw(key + ':colors');
  const raw = useSyncExternalStore(subscribe, snapshot, snapshot);
  return useMemo(() => parseColors(raw), [raw]);
}

export function setCanvasColor(key: string, field: NoteColor, color?: string) {
  const colorKey = key + ':colors';
  const current = parseColors(localStorageClient.getItemRaw(colorKey));
  localStorageClient.setJson(colorKey, { ...current, [field]: color });
  listeners.forEach(listener => listener());
}
