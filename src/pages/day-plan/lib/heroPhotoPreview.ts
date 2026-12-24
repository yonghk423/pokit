import * as fs from 'expo-file-system/legacy';
import { Image } from 'react-native';

// Rebuildable previews live outside Documents/backups. Serialize decoding so
// opening a photo grid cannot decode dozens of full-resolution originals at once.
const jobs = new Map<string, Promise<string>>();
const resolved = new Map<string, string>();
export const cachedPhotoPreview = (uri: string, maxEdge = 512) => resolved.get(`${maxEdge}:${uri}`);
export function forgetPhotoPreview(uri: string, maxEdge = 512) { resolved.delete(`${maxEdge}:${uri}`); }
function rememberPreview(key: string, source: string) {
  resolved.delete(key);
  resolved.set(key, source);
  if (resolved.size > 256) resolved.delete(resolved.keys().next().value!);
}
let queue: Promise<unknown> = Promise.resolve();
export const photoPreviewFolder = 'hero-previews-v1';
const root = () => `${fs.cacheDirectory}${photoPreviewFolder}/`;
export function photoPreview(uri: string, maxEdge = 512): Promise<string> {
  const jobKey = `${maxEdge}:${uri}`;
  const ready = resolved.get(jobKey);
  if (ready) return Promise.resolve(ready);
  const existing = jobs.get(jobKey);
  if (existing) return existing;
  // Photos mounted together can check their disk entries in parallel. Only
  // writes (including a cache clear) need to hold up the next batch of reads.
  const job: Promise<string> = queue.catch(() => undefined).then(async () => {
    if (!fs.cacheDirectory) return uri;
    // Uploaded photos already have unique names and existing cached previews.
    // Restored files may share a basename across backup folders.
    const parts = uri.split('/');
    const name = parts[parts.length - 2] === 'hero-photos' ? parts[parts.length - 1] :
      encodeURIComponent(parts.slice(parts.includes('drive-backups') ? -3 : -2).join('/'));
    const cacheName = maxEdge === 512 ? name : `${encodeURIComponent(parts.slice(-4).join('/'))}-${maxEdge}`;
    const destination = `${root()}${cacheName}.webp`;
    const info = await fs.getInfoAsync(destination);
    if (jobs.get(jobKey) !== job) return uri; // Cleared while the lookup was pending.
    if (info.exists) return destination;
    const build = queue.catch(() => undefined).then(() => buildPreview(uri, maxEdge, destination));
    queue = build;
    return build;
  }).then(source => { if (source !== uri && jobs.get(jobKey) === job) rememberPreview(jobKey, source); return source; }).catch(() => uri);
  jobs.set(jobKey, job);
  void job.finally(() => { if (jobs.get(jobKey) === job) jobs.delete(jobKey); });
  return job;
}

async function buildPreview(uri: string, maxEdge: number, destination: string) {
  const size = await new Promise<{ width: number; height: number }>((resolve, reject) => Image.getSize(uri, (width, height) => resolve({ width, height }), reject));
  const { manipulateAsync, SaveFormat } = await import('expo-image-manipulator');
  const longest = Math.max(size.width, size.height);
  const result = await manipulateAsync(uri, longest > maxEdge ? [{ resize: size.width >= size.height ? { width: maxEdge } : { height: maxEdge } }] : [], { format: SaveFormat.WEBP, compress: 0.88 });
  try {
    await fs.makeDirectoryAsync(root(), { intermediates: true });
    await fs.moveAsync({ from: result.uri, to: destination });
    // Bound rebuildable disk storage to 32 MB, oldest previews first.
    const files = await Promise.all((await fs.readDirectoryAsync(root())).map(async file => ({ uri: root() + file, info: await fs.getInfoAsync(root() + file) })));
    let total = files.reduce((sum, file) => sum + (file.info.exists ? file.info.size : 0), 0);
    files.sort((a, b) => (a.info.exists ? a.info.modificationTime : 0) - (b.info.exists ? b.info.modificationTime : 0));
    for (const file of files) {
      if (total <= 32 * 1024 * 1024) break;
      if (file.uri === destination || !file.info.exists) continue;
      await fs.deleteAsync(file.uri, { idempotent: true });
      total -= file.info.size;
      for (const [key, source] of resolved) if (source === file.uri) resolved.delete(key);
    }
    return destination;
  } finally { await fs.deleteAsync(result.uri, { idempotent: true }).catch(() => undefined); }
}

export function clearHeroPhotoPreviews(): Promise<void> {
  resolved.clear();
  jobs.clear();
  const clear = queue.catch(() => undefined).then(async () => {
    resolved.clear();
    if (fs.cacheDirectory) await fs.deleteAsync(root(), { idempotent: true });
  });
  queue = clear;
  return clear;
}
