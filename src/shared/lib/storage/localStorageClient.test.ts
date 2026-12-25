import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  clearPokitLocalStorage,
  flushLocalStorageClientWrites,
  localStorageClient,
} from './localStorageClient';
import { STORAGE_MIGRATION_FLAG_KEY, StorageKeys } from './storageKeys';

describe('localStorageClient (native memory cache)', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    localStorageClient.removeItem('pokit:test-key');
    localStorageClient.removeItem('pokit:bad-json');
  });

  it('reads and writes raw values in memory', () => {
    localStorageClient.setItemRaw('pokit:test-key', 'hello');
    expect(localStorageClient.getItemRaw('pokit:test-key')).toBe('hello');
    localStorageClient.removeItem('pokit:test-key');
    expect(localStorageClient.getItemRaw('pokit:test-key')).toBeNull();
  });

  it('round-trips json and returns null for invalid json', () => {
    localStorageClient.setJson('pokit:test-key', { count: 2 });
    expect(localStorageClient.getJson<{ count: number }>('pokit:test-key')).toEqual({ count: 2 });
    localStorageClient.setItemRaw('pokit:bad-json', '{not-json');
    expect(localStorageClient.getJson('pokit:bad-json')).toBeNull();
    expect(localStorageClient.getJson('pokit:missing')).toBeNull();
  });

  it('flushes pending native writes to AsyncStorage', async () => {
    localStorageClient.setItemRaw('pokit:test-key', 'sync-me');
    await flushLocalStorageClientWrites();
    await expect(AsyncStorage.getItem('pokit:test-key')).resolves.toBe('sync-me');
  });

  it('clearPokitLocalStorage invalidates stale async writes after reset', async () => {
    let resolveWrite!: () => void;
    const writeGate = new Promise<void>((resolve) => {
      resolveWrite = resolve;
    });
    const setItemSpy = jest
      .spyOn(AsyncStorage, 'setItem')
      .mockImplementation(async () => {
        await writeGate;
      });

    localStorageClient.setJson(StorageKeys.goalDetailSettings, {
      byCategory: {
        healthIntake: { displayName: 'Aaaa', summary: '', water: {}, medicine: {} },
      },
    });

    const clearPromise = clearPokitLocalStorage();
    resolveWrite();
    await clearPromise;
    await flushLocalStorageClientWrites();

    expect(localStorageClient.getJson(StorageKeys.goalDetailSettings)).toBeNull();
    await expect(AsyncStorage.getItem(StorageKeys.goalDetailSettings)).resolves.toBeNull();

    setItemSpy.mockRestore();
  });
});

describe('initLocalStorageClient', () => {
  it.each(['empty', 'previous launch', 'legacy', 'failed read'])('detects installation history after hydration (%s)', async scenario => {
    jest.resetModules();
    const disk = jest.requireMock('@react-native-async-storage/async-storage').default as typeof AsyncStorage;
    const client = jest.requireActual<typeof import('./localStorageClient')>('./localStorageClient');
    await disk.clear();
    if (scenario === 'previous launch') await disk.setItem(STORAGE_MIGRATION_FLAG_KEY, '1');
    if (scenario === 'legacy') await disk.setItem('lockflow:settings', '{}');
    if (scenario === 'failed read') jest.mocked(disk.getAllKeys).mockRejectedValueOnce(new Error('offline'));
    await client.initLocalStorageClient();
    expect(await disk.getItem(STORAGE_MIGRATION_FLAG_KEY)).toBe('1');
    expect(client.hasExistingAppData()).toBe(scenario !== 'empty');
  });

  it('hydrates memory cache from AsyncStorage on native', async () => {
    jest.resetModules();
    let mod: typeof import('./localStorageClient');
    let isolatedStorage!: typeof AsyncStorage;
    jest.isolateModules(() => {
      isolatedStorage = jest.requireMock('@react-native-async-storage/async-storage').default;
      mod = jest.requireActual('./localStorageClient');
    });
    // Seed the same isolated AsyncStorage instance that the client reads.
    await isolatedStorage.clear();
    await isolatedStorage.setItem('pokit:boot', 'loaded');
    await mod!.initLocalStorageClient();
    expect(mod!.localStorageClient.getItemRaw('pokit:boot')).toBe('loaded');
    expect(mod!.localStorageClient.listKeys('pokit:boot')).toEqual(['pokit:boot']);
    await mod!.initLocalStorageClient();
  });

  it('marks ready immediately on web without reading AsyncStorage', async () => {
    jest.resetModules();
    let mod: typeof import('./localStorageClient');
    jest.isolateModules(() => {
      jest.doMock('react-native', () => ({
        Platform: { OS: 'web' },
      }));
      mod = jest.requireActual('./localStorageClient');
    });
    await mod!.initLocalStorageClient();
    mod!.localStorageClient.setItemRaw('pokit:web-only', 'x');
    expect(mod!.localStorageClient.getItemRaw('pokit:web-only')).toBe('x');
  });
});
