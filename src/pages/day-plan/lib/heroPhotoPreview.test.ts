import * as fs from 'expo-file-system/legacy';
import { Image } from 'react-native';
import { cachedPhotoPreview, clearHeroPhotoPreviews, photoPreview } from './heroPhotoPreview';

jest.mock('expo-file-system/legacy', () => ({
  cacheDirectory: 'file:///Caches/',
  getInfoAsync: jest.fn(),
  deleteAsync: jest.fn(async () => undefined),
}));

const first = 'file:///Documents/hero-photos/photo-first.jpg';
const second = 'file:///Documents/hero-photos/photo-second.jpg';
const tick = () => new Promise<void>(resolve => setImmediate(resolve));
const fileInfo = (uri: string) => ({ exists: true as const, uri, isDirectory: false, size: 50, modificationTime: 1 });

afterEach(async () => {
  jest.restoreAllMocks();
  await clearHeroPhotoPreviews();
  jest.clearAllMocks();
});

it('looks up other cached photos without waiting for the first and shares duplicate requests', async () => {
  let release!: () => void;
  const wait = new Promise<void>(resolve => { release = resolve; });
  jest.mocked(fs.getInfoAsync).mockImplementation(async uri => {
    if (uri.endsWith('photo-first.jpg.webp')) await wait;
    return fileInfo(uri);
  });
  const pending = photoPreview(first);
  expect(photoPreview(first)).toBe(pending);
  const other = photoPreview(second);
  await tick();
  release();
  expect(fs.getInfoAsync).toHaveBeenCalledTimes(2);
  expect(cachedPhotoPreview(second)).toBe('file:///Caches/hero-previews-v1/photo-second.jpg.webp');
  await Promise.all([pending, other]);
});

it('serializes original decoding on cache misses and continues after a failed decode', async () => {
  jest.mocked(fs.getInfoAsync).mockImplementation(async uri => ({ exists: false, uri, isDirectory: false }));
  let failFirst!: () => void;
  const decode = jest.spyOn(Image, 'getSize').mockImplementation((uri, _success, fail) => {
    const reject = () => fail?.(new Error('missing original'));
    if (uri === first) failFirst = reject;
    else reject();
  });
  const photos = Promise.all([photoPreview(first), photoPreview(second)]);
  await tick();
  expect(decode).toHaveBeenCalledTimes(1);
  failFirst();
  await expect(photos).resolves.toEqual([first, second]);
  expect(decode).toHaveBeenCalledTimes(2);
});

it('ignores a disk lookup that finishes after clearing the cache', async () => {
  let release!: () => void;
  const wait = new Promise<void>(resolve => { release = resolve; });
  jest.mocked(fs.getInfoAsync).mockImplementation(async uri => { await wait; return fileInfo(uri); });
  const pending = photoPreview(first);
  await tick();
  await clearHeroPhotoPreviews();
  release();
  await expect(pending).resolves.toBe(first);
  expect(cachedPhotoPreview(first)).toBeUndefined();
});
