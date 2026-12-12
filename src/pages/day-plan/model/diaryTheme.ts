import { proPhotoWallDimensions } from './proPhotoWallArtwork';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { selectCanTestProStoreItems, useSubscriptionStore } from '@features/subscriptions';
import { diaryImages, installDiaryItem } from '../lib/calendarStoreDownload';
import { proDiaryCatalog } from './proDiaryCatalog';
import { classicDiaryCatalog } from './classicDiaryCatalog';
import { bundledDiaryImage, defaultDiaryItemIds, legacyDiaryStyleKeys } from './defaultDiaryItems';

import { handdrawnDiaryItem, type HanddrawnDiaryItem } from './handdrawnDiaryCatalog';

type ClassicDiaryItem = typeof proDiaryCatalog[number] | typeof classicDiaryCatalog[number];
export type ClassicDiaryCategory = ClassicDiaryItem['category'];
export type DiaryItem = ClassicDiaryItem | HanddrawnDiaryItem;
export type ThemeSlot = DiaryItem['category'];
export const categoryNames: Record<ThemeSlot, [string, string]> = {
  frame: ['사진틀','Frames'], camera: ['카메라','Cameras'], trash: ['휴지통','Bins'], tab: ['탭 장식','Tab decor'],
  date: ['날짜 장식','Date decor'], mark: ['책갈피','Bookmarks'], memo: ['메모지','Memo paper'],
  corner: ['사진 코너','Photo corners'], pin: ['핀과 씰','Pins and seals'],
  charm: ['사진 참','Photo charms'], pocket: ['포켓','Pockets'],
  clip: ['집게','Clips'], photoWall: ['포토월','Photo walls'], background: ['배경','Backgrounds'],
};
const frameReplacements: Record<string, string> = {"decor-cat-frame": "print-border-cat", "decor-shell-frame": "print-border-shell", "decor-chick-frame": "print-border-chick", "decor-ribbon-frame": "print-border-ribbon", "decor-berry-frame": "print-border-berry", "decor-stamp-frame": "print-border-stamp"};
const dateReplacements: Record<string, string> = {"mini-bunny-date": "date-label-bunny", "mini-toast-date": "date-label-toast", "mini-clover-date": "date-label-clover"};
const tabReplacements: Record<string, string> = {"decor-cat-tab": "tab-label-cat", "decor-shell-tab": "tab-label-shell", "decor-chick-tab": "tab-label-chick", "decor-ribbon-tab": "tab-label-ribbon", "decor-berry-tab": "tab-label-berry", "decor-stamp-tab": "tab-label-stamp", "mini-bunny-tab": "tab-label-bunny", "mini-clover-tab": "tab-label-clover"};
const key = 'pokit:diary-theme-items';
const listeners = new Set<() => void>();
function subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
type Selection = Partial<Record<ThemeSlot, string>>;
function read(): Selection { return localStorageClient.getJson<Selection>(key) ?? {}; }
export function applyTheme(item: DiaryItem | null, slot: ThemeSlot) {
  const free = item && classicDiaryCatalog.some(entry => entry.id === item.id && entry.category === slot);
  const handdrawn = item && handdrawnDiaryItem(item.id);
  const hasPro = () => selectCanTestProStoreItems(useSubscriptionStore.getState());
  if (item && item.category !== slot) return;
  if (handdrawn) {
    if ((handdrawn.pro && !hasPro()) || (bundledDiaryImage(handdrawn.id) === undefined && !diaryImages(handdrawn.id)?.image)) return;
  } else if (item && !free && (!hasPro() || !diaryImages(item.id)?.image)) return;
  const selection = read();
  if (item && slot === 'mark') delete selection.clip;
  if (item && slot === 'clip') delete selection.mark;
  if (item) selection[slot] = item.id;
  else delete selection[slot];
  localStorageClient.setJson(key, selection);
  listeners.forEach(listener => listener());
}
function selectedThemeId(slot: ThemeSlot) {
  const selection = read();
  const saved = selection[slot];
  if (!saved) {
    if (slot === 'mark' && !selection.clip && !localStorageClient.getJson(legacyDiaryStyleKeys.clip)) return defaultDiaryItemIds.mark;
    if ((slot === 'camera' || slot === 'trash') && !localStorageClient.getJson(legacyDiaryStyleKeys[slot])) return defaultDiaryItemIds[slot];
  }
  return saved ? (slot === 'tab' ? tabReplacements[saved] : slot === 'date' ? dateReplacements[saved] : slot === 'frame' ? frameReplacements[saved] : undefined) ?? saved : saved;
}

export function useRetiredPhotoWallLayout() {
  const snapshot = () => {
    const saved = read().photoWall;
    if (saved === 'handdrawn-photowall-none') return 'none';
    if (saved === 'handdrawn-photowall-aligned') return 'aligned';
    return undefined;
  };
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

export function unapplyDiaryStoreItem(id: string) {
  for (const slot of Object.keys(read()) as ThemeSlot[]) {
    const selected = selectedThemeId(slot);
    if (selected === id || (selected && 'decor-' + selected + '-' + slot === id)) applyTheme(null, slot);
  }
}

export function useDiaryTheme(slot: ThemeSlot) {
  const pro = useSubscriptionStore(selectCanTestProStoreItems);
  const snapshot = () => selectedThemeId(slot);
  const saved = useSyncExternalStore(subscribe, snapshot, snapshot);
  const classic = classicDiaryCatalog.find(item => item.id === saved && item.category === slot);
  const handdrawn = saved ? handdrawnDiaryItem(saved) : undefined;
  const id = handdrawn?.id ?? (saved && (proDiaryCatalog.some(i => i.id === saved && i.category === slot) ? saved : 'decor-' + saved + '-' + slot));
  const [, refresh] = useState(0);
  const available = handdrawn ? handdrawn.category === slot && (!handdrawn.pro || pro) : pro && !!id && proDiaryCatalog.some(item => item.id === id && item.category === slot);
  const bundled = available && id ? bundledDiaryImage(id) : undefined;
  useEffect(() => {
    if (!available || !id || bundled !== undefined) return;
    let live = true;
    void installDiaryItem(id).then(() => { if (live) refresh(value => value + 1); }).catch(() => {});
    return () => { live = false; };
  }, [available, bundled, id]);
  if (id && bundled !== undefined) return { id, source: bundled };
  const uri = available && id ? diaryImages(id)?.image : undefined;
  return classic ? { id: classic.id, source: classic.preview } : uri ? { id, source: { uri, ...(handdrawn ? { width: handdrawn.width, height: handdrawn.height } : id ? proPhotoWallDimensions[id] : undefined) } } : undefined;
}
