import { useSyncExternalStore } from 'react';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { controlIllustrationArtwork } from '@shared/ui/icon-symbol/controlIllustrationSources';
import { noteColorIllustrationSources } from '@shared/ui/icon-symbol/noteColorIllustrationSources';
import { routineIllustrationSources } from '@shared/ui/icon-symbol/routineIllustrationSources';

const monoSources = { ...controlIllustrationArtwork, ...routineIllustrationSources };
export const noteIllustrations = Object.keys(monoSources);
export const noteSources: Record<string, number> = { ...monoSources, ...noteColorIllustrationSources };

const recentKey = 'pokit:note-recent-illustration';
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function readRecentIllustration() {
  const id = localStorageClient.getItemRaw(recentKey);
  return id && Object.hasOwn(noteSources, id) ? id : 'checklist';
}

export function useRecentIllustration() {
  return useSyncExternalStore(subscribe, readRecentIllustration, readRecentIllustration);
}

export function rememberIllustration(id: string) {
  if (!Object.hasOwn(noteSources, id) || localStorageClient.getItemRaw(recentKey) === id) return;
  localStorageClient.setItemRaw(recentKey, id);
  listeners.forEach(listener => listener());
}
