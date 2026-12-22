import { applyHeroCameraStyle } from './heroCameraStyle';
import { applyHeroTrashBinStyle } from './heroTrashBinStyle';
import { applyTheme, type ThemeSlot } from './diaryTheme';
import { defaultDiaryItemIds } from './defaultDiaryItems';
import { handdrawnDiaryItem } from './handdrawnDiaryCatalog';
import { applyHeroPhotoWall, DEFAULT_PHOTO_WALL } from './heroPhotoWall';

export function resetDiaryItem(category: ThemeSlot) {
  switch (category) {
    case 'clip':
    case 'mark': return applyTheme(handdrawnDiaryItem(defaultDiaryItemIds.mark) ?? null, 'mark');
    case 'trash': return applyHeroTrashBinStyle(defaultDiaryItemIds.trash);
    case 'camera': return applyHeroCameraStyle(defaultDiaryItemIds.camera);
    case 'photoWall': return applyHeroPhotoWall(DEFAULT_PHOTO_WALL);
    default: return applyTheme(null, category);
  }
}
