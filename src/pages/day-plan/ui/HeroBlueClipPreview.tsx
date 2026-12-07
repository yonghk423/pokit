import { BASIC_STORE_THUMBNAILS } from '../lib/basicStoreThumbnails';
import { diaryItemSize, flatDiaryClipSize } from '../model/diaryItemSize';
import { DIARY_CLIP_IMAGES, type DiaryClip } from '../model/heroDiaryClip';
import { StoreItemThumbnail } from './DiaryItemImage';

export function HeroBlueClipPreview({ clip = 'blue' }: { clip?: DiaryClip }) {
  const size = clip === 'rose-pink-bookmark' ? diaryItemSize.mark
    : clip === 'cherry-binder' ? diaryItemSize.clip : flatDiaryClipSize;
  const source = BASIC_STORE_THUMBNAILS['clip-' + clip] ?? DIARY_CLIP_IMAGES[clip];
  return <StoreItemThumbnail source={source} size={size} />;
}
