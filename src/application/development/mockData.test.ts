import { readIndependentNotes, saveIndependentNotes } from '@pages/day-plan/model/calendarNotes';
import { addDevelopmentColorMockData, buildColorMockDiaries, buildMockDiaries, buildMockMates, ensureDevelopmentMockData } from './mockData';
import { localStorageClient, setDevelopmentStorageProfile } from '@shared/lib/storage/localStorageClient';
import { normalizeComicScenes } from '@pages/day-plan/lib/heroDayStorage';
import { COMIC_DIARY_STORAGE_KEY, type ComicDiaryLibrary } from '@pages/day-plan/lib/heroDiaryStorage';
import { loadDayPlanDraft, saveDayPlanDraft } from '@shared/lib/storage/dayPlanDraftStorage';
import { loadRoutineCatalogSelectionKeys } from '@shared/lib/storage/priorityCatalogFixedRoutinesStorage';
import { type AppLocale } from '@shared/lib/i18n';

afterEach(() => setDevelopmentStorageProfile(null));
it.each<AppLocale>(['ko', 'en', 'ja', 'zh-TW'])('builds editable %s color samples with distinct ids and the full paper and ink palettes', locale => {
  const original = buildMockDiaries(locale, '2026-10-27');
  const colored = buildColorMockDiaries(locale, '2026-10-27');
  const scenes = colored.diaries.flatMap(diary => diary.scenes);
  expect(colored.diaries).toHaveLength(9);
  expect(normalizeComicScenes(scenes)).toEqual(scenes);
  expect(new Set(scenes.map(scene => scene.paper)).size).toBe(12);
  expect(new Set(scenes.map(scene => scene.pen)).size).toBe(9);
  expect(new Set(scenes.map(scene => `${scene.paper}:${scene.pen}`)).size).toBe(scenes.length);
  for (const paper of new Set(scenes.map(scene => scene.paper))) {
    expect(new Set(scenes.filter(scene => scene.paper === paper).map(scene => scene.pen)).size).toBeGreaterThanOrEqual(3);
  }
  const allIds = [...original.diaries, ...colored.diaries].flatMap(diary => [diary.id, ...diary.scenes.flatMap(scene => [scene.id, ...scene.todos.map(todo => todo.id)])]);
  expect(new Set(allIds).size).toBe(allIds.length);
  const memos = original.diaries.flatMap(diary => diary.scenes.map(scene => scene.memo));
  expect(scenes.map(scene => scene.memo)).toEqual([...memos, ...memos, ...memos]);
});

it('adds color samples only to the mock profile and preserves original and edited color diaries on repeat and reload', () => {
  localStorageClient.setJson(COMIC_DIARY_STORAGE_KEY, { personal: true });
  expect(addDevelopmentColorMockData('2026-10-27')).toBe(false);
  setDevelopmentStorageProfile('ko');
  ensureDevelopmentMockData(true, '2026-10-27');
  const original = localStorageClient.getJson<ComicDiaryLibrary>(COMIC_DIARY_STORAGE_KEY)!;
  original.diaries[0].scenes[0].memo = 'Keep original edits';
  localStorageClient.setJson(COMIC_DIARY_STORAGE_KEY, original);
  const draft = loadDayPlanDraft();
  expect(addDevelopmentColorMockData('2026-10-27')).toBe(true);
  const added = localStorageClient.getJson<ComicDiaryLibrary>(COMIC_DIARY_STORAGE_KEY)!;
  expect(added.diaries).toHaveLength(12);
  expect(added.diaries.slice(0, 3)).toEqual(original.diaries);
  expect(added.activeId).toBe(added.diaries[3].id);
  expect(localStorageClient.getJson('pokit:comic-navigation')).toEqual({ characterId: added.diaries[3].characterId, screen: 'board', diaryId: added.activeId });
  added.diaries[3].scenes[0].pen = '#123456';
  localStorageClient.setJson(COMIC_DIARY_STORAGE_KEY, added);
  expect(addDevelopmentColorMockData('2026-10-27')).toBe(false);
  expect(ensureDevelopmentMockData(false, '2026-10-27')).toBe(false);
  expect(localStorageClient.getJson(COMIC_DIARY_STORAGE_KEY)).toEqual(added);
  expect(loadDayPlanDraft()).toEqual(draft);
  setDevelopmentStorageProfile(null);
  expect(localStorageClient.getJson(COMIC_DIARY_STORAGE_KEY)).toEqual({ personal: true });
});
it('upgrades existing color samples once, preserving their titles, memos, tasks and user-added scenes', () => {
  setDevelopmentStorageProfile('en');
  ensureDevelopmentMockData(true, '2026-10-27');
  localStorageClient.removeItem('pokit:mock-color-style-version');
  const original = localStorageClient.getJson<ComicDiaryLibrary>(COMIC_DIARY_STORAGE_KEY)!;
  const samples = buildColorMockDiaries('en', '2026-10-27');
  const legacy = samples.diaries.slice(0, 3).map(diary => ({ ...diary, scenes: diary.scenes.map(scene => ({ ...scene, paper: '#FFFFFF', pen: '#202020' })) }));
  legacy[0].title = 'Keep this title';
  legacy[0].scenes[0].memo = 'Keep this memo';
  legacy[0].scenes[0].todos.push({ id: 'edited', text: 'Keep this', completed: false });
  const customScene = { ...legacy[0].scenes[0], id: 'user-added-scene', paper: '#ABCDEF', pen: '#123456' };
  legacy[0].scenes.push(customScene);
  localStorageClient.setJson(COMIC_DIARY_STORAGE_KEY, { ...original, diaries: [...original.diaries, ...legacy] });
  expect(addDevelopmentColorMockData('2026-10-27')).toBe(true);
  const upgraded = localStorageClient.getJson<ComicDiaryLibrary>(COMIC_DIARY_STORAGE_KEY)!;
  expect(upgraded.diaries).toHaveLength(12);
  expect(upgraded.diaries.slice(0, 3)).toEqual(original.diaries);
  expect(upgraded.diaries[3].title).toBe('Keep this title');
  expect(upgraded.diaries[3].scenes[0]).toEqual({ ...legacy[0].scenes[0], paper: samples.diaries[0].scenes[0].paper, pen: samples.diaries[0].scenes[0].pen });
  expect(upgraded.diaries[3].scenes.at(-1)).toEqual(customScene);
  upgraded.diaries[3].scenes[0].paper = '#ABCDEF';
  localStorageClient.setJson(COMIC_DIARY_STORAGE_KEY, upgraded);
  expect(addDevelopmentColorMockData('2026-10-27')).toBe(false);
  expect(localStorageClient.getJson(COMIC_DIARY_STORAGE_KEY)).toEqual(upgraded);
});
it.each<AppLocale>(['ko', 'en', 'ja'])('builds a complete, usable %s dataset with real scene records and current mate templates', locale => {
  const date = '2026-10-26';
  const library = buildMockDiaries(locale, date);
  expect(library.diaries).toHaveLength(3);
  expect(library.diaries.map(diary => diary.characterId)).toEqual(Array(3).fill('protagonist-6'));
  const scenes = library.diaries.flatMap(diary => diary.scenes);
  expect(scenes).toHaveLength(15);
  expect(normalizeComicScenes(scenes)).toEqual(scenes);
  expect(scenes.every(scene => scene.memo.trim().length > 0 && scene.image.startsWith('p6-') && scene.todos.length === 0)).toBe(true);
  const mates = buildMockMates(locale, date);
  expect(mates).toHaveLength(8);
  expect(mates.every(mate => mate.config.displayName.length > 2 && mate.config.summary.length > 5)).toBe(true);
  const counter = mates[4].config as { currentCount: number; history: unknown[] };
  expect(counter.currentCount).toBe(18); expect(counter.history).toHaveLength(7);
  const weight = mates[6].config as { unit: string; currentValue: number; history: unknown[] };
  expect(weight.unit).toBe('kg'); expect(weight.currentValue).toBe(61.4); expect(weight.history).toHaveLength(7);
});
it('seeds only the active sandbox, makes the mates visible, and preserves edits until reset', () => {
  localStorageClient.setJson(COMIC_DIARY_STORAGE_KEY, { personal: true });
  setDevelopmentStorageProfile('en');
  expect(ensureDevelopmentMockData(true, '2026-10-26')).toBe(true);
  const library = localStorageClient.getJson<ComicDiaryLibrary>(COMIC_DIARY_STORAGE_KEY)!;
  expect(library.diaries).toHaveLength(3);
  // Photo fixtures must not replace a personal daily plan or add routines.
  expect(loadDayPlanDraft()).toBeNull();
  expect(loadRoutineCatalogSelectionKeys()).toEqual([]);
  const edited = { ...library, diaries: library.diaries.map(diary => ({ ...diary, title: 'My edited title' })) };
  localStorageClient.setJson(COMIC_DIARY_STORAGE_KEY, edited);
  expect(ensureDevelopmentMockData(false, '2026-10-26')).toBe(false);
  expect(localStorageClient.getJson(COMIC_DIARY_STORAGE_KEY)).toEqual(edited);
  setDevelopmentStorageProfile(null);
  expect(localStorageClient.getJson(COMIC_DIARY_STORAGE_KEY)).toEqual({ personal: true });
  expect(ensureDevelopmentMockData(true, '2026-10-26')).toBe(false);
});

it.each<AppLocale>(['ko', 'en', 'ja'])('preserves scene deletions and edits when reopening an existing %s profile', locale => {
  setDevelopmentStorageProfile(locale);
  ensureDevelopmentMockData(true, '2026-10-26');
  const library = localStorageClient.getJson<ComicDiaryLibrary>(COMIC_DIARY_STORAGE_KEY)!;
  const daily = library.diaries[0];
  const removed = daily.scenes.pop()!;
  daily.scenes[0].memo = 'My edited memo';
  daily.title = 'My edited title';
  localStorageClient.setJson(COMIC_DIARY_STORAGE_KEY, library);
  const draft = loadDayPlanDraft();
  expect(ensureDevelopmentMockData(false, '2026-10-26')).toBe(false);
  const updated = localStorageClient.getJson<ComicDiaryLibrary>(COMIC_DIARY_STORAGE_KEY)!;
  expect(updated.activeId).toBe(library.activeId);
  expect(updated.diaries[0].title).toBe('My edited title');
  expect(updated.diaries[0].scenes[0].memo).toBe('My edited memo');
  expect(updated.diaries[0].scenes.filter(scene => scene.id === removed.id)).toHaveLength(0);
  expect(updated.diaries.slice(1)).toEqual(library.diaries.slice(1));
  expect(loadDayPlanDraft()).toEqual(draft);
  expect(ensureDevelopmentMockData(false, '2026-10-26')).toBe(false);
});

it.each(['empty', 'missing'])('repairs a %s mock diary library even when the seed marker is current, without resetting mate edits', missing => {
  localStorageClient.setJson(COMIC_DIARY_STORAGE_KEY, { personal: true });
  setDevelopmentStorageProfile('ko');
  ensureDevelopmentMockData(true, '2026-10-27');
  const draft = { ...loadDayPlanDraft()!, quickMemoDraft: 'Keep my edited mock memo' };
  saveDayPlanDraft(draft);
  if (missing === 'empty') localStorageClient.setJson(COMIC_DIARY_STORAGE_KEY, { version: 1, diaries: [], activeId: null, migratedLegacyKeys: [] });
  else localStorageClient.removeItem(COMIC_DIARY_STORAGE_KEY);
  expect(ensureDevelopmentMockData(false, '2026-10-27')).toBe(true);
  const restored = localStorageClient.getJson<ComicDiaryLibrary>(COMIC_DIARY_STORAGE_KEY)!;
  expect(restored.diaries).toHaveLength(3);
  expect(restored.activeId).toBe(restored.diaries[0].id);
  expect(loadDayPlanDraft()).toEqual(draft);
  expect(ensureDevelopmentMockData(false, '2026-10-27')).toBe(false);
  setDevelopmentStorageProfile(null);
  expect(localStorageClient.getJson(COMIC_DIARY_STORAGE_KEY)).toEqual({ personal: true });
});

it('adds independent notes to the English mock profile once and respects deletions', () => {
  setDevelopmentStorageProfile('en');
  localStorageClient.removeItem('pokit:mock-english-independent-notes-v3');
  localStorageClient.removeItem('pokit:mock-english-links-v1');
  const personal = { id: 'own', text: 'My own note', updatedAt: 123 };
  saveIndependentNotes([personal]);
  ensureDevelopmentMockData(false, '2026-11-25');
  const notes = readIndependentNotes();
  expect(notes).toHaveLength(6);
  expect(notes.find(note => note.id === 'mock-note:links')?.links).toHaveLength(30);
  expect(notes).toContainEqual(personal);
  expect(notes[0]).toMatchObject({ id: 'mock-note:picnic' });
  expect(notes[0].todos?.map(todo => todo.completed)).toEqual([true, true, false, false, true, false, true, false]);
  saveIndependentNotes([personal]);
  ensureDevelopmentMockData(false, '2026-11-26');
  expect(readIndependentNotes()).toEqual([personal]);
  setDevelopmentStorageProfile('ja');
  ensureDevelopmentMockData(false, '2026-11-25');
  expect(readIndependentNotes().some(note => note.id === 'mock-note:birthday')).toBe(false);
});

it('seeds thirty distinct books across four months only in the English mock shelf and preserves edits', () => {
  const key = 'pokit:library:books';
  setDevelopmentStorageProfile('en');
  localStorageClient.removeItem('pokit:mock-english-books-v1');
  localStorageClient.setJson(key, []);
  ensureDevelopmentMockData(false, '2026-11-27');
  const books = localStorageClient.getJson<{ id: string; title: string; addedMonth: string }[]>(key)!;
  expect(new Set(books.map(book => book.id)).size).toBe(30);
  expect(new Set(books.map(book => book.addedMonth)).size).toBe(4);
  expect(books.filter(book => book.addedMonth === '2026-11')).toHaveLength(12);
  books[0].title = 'My edited title';
  localStorageClient.setJson(key, books);
  ensureDevelopmentMockData(false, '2026-11-27');
  expect(localStorageClient.getJson(key)).toEqual(books);
  setDevelopmentStorageProfile(null);
  expect(localStorageClient.getJson(key)).not.toEqual(books);
});
