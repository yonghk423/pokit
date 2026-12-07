import * as fs from 'expo-file-system/legacy';
import { flushLocalStorageClientWrites, localStorageClient } from '@shared/lib/storage/localStorageClient';
import { removeCityCalendarPack } from '../../day-plan/lib/cityCalendarPack';
import { uninstallDiaryStoreItem } from '../../day-plan/lib/calendarStoreDownload';
import { waitForPremiumPackDownload } from '../../day-plan/lib/heroPremiumPack';
import { applyHeroCalendarDesign, DEFAULT_HERO_CALENDAR_DESIGN, readHeroCalendarDesign, removeHeroCalendarCoverReferences } from '../../day-plan/model/heroCalendarDesign';
import { unapplyDiaryStoreItem } from '../../day-plan/model/diaryTheme';
import { resetDownloadedClip } from '../../day-plan/model/heroDiaryClip';
import { resetDownloadedCamera } from '../../day-plan/model/heroCameraStyle';
import { resetDownloadedTrash } from '../../day-plan/model/heroTrashBinStyle';
import { deleteStoragePhotos, detachStoragePhotoReferences } from './deleteStoragePhotos';
import { photoDocumentPath } from './storagePhotos';
import { readStorageItems, type StorageCategory, type StorageItem } from './storageItems';

async function removeStoredItem(item: StorageItem) {
  const docs = fs.documentDirectory;
  if (!docs) throw new Error('Storage unavailable');
  switch (item.type) {
    case 'cover': {
      // A restored cover can also be the only surviving photo used by another record.
      const exclusiveRestore = item.name.startsWith('drive-backups/') && !localStorageClient.listKeys().some(key =>
        !key.startsWith('pokit:calendar-cover:') && localStorageClient.getItemRaw(key)?.includes(item.name));
      if (item.name.startsWith('calendar-covers/') || exclusiveRestore) {
        await fs.deleteAsync(docs + item.name, { idempotent: true });
      }
      removeHeroCalendarCoverReferences(uri => photoDocumentPath(uri) === item.name);
      return;
    }
    case 'illustrations':
      if (item.pack) await removeCityCalendarPack(item.pack);
      else for (const path of item.paths) await fs.deleteAsync(docs + path, { idempotent: true });
      return;
    case 'store':
      if (readHeroCalendarDesign() === item.name) applyHeroCalendarDesign(DEFAULT_HERO_CALENDAR_DESIGN);
      unapplyDiaryStoreItem(item.name);
      resetDownloadedClip(item.name);
      resetDownloadedCamera(item.name);
      resetDownloadedTrash(item.name);
      await uninstallDiaryStoreItem(item.name, item.paths);
      return;
    case 'character':
      await waitForPremiumPackDownload();
      for (const path of item.paths) {
        const names = await fs.readDirectoryAsync(docs + path);
        await fs.deleteAsync(docs + path, { idempotent: true });
        detachStoragePhotoReferences(new Set(names.map(name => path + '/' + name)));
      }
      return;
  }
}

let pending: Promise<void> = Promise.resolve();

export function deleteStorageSelection(category: StorageCategory, ids: ReadonlySet<string>) {
  pending = pending.catch(() => undefined).then(async () => {
    if (category === 'photos') return deleteStoragePhotos(ids);
    const inventory = await readStorageItems(category);
    try {
      for (const item of inventory) if (ids.has(item.id)) await removeStoredItem(item);
    } finally { await flushLocalStorageClientWrites(); }
  });
  return pending;
}
