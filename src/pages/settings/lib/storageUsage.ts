import * as fs from 'expo-file-system/legacy';
import { Image } from 'expo-image';
import { Platform } from 'react-native';
import { readStorageItems, type StorageCategory } from './storageItems';
import { clearHeroPhotoPreviews, photoPreviewFolder } from '../../day-plan/lib/heroPhotoPreview';

export type StorageUsage = Record<StorageCategory | 'imageCache' | 'temporaryCache' | 'assetCache', number | null>;

async function folderBytes(root: string | null, names: string[]): Promise<number> {
  if (!root) throw new Error('Storage unavailable');
  const sizes = await Promise.all(names.map(async name => {
    const info = await fs.getInfoAsync(root + name);
    return info.exists ? info.size : 0;
  }));
  return sizes.reduce((sum, bytes) => sum + bytes, 0);
}

// The editor and share sheet may still be reading recent files.
async function expiredTemporaryFiles() {
  const root = fs.cacheDirectory;
  if (!root) throw new Error('Storage unavailable');
  const cutoff = Date.now() / 1000 - 86400;
  const files: { uri: string; size: number }[] = [];
  for (const name of ['ImageManipulator', 'instagram-share']) {
    const folder = root + name;
    if (!(await fs.getInfoAsync(folder)).exists) continue;
    for (const file of await fs.readDirectoryAsync(folder)) {
      const uri = folder + '/' + encodeURIComponent(file);
      const info = await fs.getInfoAsync(uri);
      if (info.exists && !info.isDirectory && info.modificationTime > 0 && info.modificationTime < cutoff) {
        files.push({ uri, size: info.size });
      }
    }
  }
  return files;
}

async function assetBytes() {
  const root = fs.cacheDirectory;
  if (!root) throw new Error('Storage unavailable');
  return folderBytes(root, (await fs.readDirectoryAsync(root)).filter(name => name.startsWith('ExponentAsset-')));
}

async function categoryBytes(category: StorageCategory) {
  const items = await readStorageItems(category);
  return items.reduce((sum, item) => sum + item.bytes, 0);
}

let pendingClear: Promise<void> = Promise.resolve();

export async function measureStorageUsage(): Promise<StorageUsage> {
  await pendingClear.catch(() => undefined);
  const [photos, calendars, illustrationCalendars, diary, imageCache, temporary, assets] = await Promise.allSettled([
    categoryBytes('photos'),
    categoryBytes('calendars'),
    categoryBytes('illustrationCalendars'),
    categoryBytes('diary'),
    folderBytes(fs.cacheDirectory, [
      Platform.OS === 'ios' ? 'com.hackemist.SDImageCache/default' : 'image_manager_disk_cache',
      photoPreviewFolder,
    ]),
    expiredTemporaryFiles().then(files => files.reduce((sum, file) => sum + file.size, 0)),
    assetBytes(),
  ]);
  const bytes = (result: PromiseSettledResult<number>) => result.status === 'fulfilled' ? result.value : null;
  return {
    photos: bytes(photos),
    calendars: bytes(calendars),
    illustrationCalendars: bytes(illustrationCalendars),
    diary: bytes(diary),
    imageCache: bytes(imageCache),
    temporaryCache: bytes(temporary),
    assetCache: bytes(assets),
  };
}

export function clearStorageImageCache(): Promise<void> {
  pendingClear = pendingClear.catch(() => undefined).then(async () => {
    await clearHeroPhotoPreviews();
    if (!await Image.clearDiskCache()) throw new Error('Image cache unavailable');
  });
  return pendingClear;
}

export function clearTemporaryCache(): Promise<void> {
  pendingClear = pendingClear.catch(() => undefined).then(async () => {
    for (const file of await expiredTemporaryFiles()) await fs.deleteAsync(file.uri, { idempotent: true });
  });
  return pendingClear;
}

export function formatStorageBytes(bytes: number, locale: string): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000;
    unit++;
  }
  return `${value.toLocaleString(locale, { maximumFractionDigits: 1 })} ${units[unit]}`;
}
