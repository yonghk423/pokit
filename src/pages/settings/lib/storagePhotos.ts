import * as fs from 'expo-file-system/legacy';
import { localStorageClient as storage } from '@shared/lib/storage/localStorageClient';

export type StoragePhoto = { id: string; name: string; title: string; bytes: number; modified: number; preview?: string };
const photoFolders = new Set(['hero-photos', 'hero-ai', 'hero-faces', 'work-study-images', 'drive-backups']);
const image = /\.(?:jpe?g|png|heic|heif|webp|gif|avif|bmp|tiff?)$/i;
const video = /\.(?:mov|mp4|m4v)$/i;

export function photoDocumentPath(uri?: string): string {
  if (!uri?.startsWith('file://')) return '';
  if (fs.documentDirectory && uri.startsWith(fs.documentDirectory)) return uri.slice(fs.documentDirectory.length);
  return /\/(?:Documents|files)\/(.+)$/.exec(uri)?.[1] ?? '';
}

export async function readStoragePhotos(): Promise<StoragePhoto[]> {
  const docs = fs.documentDirectory;
  if (!docs) throw new Error('Storage unavailable');
  // A restored calendar cover may point into the same backup folder as restored photos.
  const covers = new Set(storage.listKeys('pokit:calendar-cover:').map(key => photoDocumentPath(storage.getJson<string>(key) ?? undefined)));
  const photos: StoragePhoto[] = [];
  async function read(folder: string) {
    const names = await fs.readDirectoryAsync(docs + folder);
    await Promise.all(names.map(async name => {
      if (name === '.' || name === '..' || name.includes('/')) return;
      const path = folder + '/' + encodeURIComponent(name);
      const info = await fs.getInfoAsync(docs + path);
      if (!info.exists || covers.has(path)) return;
      if (info.isDirectory) { await read(path); return; }
      const isImage = image.test(name);
      if (!isImage && !video.test(name) && !(path.startsWith('drive-backups/') && /^restored-.*\.bin$/.test(name))) return;
      const captionKey = folder === 'hero-ai' ? 'pokit:hero-ai-caption:' : 'pokit:original-photo-caption:';
      const caption = storage.getJson<{ title?: string }>(captionKey + name);
      photos.push({ id: path, name, title: caption?.title || name, bytes: info.size,
        modified: info.modificationTime, preview: isImage ? docs + path : undefined });
    }));
  }
  const folders = await fs.readDirectoryAsync(docs);
  await Promise.all(folders.filter(folder => photoFolders.has(folder)).map(read));
  return photos.sort((a, b) => b.modified - a.modified || a.id.localeCompare(b.id));
}
