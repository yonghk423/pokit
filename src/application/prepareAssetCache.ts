import { applyScheduledAssetCleanup } from '../pages/settings/lib/assetCacheCleanup';

try {
  applyScheduledAssetCleanup();
} catch (error) {
  console.warn('[storage] Asset cache cleanup will retry on launch', error);
}
