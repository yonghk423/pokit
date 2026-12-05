import * as fs from 'expo-file-system/legacy';
import { flushLocalStorageClientWrites, localStorageClient as storage } from '@shared/lib/storage/localStorageClient';
import { removeGoalDetailImageReferences } from '@shared/lib/storage/goalDetailSettingsStorage';
import { loadQuickMemoLockPrefs, updateQuickMemoLockPrefs } from '@shared/lib/storage/quickMemoLockPrefsStorage';
import { notifyHeroAiLibraryChanged } from '../../day-plan/lib/heroAiLibrary';
import { COMIC_DIARY_STORAGE_KEY, saveComicDiaryLibrary, type ComicDiaryLibrary } from '../../day-plan/lib/heroDiaryStorage';
import type { ComicDayScene } from '../../day-plan/lib/heroDayStorage';
import { deleteHeroFace } from '../../day-plan/lib/heroSavedFaces';
import { updateCalendarWidgetAfterPhotoDeletion } from '../../day-plan/model/calendarWidgetSnapshot';
import { readHeroCalendarDesign } from '../../day-plan/model/heroCalendarDesign';
import { photoDocumentPath, readStoragePhotos } from './storagePhotos';

export function detachStoragePhotoReferences(paths: Set<string>) {
  const matches = (uri?: string) => paths.has(photoDocumentPath(uri));
  const detachScenes = (scenes: ComicDayScene[]) => scenes.map(scene => {
    const removeImage = matches(scene.artworkUri);
    const removeOriginal = matches(scene.originalArtworkUri);
    if (!removeImage && !removeOriginal) return scene;
    return { ...scene, artworkUri: removeImage ? (removeOriginal ? undefined : scene.originalArtworkUri) : scene.artworkUri,
      originalArtworkUri: removeOriginal ? undefined : scene.originalArtworkUri };
  });
  let updatedDiaries: ComicDiaryLibrary['diaries'] | undefined;
  const library = storage.getJson<ComicDiaryLibrary>(COMIC_DIARY_STORAGE_KEY);
  if (library?.diaries) {
    const diaries = library.diaries.map(diary => {
      const scenes = detachScenes(diary.scenes);
      return scenes.some((scene, i) => scene !== diary.scenes[i]) ? { ...diary, scenes, updatedAt: Date.now() } : diary;
    });
    if (diaries.some((diary, i) => diary !== library.diaries[i])) {
      saveComicDiaryLibrary({ ...library, diaries });
      updatedDiaries = diaries;
    }
  }
  for (const key of storage.listKeys('pokit:comic-day:')) {
    const old = storage.getJson<ComicDayScene[]>(key);
    if (!Array.isArray(old)) continue;
    const scenes = detachScenes(old);
    if (scenes.some((scene, i) => scene !== old[i])) storage.setJson(key, scenes);
  }
  const originals = storage.getJson<{ uri: string }[]>('pokit:drive-original-gallery:v1');
  if (originals?.some(image => matches(image.uri))) storage.setJson('pokit:drive-original-gallery:v1', originals.filter(image => !matches(image.uri)));
  const gallery = storage.getJson<{ images: { uri: string }[] }>('pokit:drive-gallery');
  if (gallery?.images?.some(image => matches(image.uri))) storage.setJson('pokit:drive-gallery', { ...gallery, images: gallery.images.filter(image => !matches(image.uri)) });
  if (matches(loadQuickMemoLockPrefs().photoUri ?? undefined)) updateQuickMemoLockPrefs({ photoUri: null });
  removeGoalDetailImageReferences(matches);
  return updatedDiaries;
}

let deletion: Promise<void> = Promise.resolve();

export function deleteStoragePhotos(ids: ReadonlySet<string>): Promise<void> {
  deletion = deletion.catch(() => undefined).then(async () => {
    const photos = await readStoragePhotos();
    const removed = new Set<string>();
    try {
      for (const photo of photos) {
        if (!ids.has(photo.id)) continue;
        const [root, filename] = photo.id.split('/');
        if (root === 'hero-faces') await deleteHeroFace(filename.replace(/\.jpg$/i, ''));
        await fs.deleteAsync(fs.documentDirectory + photo.id, { idempotent: true });
        removed.add(photo.id);
        if (root === 'hero-ai' || root === 'hero-photos') {
          storage.removeItem((root === 'hero-ai' ? 'pokit:hero-ai-caption:' : 'pokit:original-photo-caption:') + filename);
        }
      }
    } finally {
      if (removed.size) {
        const diaries = detachStoragePhotoReferences(removed);
        await flushLocalStorageClientWrites();
        notifyHeroAiLibraryChanged();
        if (diaries) await updateCalendarWidgetAfterPhotoDeletion(diaries, readHeroCalendarDesign());
      }
    }
  });
  return deletion;
}
