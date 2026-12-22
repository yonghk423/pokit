import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { migrateLegacyStorageKeys } from './migrateLegacyStorageKeys';
import { STORAGE_MIGRATION_FLAG_KEY } from './storageKeys';

type StorageLike = {
  readonly length?: number;
  key?: (index: number) => string | null;
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
};

const memoryStorage = new Map<string, string>();
const isWeb = Platform.OS === 'web';
let nativeCacheReady = false;
let migrationFlagCreatedAtLaunch = false;
let nativeReadFailed = false;
let nativeInitPromise: Promise<void> | null = null;
const pendingNativeWrites = new Set<Promise<void>>();
/** 초기화 이후 늦게 끝나는 쓰기가 디스크를 덮어쓰지 않도록 세대를 올린다. */
let storageResetGeneration = 0;

function isPokitStorageKey(key: string): boolean {
  return key.startsWith('pokit:') || key.startsWith('lockflow:') || key.startsWith('yourday:');
}

function scheduleNativeSetItem(key: string, value: string): void {
  const generationAtWrite = storageResetGeneration;
  const task = AsyncStorage.setItem(key, value)
    .then(async () => {
      if (generationAtWrite !== storageResetGeneration) {
        await AsyncStorage.removeItem(key).catch(() => undefined);
      }
    })
    .catch(() => undefined);
  trackNativeWrite(task);
}

function scheduleNativeRemoveItem(key: string): void {
  const task = AsyncStorage.removeItem(key).catch(() => undefined);
  trackNativeWrite(task);
}

/** 메모리·디스크의 pokit/lockflow 키를 비우고, 이후 완료되는 이전 쓰기를 무효화한다. */
export async function clearPokitLocalStorage(): Promise<void> {
  await flushLocalStorageClientWrites();
  storageResetGeneration += 1;
  const profile = getDevelopmentStorageProfile();
  const scope = profile ? `${DEV_PROFILE_PREFIX}${profile}:data:` : null;
  const keys = new Set(localStorageClient.listKeys().filter(isPokitStorageKey).map(physicalStorageKey));
  if (!storage && !isWeb) {
    for (const key of await AsyncStorage.getAllKeys()) {
      if (scope ? key.startsWith(scope) : isPokitStorageKey(key) && !key.startsWith(DEV_PROFILE_PREFIX)) keys.add(key);
    }
    if (keys.size) await AsyncStorage.multiRemove([...keys]);
  }
  for (const key of keys) {
    storage?.removeItem(key);
    memoryStorage.delete(key);
  }
}

function trackNativeWrite(promise: Promise<void>): void {
  pendingNativeWrites.add(promise);
  promise.finally(() => {
    pendingNativeWrites.delete(promise);
  });
}

function getBrowserStorage(): StorageLike | null {
  const maybeLocalStorage = (globalThis as unknown as { localStorage?: unknown }).localStorage;
  const casted = maybeLocalStorage as Partial<StorageLike> | null | undefined;
  if (
    casted &&
    typeof casted.getItem === 'function' &&
    typeof casted.setItem === 'function' &&
    typeof casted.removeItem === 'function'
  ) {
    return casted as StorageLike;
  }
  return null;
}

const browserStorage = getBrowserStorage();
const storage = browserStorage;

export async function initLocalStorageClient(): Promise<void> {
  if (isWeb || storage) {
    nativeCacheReady = true;
    return;
  }
  if (nativeCacheReady) return;
  if (nativeInitPromise) return nativeInitPromise;

  nativeInitPromise = (async () => {
    try {
      migrationFlagCreatedAtLaunch = await migrateLegacyStorageKeys();
      // A terminated Drive restore must never leave half of a date applied.
      const pendingDriveRestore = await AsyncStorage.getItem('pokit:drive-restore-pending');
      if (pendingDriveRestore) {
        const previous: Record<string, string | null> = JSON.parse(pendingDriveRestore);
        for (const [key, value] of Object.entries(previous)) {
          if (!key.startsWith('pokit:') || key.includes('auth') || key.includes('token')) throw new Error('Invalid restore journal');
          if (value === null) await AsyncStorage.removeItem(key);
          else if (typeof value === 'string') await AsyncStorage.setItem(key, value);
          else throw new Error('Invalid restore journal value');
        }
        await AsyncStorage.removeItem('pokit:drive-restore-pending');
      }
      const keys = await AsyncStorage.getAllKeys();
      if (keys.length > 0) {
        const rows = await AsyncStorage.multiGet(keys);
        for (const [key, value] of rows) {
          if (typeof value === 'string') {
            memoryStorage.set(key, value);
          }
        }
      }
    } catch {
      // An empty cache after a failed read is not evidence of a new installation.
      nativeReadFailed = true;
    } finally {
      nativeCacheReady = true;
      nativeInitPromise = null;
    }
  })();

  return nativeInitPromise;
}

/** Check immediately after hydration, before the app saves its default settings. */
export function hasExistingAppData(): boolean {
  return nativeReadFailed || localStorageClient.listKeys().some(key =>
    isPokitStorageKey(key) && !(migrationFlagCreatedAtLaunch && key === STORAGE_MIGRATION_FLAG_KEY));
}

export async function flushLocalStorageClientWrites(): Promise<void> {
  if (pendingNativeWrites.size === 0) return;
  await Promise.allSettled([...pendingNativeWrites]);
}

const DEV_PROFILE_KEY = 'pokit:dev-mock:profile';
const DEV_PROFILE_PREFIX = 'pokit:dev-mock:';
export type DevelopmentStorageProfile = 'ko' | 'en' | 'ja' | 'zh-TW';
/** Development datasets never read or write the person's normal storage keys. */
export function getDevelopmentStorageProfile(): DevelopmentStorageProfile | null {
  if (!__DEV__) return null;
  try {
    const value = storage ? storage.getItem(DEV_PROFILE_KEY) : memoryStorage.get(DEV_PROFILE_KEY);
    return value === 'ko' || value === 'en' || value === 'ja' || value === 'zh-TW' ? value : null;
  } catch { return null; }
}
/** Resolve the native key for operations that verify or recover persisted data. */
export function physicalStorageKey(key: string): string {
  const profile = getDevelopmentStorageProfile();
  return profile && isPokitStorageKey(key) && !key.startsWith(DEV_PROFILE_PREFIX)
    ? `${DEV_PROFILE_PREFIX}${profile}:data:${key}` : key;
}
export function setDevelopmentStorageProfile(profile: DevelopmentStorageProfile | null): void {
  if (!__DEV__) return;
  if (profile) localStorageClient.setItemRaw(DEV_PROFILE_KEY, profile);
  else localStorageClient.removeItem(DEV_PROFILE_KEY);
}
/** Remember an explicit request to leave development mock mode across reloads. */
export function disableDevelopmentMockProfile(): void {
  if (!__DEV__) return;
  localStorageClient.setItemRaw(DEV_PROFILE_KEY, 'off');
}

export const localStorageClient = {
  /** Synchronous inventory of the already-hydrated cache (and browser storage). */
  listKeys(prefix = ''): string[] {
    const keys = new Set(memoryStorage.keys());
    if (storage) {
      if (storage.key && typeof storage.length === 'number') {
        for (let index = 0; index < storage.length; index++) {
          const key = storage.key(index);
          if (key) keys.add(key);
        }
      } else {
        for (const key of Object.keys(storage)) keys.add(key);
      }
    }
    const profile = getDevelopmentStorageProfile();
    const scope = profile ? `${DEV_PROFILE_PREFIX}${profile}:data:` : null;
    return [...keys].flatMap(key => {
      if (scope && key.startsWith(scope)) return [key.slice(scope.length)];
      if (key.startsWith(DEV_PROFILE_PREFIX)) return [];
      return scope && isPokitStorageKey(key) ? [] : [key];
    }).filter(key => key.startsWith(prefix));
  },
  getItemRaw(key: string): string | null {
    key = physicalStorageKey(key);
    try {
      if (!storage) {
        return memoryStorage.get(key) ?? null;
      }
      return storage.getItem(key);
    } catch {
      return null;
    }
  },

  // A bridge acknowledgement must reflect the native write, not just the memory cache.
  async setItemConfirmed(key: string, value: string): Promise<void> {
    const physical = physicalStorageKey(key);
    if (storage) {
      storage.setItem(physical, value);
      return;
    }
    if (isWeb || !nativeCacheReady || nativeReadFailed) throw new Error('storage_unavailable');
    const previous = memoryStorage.get(physical);
    const generation = storageResetGeneration;
    const task = AsyncStorage.setItem(physical, value);
    trackNativeWrite(task.catch(() => undefined));
    await task;
    if (generation !== storageResetGeneration || previous !== memoryStorage.get(physical)) {
      throw new Error('storage_changed');
    }
    memoryStorage.set(physical, value);
  },

  setItemRaw(key: string, value: string): void {
    key = physicalStorageKey(key);
    try {
      if (!storage) {
        memoryStorage.set(key, value);
        if (!isWeb) {
          scheduleNativeSetItem(key, value);
        }
        return;
      }
      storage.setItem(key, value);
    } catch {
      // ignore
    }
  },

  removeItem(key: string): void {
    key = physicalStorageKey(key);
    try {
      if (!storage) {
        memoryStorage.delete(key);
        if (!isWeb) {
          scheduleNativeRemoveItem(key);
        }
        return;
      }
      storage.removeItem(key);
    } catch {
      // ignore
    }
  },

  getJson<T>(key: string): T | null {
    const raw = localStorageClient.getItemRaw(key);
    if (!raw) return null;

    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  },

  setJson<T>(key: string, value: T): void {
    try {
      localStorageClient.setItemRaw(key, JSON.stringify(value));
    } catch {
      // ignore
    }
  },
};

