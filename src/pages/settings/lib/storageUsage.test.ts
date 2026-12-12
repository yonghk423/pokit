import * as fs from 'expo-file-system/legacy';
import { Image } from 'expo-image';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { clearHeroPhotoPreviews } from '../../day-plan/lib/heroPhotoPreview';
import { readHeroCalendarDesign } from '../../day-plan/model/heroCalendarDesign';
import { deleteStorageSelection } from './removeStorageItems';
import { readStorageItems } from './storageItems';
import { clearTemporaryCache, clearStorageImageCache, formatStorageBytes, measureStorageUsage } from './storageUsage';

jest.mock('@features/subscriptions', () => ({}));
jest.mock('@features/subscriptions/lib/downloadClient', () => ({ invokeDownload: jest.fn() }));
jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'doc/', cacheDirectory: 'cache/',
  readDirectoryAsync: jest.fn(), getInfoAsync: jest.fn(), deleteAsync: jest.fn(),
}));
jest.mock('expo-image', () => ({ Image: { clearDiskCache: jest.fn() } }));
jest.mock('../../day-plan/lib/heroPhotoPreview', () => ({ photoPreviewFolder: 'hero-previews-v1', clearHeroPhotoPreviews: jest.fn() }));
jest.mock('@shared/lib/storage/localStorageClient', () => ({
  flushLocalStorageClientWrites: jest.fn(async () => undefined),
  localStorageClient: { listKeys: jest.fn(() => []), getItemRaw: jest.fn(), getJson: jest.fn(), setJson: jest.fn(), removeItem: jest.fn() },
}));

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(localStorageClient.listKeys).mockReturnValue([]);
  const folders: Record<string, string[]> = {
    'doc/': ['hero-photos', 'drive-backups', 'calendar-themes', 'calendar-covers', 'diary-store-v2', 'diary-store-v6-release', 'unrelated'],
    'doc/hero-photos': ['photo-a.jpg'], 'doc/drive-backups': ['restored'], 'doc/drive-backups/restored': ['copy.jpg', 'rollback.json'],
    'doc/calendar-themes': ['old'], 'doc/calendar-themes/old': ['winter'], 'doc/calendar-themes/old/winter': ['background.webp'],
    'doc/calendar-covers': ['2026-12-001.jpg'], 'doc/diary-store-v2': ['old', 'mallard-green'], 'doc/diary-store-v6-release': ['old'],
    'doc/diary-store-v2/old': ['image.webp'], 'doc/diary-store-v6-release/old': ['image.webp'],
    'doc/diary-store-v2/mallard-green': ['image.webp'],
  };
  jest.mocked(fs.readDirectoryAsync).mockImplementation(async uri => folders[uri] ?? []);
  const files: Record<string, number> = {
    'doc/hero-photos/photo-a.jpg': 100, 'doc/drive-backups/restored': 1200,
    'doc/drive-backups/restored/copy.jpg': 12, 'doc/drive-backups/restored/rollback.json': 1188,
    'doc/calendar-themes': 200, 'doc/calendar-covers': 7, 'doc/diary-store-v2': 30, 'doc/diary-store-v6-release': 18,
    'doc/calendar-themes/old/winter': 200, 'doc/calendar-covers/2026-12-001.jpg': 7,
    'doc/diary-store-v2/old': 30, 'doc/diary-store-v6-release/old': 18,
    'doc/diary-store-v2/mallard-green': 22,
    'cache/com.hackemist.SDImageCache/default': 40, 'cache/hero-previews-v1': 6,
  };
  jest.mocked(fs.getInfoAsync).mockImplementation(async uri => uri in files
    ? { uri, exists: true, isDirectory: uri in folders, size: files[uri], modificationTime: 1 }
    : { uri, exists: false, isDirectory: false });
});

it('assigns files and embedded downloads to their store tabs without counting any item twice', async () => {
  const encoded = 'data:image/webp;base64,MTIzNA==';
  const weather = { paper: '#fffdfa' };
  const records = {
    'pokit:calendar-store:v1:old': { image: encoded },
    'pokit:calendar-store:v1:jet-black': { image: encoded },
    'pokit:calendar-store:v1:weather': weather,
  };
  jest.mocked(localStorageClient.listKeys).mockImplementation(prefix => Object.keys(records).filter(key => key.startsWith(prefix ?? '')));
  jest.mocked(localStorageClient.getItemRaw).mockImplementation(key => JSON.stringify(records[key as keyof typeof records]));
  jest.mocked(localStorageClient.getJson).mockReturnValue(weather);
  expect(await measureStorageUsage()).toEqual({
    photos: 112, calendars: 7 + 22 + encoded.length + JSON.stringify(weather).length,
    illustrationCalendars: 200, diary: 48 + encoded.length, imageCache: 46, temporaryCache: 0, assetCache: 0,
  });
  expect((await readStorageItems('calendars')).map(item => item.id)).toEqual(
    expect.arrayContaining(['cover:calendar-covers/2026-12-001.jpg', 'store:jet-black', 'store:mallard-green', 'store:weather']),
  );
  expect((await readStorageItems('illustrationCalendars')).map(item => item.id)).toEqual(['pack:legacy']);
  expect((await readStorageItems('diary')).map(item => item.id)).toEqual(['store:old']);
});

it('keeps document measurements when the image cache cannot be measured', async () => {
  const getInfo = jest.mocked(fs.getInfoAsync).getMockImplementation()!;
  jest.mocked(fs.getInfoAsync).mockImplementation(async (...args) => {
    if (args[0].startsWith('cache/')) throw new Error('unavailable');
    return getInfo(...args);
  });
  expect(await measureStorageUsage()).toMatchObject({ photos: 112, imageCache: null });
});

it('clears the image cache without deleting document folders', async () => {
  jest.mocked(Image.clearDiskCache).mockResolvedValueOnce(true);
  await clearStorageImageCache();
  expect(clearHeroPhotoPreviews).toHaveBeenCalledTimes(1);
  expect(Image.clearDiskCache).toHaveBeenCalledTimes(1);
  expect(fs.deleteAsync).not.toHaveBeenCalled();
});

it('remeasures actual usage after partial failure and allows a retry', async () => {
  jest.mocked(Image.clearDiskCache).mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  await expect(clearStorageImageCache()).rejects.toThrow();
  expect((await measureStorageUsage()).imageCache).toEqual(46);
  await expect(clearStorageImageCache()).resolves.toBeUndefined();
});

it('formats decimal disk sizes including empty and sub-megabyte caches', () => {
  expect([0, 230, 1250, 2_200_000, 1_200_000_000].map(value => formatStorageBytes(value, 'ko')))
    .toEqual(['0 B', '230 B', '1.3 KB', '2.2 MB', '1.2 GB']);
});

it('lists downloaded calendar and decoration files only, leaving bundled defaults out of storage management', async () => {
  jest.mocked(localStorageClient.listKeys).mockReturnValue([]);
  jest.mocked(fs.readDirectoryAsync).mockResolvedValueOnce(['bundle-assets', 'unrelated']);
  expect(await readStorageItems('calendars')).toEqual([]);
  jest.mocked(fs.readDirectoryAsync).mockResolvedValueOnce(['bundle-assets', 'unrelated']);
  expect(await readStorageItems('illustrationCalendars')).toEqual([]);
  jest.mocked(fs.readDirectoryAsync).mockResolvedValueOnce(['bundle-assets', 'unrelated']);
  expect(await readStorageItems('diary')).toEqual([]);
  expect(fs.getInfoAsync).not.toHaveBeenCalled();
});

it.each([
  ['mallard-green', 'basic-cream'],
  ['bold', 'bold'],
])('removes a downloaded calendar while the selected %s resolves to %s', async (selected, expected) => {
  const designKey = 'pokit:calendar-design';
  const values = new Map<string, unknown>([[designKey, selected]]);
  jest.mocked(localStorageClient.getJson).mockImplementation(key => values.get(key) ?? null);
  jest.mocked(localStorageClient.setJson).mockImplementation((key, value) => { values.set(key, value); });

  await deleteStorageSelection('calendars', new Set(['store:mallard-green']));

  expect(fs.deleteAsync).toHaveBeenCalledWith('doc/diary-store-v2/mallard-green', { idempotent: true });
  expect(readHeroCalendarDesign()).toBe(expected);
});

it('combines current and older files of each series and deletes only the chosen season', async () => {
  const spring = 'season-spring-01-light-footsteps';
  const winter = 'season-winter-01-snow-walk';
  const poster = 'poster-collection-06-rainy-kyoto';
  const root = 'doc/calendar-themes';
  const folders = new Map([
    [root + '/v1/' + spring, 100], [root + '/v2/' + spring, 200],
    [root + '/v2/season-spring-02-first-jog', 20], [root + '/v2/' + winter, 50],
    [root + '/v2/' + poster, 25], [root + '/v1/shared', 12],
  ]);
  const normalize = (uri: string) => uri.replace(/\/$/, '');
  jest.mocked(fs.readDirectoryAsync).mockImplementation(async uri => {
    const prefix = normalize(uri) + '/';
    return [...new Set([...folders.keys()].filter(path => path.startsWith(prefix))
      .map(path => path.slice(prefix.length).split('/')[0]))];
  });
  jest.mocked(fs.getInfoAsync).mockImplementation(async uri => {
    const path = normalize(uri);
    return path === root || folders.has(path)
      ? { uri, exists: true, isDirectory: true, size: folders.get(path) ?? 0, modificationTime: 1 }
      : { uri, exists: false, isDirectory: false };
  });
  jest.mocked(fs.deleteAsync).mockImplementation(async uri => { folders.delete(normalize(uri)); });
  async function sizes() {
    return Object.fromEntries((await readStorageItems('illustrationCalendars')).map(item => [item.name, item.bytes]));
  }
  const others = { 'season-winter': 50, 'poster-collection': 25, legacy: 12 };
  expect(await sizes()).toEqual({ ...others, 'season-spring': 320 });
  await deleteStorageSelection('illustrationCalendars', new Set(['calendar-themes']));
  expect(fs.deleteAsync).not.toHaveBeenCalled();
  await deleteStorageSelection('illustrationCalendars', new Set(['pack:season-spring']));
  expect(await sizes()).toEqual(others);
  expect([...folders.keys()]).toEqual([root + '/v2/' + winter, root + '/v2/' + poster, root + '/v1/shared']);
  expect(Image.clearDiskCache).not.toHaveBeenCalled();
  await deleteStorageSelection('illustrationCalendars', new Set(['pack:legacy']));
  expect(await sizes()).toEqual({ 'season-winter': 50, 'poster-collection': 25 });
});

it('allows a retry when a previous-version download cannot be removed', async () => {
  jest.mocked(fs.deleteAsync).mockRejectedValueOnce(new Error('disk'));
  const ids = new Set(['pack:legacy']);
  await expect(deleteStorageSelection('illustrationCalendars', ids)).rejects.toThrow('disk');
  expect((await readStorageItems('illustrationCalendars'))[0].bytes).toBe(200);
  await expect(deleteStorageSelection('illustrationCalendars', ids)).resolves.toBeUndefined();
});

it('measures asset and temporary caches and deletes only expired editing files', async () => {
  const recent = Date.now() / 1000;
  const entries: Record<string, [number, number]> = {
    'cache/': [100, recent], 'cache/ExponentAsset-font.ttf': [10, recent],
    'cache/ImageManipulator': [20, recent], 'cache/ImageManipulator/new.png': [8, recent],
    'cache/ImageManipulator/old.png': [12, recent - 90000],
  };
  jest.mocked(fs.readDirectoryAsync).mockImplementation(async path => path === 'cache/'
    ? ['ExponentAsset-font.ttf', 'ImageManipulator'] : path.endsWith('/ImageManipulator') ? ['new.png', 'old.png'] : []);
  jest.mocked(fs.getInfoAsync).mockImplementation(async uri => {
    const info = entries[uri];
    return info ? { exists: true, uri, size: info[0], modificationTime: info[1], isDirectory: uri.endsWith('/') || uri.endsWith('/ImageManipulator') }
      : { exists: false, uri, isDirectory: false };
  });
  expect(await measureStorageUsage()).toMatchObject({ temporaryCache: 12, assetCache: 10 });
  await clearTemporaryCache();
  expect(jest.mocked(fs.deleteAsync).mock.calls.map(([uri]) => uri)).toEqual(['cache/ImageManipulator/old.png']);
});
