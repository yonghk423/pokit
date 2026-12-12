import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

const marker = () => new File(Paths.cache, 'daylight-clear-asset-cache.pending');

export function assetCleanupPending() {
  return Platform.OS !== 'web' && marker().exists;
}

export function scheduleAssetCleanup() {
  marker().create({ overwrite: true });
}

// Expo retains downloaded asset URIs in memory. Remove disk copies before the
// new session loads fonts or hands local image URIs to native views.
export function applyScheduledAssetCleanup() {
  if (!assetCleanupPending()) return;
  for (const entry of new Directory(Paths.cache).list()) {
    if (entry instanceof File && /^ExponentAsset-[\w-]+\.[\w]+$/.test(entry.name)) entry.delete();
  }
  marker().delete();
}
