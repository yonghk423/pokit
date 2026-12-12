import { applyTheme, type ThemeSlot } from './diaryTheme';
import { defaultDiaryItemIds } from './defaultDiaryItems';
import { handdrawnDiaryItem } from './handdrawnDiaryCatalog';
import { applyHeroPhotoWall, DEFAULT_PHOTO_WALL } from './heroPhotoWall';

export function resetDiaryItem(category: ThemeSlot) {
  switch (category) {
    case 'clip':
    case 'mark': return applyTheme(handdrawnDiaryItem(defaultDiaryItemIds.mark) ?? null, 'mark');
    case 'trash': return applyTheme(handdrawnDiaryItem(defaultDiaryItemIds.trash) ?? null, 'trash');
    case 'camera': return applyTheme(handdrawnDiaryItem(defaultDiaryItemIds.camera) ?? null, 'camera');
    case 'photoWall': return applyHeroPhotoWall(DEFAULT_PHOTO_WALL);
    default: return applyTheme(null, category);
  }
}
