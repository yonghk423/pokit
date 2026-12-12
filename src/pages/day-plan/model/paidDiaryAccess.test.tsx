import { defaultDiaryItemIds } from './defaultDiaryItems';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
let mockPro = false;
let mockInstalled = false;
jest.mock('@features/subscriptions', () => ({
  useSubscriptionStore: Object.assign((select: (s: unknown) => unknown) => select({}), {getState: () => ({})}),
  selectCanTestProStoreItems: () => mockPro,
}));
jest.mock('../lib/calendarStoreDownload', () => ({
  diaryImages: (id: string) => mockInstalled ? {image: 'file:///qa/' + id + '.webp'} : undefined,
  installDiaryItem: jest.fn(async () => {}),
}));
import { applyTheme, useDiaryTheme, type ThemeSlot } from './diaryTheme';
import { proDiaryCatalog } from './proDiaryCatalog';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';

beforeEach(() => { mockPro = false; mockInstalled = false; localStorageClient.removeItem('pokit:diary-theme-items'); });
it.each(proDiaryCatalog)('gates and restores paid diary item $id in $category', item => {
  applyTheme(item, item.category);
  expect(localStorageClient.getJson('pokit:diary-theme-items')).toBeNull();
  mockPro = true;
  applyTheme(item, item.category);
  expect(localStorageClient.getJson('pokit:diary-theme-items')).toBeNull();
  mockInstalled = true;
  act(() => applyTheme(item, item.category));
  expect(localStorageClient.getJson<Record<string,string>>('pokit:diary-theme-items')?.[item.category]).toBe(item.id);
  let selected: ReturnType<typeof useDiaryTheme>;
  function Probe() { selected = useDiaryTheme(item.category); return null; }
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<Probe />); });
  expect(selected!.id).toBe(item.id);
  expect(selected!.source).toMatchObject({uri: 'file:///qa/' + item.id + '.webp'});
  mockPro = false;
  act(() => tree.update(<Probe />));
  expect(selected!).toBeUndefined();
  expect(localStorageClient.getJson<Record<string,string>>('pokit:diary-theme-items')?.[item.category]).toBe(item.id);
  mockPro = true;
  act(() => tree.update(<Probe />));
  expect(selected!.id).toBe(item.id);
  act(() => applyTheme(null, item.category as ThemeSlot));
  const defaultId = item.category === 'mark' || item.category === 'camera' || item.category === 'trash'
    ? defaultDiaryItemIds[item.category] : undefined;
  expect(selected?.id).toBe(defaultId);
  act(() => tree.unmount());
});

import { HERO_CAMERA_STORE_ITEMS, applyHeroCameraStyle, isProCameraStyle, useHeroCameraStyle } from './heroCameraStyle';
import { HERO_TRASH_BIN_ITEMS, applyHeroTrashBinStyle, isProTrashBinStyle, useHeroTrashBinStyle } from './heroTrashBinStyle';

it.each(HERO_CAMERA_STORE_ITEMS)('keeps camera $id selection across expiry and renewal', ({id}) => {
  mockPro = true;
  applyHeroCameraStyle(id);
  let selected: ReturnType<typeof useHeroCameraStyle>;
  function Probe() { selected = useHeroCameraStyle(); return null; }
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<Probe />); });
  expect(selected!).toBe(id);
  mockPro = false;
  act(() => tree.update(<Probe />));
  expect(selected!).toBe(isProCameraStyle(id) ? 'mini-evo' : id);
  expect(localStorageClient.getJson('yourday:diary-camera-style')).toBe(id);
  mockPro = true;
  act(() => tree.update(<Probe />));
  expect(selected!).toBe(id);
  act(() => tree.unmount());
});

it.each(HERO_TRASH_BIN_ITEMS)('keeps bin $id selection across expiry and renewal', ({id}) => {
  mockPro = true;
  applyHeroTrashBinStyle(id);
  let selected: ReturnType<typeof useHeroTrashBinStyle>;
  function Probe() { selected = useHeroTrashBinStyle(); return null; }
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<Probe />); });
  expect(selected!).toBe(id);
  mockPro = false;
  act(() => tree.update(<Probe />));
  expect(selected!).toBe(isProTrashBinStyle(id) ? 'mesh' : id);
  expect(localStorageClient.getJson('yourday:diary-trash-bin-style')).toBe(id);
  mockPro = true;
  act(() => tree.update(<Probe />));
  expect(selected!).toBe(id);
  act(() => tree.unmount());
});

import { DIARY_CLIPS, applyHeroDiaryClip, useHeroDiaryClip } from './heroDiaryClip';
import { PHOTO_CALENDARS } from './freePhotoCalendars';
import { applyHeroCalendarDesign, useHeroCalendarDesign } from './heroCalendarDesign';

const selections = [
  ...DIARY_CLIPS.map(item => ({ id: item.id, paid: item.pro, key: 'yourday:diary-clip', fallback: 'cherry-binder', apply: () => applyHeroDiaryClip(item.id), useSelected: useHeroDiaryClip })),
  ...PHOTO_CALENDARS.map(item => ({ id: item.id, paid: 'pro' in item && item.pro, key: 'pokit:calendar-design', fallback: 'cream-kitten', apply: () => applyHeroCalendarDesign(item.id), useSelected: useHeroCalendarDesign })),
];
it.each(selections)('gates saved $id on expiry and restores on renewal', async item => {
  mockPro = true;
  mockInstalled = true;
  item.apply();
  let selected: string;
  function Probe() { selected = item.useSelected(); return null; }
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<Probe />); });
  expect(selected!).toBe(item.id);
  mockPro = false;
  act(() => tree.update(<Probe />));
  expect(selected!).toBe(item.paid ? item.fallback : item.id);
  expect(localStorageClient.getJson(item.key)).toBe(item.id);
  localStorageClient.removeItem(item.key);
  act(() => item.apply());
  expect(localStorageClient.getJson(item.key)).toBe(item.paid ? null : item.id);
  mockPro = true;
  act(() => { item.apply(); tree.update(<Probe />); });
  expect(selected!).toBe(item.id);
  act(() => tree.unmount());
});
