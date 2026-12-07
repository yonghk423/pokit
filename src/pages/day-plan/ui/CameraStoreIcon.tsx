import { BASIC_STORE_THUMBNAILS } from '../lib/basicStoreThumbnails';
import { diaryItemSize } from '../model/diaryItemSize';
import { HERO_CAMERA_IMAGES, type HeroCameraStyle } from '../model/heroCameraStyle';
import { StoreItemThumbnail } from './DiaryItemImage';

export function CameraStoreIcon({ camera }: { camera: HeroCameraStyle }) {
  const scale = camera === 'mini-evo' ? 0.88 : 1;
  const size = { width: diaryItemSize.camera.width * scale, height: diaryItemSize.camera.height * scale };
  return <StoreItemThumbnail source={BASIC_STORE_THUMBNAILS['camera-' + camera] ?? HERO_CAMERA_IMAGES[camera]} size={size} />;
}
