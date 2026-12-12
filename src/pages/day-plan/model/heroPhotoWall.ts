import { applyTheme, useRetiredPhotoWallLayout } from './diaryTheme';
import { useSyncExternalStore } from 'react';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';

export type HeroPhotoWall = 'none' | 'black' | 'aligned';
export const DEFAULT_PHOTO_WALL = 'none' satisfies HeroPhotoWall;
const KEY = 'pokit:photo-wall:v1';
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const read = (): HeroPhotoWall => {
  const value = localStorageClient.getJson(KEY);
  return value === 'black' || value === 'aligned' ? value : DEFAULT_PHOTO_WALL;
};
export function useHeroPhotoWall(): HeroPhotoWall {
  const style = useSyncExternalStore(subscribe, read, read);
  const retiredLayout = useRetiredPhotoWallLayout();
  return retiredLayout ?? style;
}
export function applyHeroPhotoWall(style: HeroPhotoWall) {
  localStorageClient.setJson(KEY, style);
  applyTheme(null, 'photoWall');
  listeners.forEach(listener => listener());
}
