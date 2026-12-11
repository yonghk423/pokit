import * as Location from 'expo-location';
import { Linking } from 'react-native';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';

const lastAreaKey = 'pokit:diary-assistant:last-area-v1';
const lastAreaTtlMs = 6 * 60 * 60_000;

function readRecentArea(): string {
  const saved = localStorageClient.getJson<{ area?: string; savedAt?: number }>(lastAreaKey);
  if (
    saved && typeof saved.area === 'string' && saved.area.trim() &&
    typeof saved.savedAt === 'number' && Date.now() - saved.savedAt <= lastAreaTtlMs
  ) {
    return saved.area.trim();
  }
  return '';
}

function saveRecentArea(area: string) {
  if (area) localStorageClient.setJson(lastAreaKey, { area, savedAt: Date.now() });
}

function withTimeout<T>(task: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    task,
    new Promise<T>(resolve => { timer = setTimeout(() => resolve(fallback), ms); }),
  ]).finally(() => clearTimeout(timer));
}

export async function readNearbyArea(
  requestPermission = false,
  requireFreshLocation = false,
  onOpeningSettings?: () => void,
): Promise<string> {
  try {
    let permission = await Location.getForegroundPermissionsAsync();
    if (requestPermission && !permission.granted) {
      if (!permission.canAskAgain) {
        onOpeningSettings?.();
        await Linking.openSettings();
        return '';
      }
      permission = await Location.requestForegroundPermissionsAsync();
    }
    if (!permission.granted) return '';
    const cached = requireFreshLocation ? null : await Location.getLastKnownPositionAsync({ maxAge: 30 * 60_000, requiredAccuracy: 5000 }).catch(() => null);
    const fix = cached ?? await withTimeout(
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }).catch(() => null),
      8000,
      null,
    );
    if (!fix) return requireFreshLocation ? '' : readRecentArea();
    const places = await withTimeout(Location.reverseGeocodeAsync(fix.coords).catch(() => []), 2500, []);
    const [place] = places;
    if (!place) return requireFreshLocation ? '' : readRecentArea();
    const nyZip = /뉴욕|New York/i.test(place.city ?? '') && /^\d{5}$/.test(place.postalCode ?? '') ? place.postalCode : undefined;
    const area = [...new Set([place.region, place.city, place.district, nyZip].filter(Boolean))].join(' ').slice(0, 120);
    if (area) saveRecentArea(area);
    return area || (requireFreshLocation ? '' : readRecentArea());
  } catch {
    return '';
  }
}
