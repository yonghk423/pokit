import AsyncStorage from '@react-native-async-storage/async-storage';
import * as fs from 'expo-file-system/legacy';
import { clearPokitLocalStorage, flushLocalStorageClientWrites, localStorageClient } from './localStorageClient';
import { resetAppLocalData } from './resetAppLocalData';
import { initializeDiaryWritingGuide, readCalendarGuide, readDiaryWritingGuide } from './diaryWritingGuideStorage';
import { completeHeroCardEditHint, HERO_CARD_EDIT_HINT_KEY, initializeHeroCardEditHint, isHeroCardEditHintPending, subscribeHeroCardEditHint } from './heroCardEditHintStorage';
import { StorageKeys } from './storageKeys';
import { completeHeroInfoHint, isHeroInfoHintPending, subscribeHeroInfoHint } from './heroInfoHintStorage';
jest.mock('../../../pages/day-plan/lib/cityCalendarPack', () => ({ clearCityCalendarDownloads: jest.fn(async () => undefined) }));
jest.mock('expo-file-system/legacy', () => ({ documentDirectory: 'file:///Documents/', deleteAsync: jest.fn(async () => undefined) }));

beforeEach(async () => { await clearPokitLocalStorage(); jest.clearAllMocks(); });
afterEach(async () => { await flushLocalStorageClientWrites(); await clearPokitLocalStorage(); });

it('preserves AI illustrations, captions and previous deletions while clearing diaries and pending requests', async () => {
  localStorageClient.setJson('yourday:diary-clip', 'black');
  const preservedKeys = ['pokit:hero-ai-caption:hero-test-0.png', 'pokit:hero-ai-library-deleted:v1', 'pokit:comic-character-name:generated-illustrations'];
  for (const key of preservedKeys) localStorageClient.setJson(key, { value: 'keep' });
  localStorageClient.setJson('pokit:hero-ai-pending-v1', { value: 'clear' });
  localStorageClient.setJson('pokit:comic-diaries:v1', { diaries: [{ createdAt: 123, scenes: [{ artworkUri: 'file:///old/hero-ai/hero-old-0.png', title: '하루', memo: '추억' }, { artworkUri: 'file:///old/hero-ai/hero-test-0.png', title: 'changed' }] }] });
  await flushLocalStorageClientWrites();
  await resetAppLocalData();
  expect(fs.deleteAsync).toHaveBeenCalledWith('file:///Documents/hero-photos/', { idempotent: true });
  expect(fs.deleteAsync).not.toHaveBeenCalledWith('file:///Documents/hero-ai/', expect.anything());
  expect(await AsyncStorage.getItem('yourday:diary-clip')).toBeNull();
  for (const key of preservedKeys) {
    expect(localStorageClient.getJson(key)).toEqual({ value: 'keep' });
    expect(JSON.parse((await AsyncStorage.getItem(key))!)).toEqual({ value: 'keep' });
  }
  expect(localStorageClient.getJson('pokit:hero-ai-caption:hero-old-0.png')).toEqual({ title: '하루', memo: '추억', createdAt: 123 });
  expect(await AsyncStorage.getItem('pokit:hero-ai-pending-v1')).toBeNull();
  expect(localStorageClient.getJson('pokit:comic-diaries:v1')).toBeNull();
});

it('keeps the information hints independent and retires them on a Settings reset', async () => {
  initializeDiaryWritingGuide();
  expect(isHeroInfoHintPending('diary')).toBe(true);
  completeHeroInfoHint('diary');
  expect(isHeroInfoHintPending('diary')).toBe(false);
  expect(isHeroInfoHintPending('ai')).toBe(true);
  completeHeroInfoHint('ai');
  const update = jest.fn();
  const unsubscribe = subscribeHeroInfoHint(update);
  await resetAppLocalData();
  expect(isHeroInfoHintPending('diary')).toBe(false);
  expect(isHeroInfoHintPending('ai')).toBe(false);
  expect(update).toHaveBeenCalledTimes(1);
  unsubscribe();
});

it('does not treat a Settings reset or a subsequent restart as a fresh install', async () => {
  initializeDiaryWritingGuide();
  localStorageClient.setJson(StorageKeys.dayPlan, { blocks: [] });
  initializeHeroCardEditHint();
  expect(isHeroCardEditHintPending()).toBe(true);
  const update = jest.fn();
  const unsubscribe = subscribeHeroCardEditHint(update);
  await resetAppLocalData();
  expect(isHeroCardEditHintPending()).toBe(false);
  expect(update).toHaveBeenCalledTimes(1);
  expect(await AsyncStorage.getItem(HERO_CARD_EDIT_HINT_KEY)).toBe('done');
  initializeDiaryWritingGuide();
  expect(readCalendarGuide()).toBeUndefined();
  expect(readDiaryWritingGuide()).toBe('done');
  // Settings recreates the day plan after the reset returns.
  localStorageClient.setJson(StorageKeys.dayPlan, { blocks: [] });
  initializeHeroCardEditHint();
  expect(isHeroCardEditHintPending()).toBe(false);
  completeHeroCardEditHint();
  expect(isHeroCardEditHintPending()).toBe(false);
  await resetAppLocalData();
  expect(isHeroCardEditHintPending()).toBe(false);
  unsubscribe();
});
