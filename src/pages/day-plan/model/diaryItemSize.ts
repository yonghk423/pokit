import type { ThemeSlot } from './diaryTheme';

export const diaryItemSize = {
  camera: { width: 64, height: 45.2 },
  trash: { width: 35, height: 35 },
  clip: { width: 60, height: 36 },
  mark: { width: 26, height: 48 },
  corner: { width: 30, height: 30 },
  pin: { width: 23, height: 23 },
  charm: { width: 22, height: 33 },
  pocket: { width: 44, height: 37 },
  date: { width: 156, height: 44 },
  tab: { width: 88, height: 44 },
  memo: { width: 96, height: 58 },
  // Frames and photo walls grow with the canvas. Their previews fit the tile.
  frame: undefined,
  photoWall: undefined,
  background: { width: 48, height: 64 },
} satisfies Record<ThemeSlot, { width: number; height: number } | undefined>;

export const flatDiaryClipSize = { ...diaryItemSize.clip, height: 20 };
