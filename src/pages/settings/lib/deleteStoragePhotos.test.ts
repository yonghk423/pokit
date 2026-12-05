import * as fs from 'expo-file-system/legacy';
import { localStorageClient as mockStorage } from '@shared/lib/storage/localStorageClient';
import { deleteStoragePhotos } from './deleteStoragePhotos';
import { readStoragePhotos } from './storagePhotos';

import { updateCalendarWidgetAfterPhotoDeletion } from '../../day-plan/model/calendarWidgetSnapshot';

jest.mock('../../day-plan/model/heroCalendarDesign', () => ({ readHeroCalendarDesign: () => 'bold' }));
jest.mock('../../day-plan/model/calendarWidgetSnapshot', () => ({ updateCalendarWidgetAfterPhotoDeletion: jest.fn() }));
jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///new/Documents/', getInfoAsync: jest.fn(), readDirectoryAsync: jest.fn(), deleteAsync: jest.fn(),
}));
jest.mock('../../day-plan/lib/heroDiaryStorage', () => ({
  COMIC_DIARY_STORAGE_KEY: 'pokit:comic-diaries:v1',
  saveComicDiaryLibrary: (value: unknown) => mockStorage.setJson('pokit:comic-diaries:v1', value),
}));
jest.mock('../../day-plan/lib/heroAiLibrary', () => ({ notifyHeroAiLibraryChanged: jest.fn() }));
jest.mock('../../day-plan/lib/heroSavedFaces', () => ({ deleteHeroFace: jest.fn() }));

const docs = 'file:///new/Documents/';
const files = new Set<string>();
const input = ['hero-photos/photo-a.jpg', 'hero-photos/photo-b.jpg', 'drive-backups/old/cover.jpg',
  'drive-backups/old/rollback.json', 'calendar-covers/2026-12.jpg', 'calendar-themes/rev/theme/background.webp',
  'diary-store-v2/pin/image.webp'];
const key = 'pokit:comic-diaries:v1';
const coverKey = 'pokit:calendar-cover:2026-12';
beforeEach(() => {
  jest.mocked(updateCalendarWidgetAfterPhotoDeletion).mockReset();
  files.clear();
  input.forEach(file => files.add(file));
  jest.mocked(fs.readDirectoryAsync).mockImplementation(async uri => {
    const prefix = uri.slice(docs.length).replace(/\/?$/, '/').replace(/^\/$/, '');
    return [...new Set([...files].filter(file => file.startsWith(prefix)).map(file => file.slice(prefix.length).split('/')[0]))];
  });
  jest.mocked(fs.getInfoAsync).mockImplementation(async uri => ({
    uri, exists: true, isDirectory: !files.has(uri.slice(docs.length)), size: 100, modificationTime: 1,
  }));
  jest.mocked(fs.deleteAsync).mockImplementation(async uri => { files.delete(uri.slice(docs.length)); });
  mockStorage.setJson(coverKey, 'file:///old/Documents/drive-backups/old/cover.jpg');
  mockStorage.setJson(key, { diaries: [{ id: 'diary', scenes: [{ artworkUri: 'file:///old/Documents/hero-photos/photo-a.jpg',
    originalArtworkUri: docs + 'hero-photos/photo-b.jpg', title: 'My day', memo: 'Keep this' }] }] });
});
afterEach(() => { mockStorage.removeItem(key); mockStorage.removeItem(coverKey); });

it('removes a selected copy and preserves the scene, its text, and its other original', async () => {
  await deleteStoragePhotos(new Set([input[0], input[4], '../calendar-themes']));
  expect([...files]).toEqual(input.slice(1));
  expect(mockStorage.getJson(key)).toMatchObject({ diaries: [{ scenes: [{
    artworkUri: docs + input[1], title: 'My day', memo: 'Keep this',
  }] }] });
});

it('waits for the widget to publish the updated records before finishing a photo deletion', async () => {
  let complete!: () => void;
  let called!: () => void;
  const started = new Promise<void>(resolve => { called = resolve; });
  jest.mocked(updateCalendarWidgetAfterPhotoDeletion).mockImplementation(() => {
    called();
    return new Promise(resolve => { complete = resolve; });
  });
  let finished = false;
  const operation = deleteStoragePhotos(new Set([input[0]])).then(() => { finished = true; });
  await started;
  expect(finished).toBe(false);
  expect(updateCalendarWidgetAfterPhotoDeletion).toHaveBeenCalledWith([
    expect.objectContaining({ scenes: [expect.objectContaining({ artworkUri: docs + input[1] })] }),
  ], 'bold');
  complete();
  await operation;
  expect(finished).toBe(true);
});

it('limits select all to media and leaves restored covers, restore journals and store downloads in place', async () => {
  const items = await readStoragePhotos();
  expect(items.map(item => item.id)).toEqual(input.slice(0, 2));
  await deleteStoragePhotos(new Set(items.map(item => item.id)));
  expect(await readStoragePhotos()).toEqual([]);
  expect([...files]).toEqual(input.slice(2));
  expect(mockStorage.getJson(coverKey)).toBe('file:///old/Documents/drive-backups/old/cover.jpg');
});
