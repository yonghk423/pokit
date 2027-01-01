import { itemProduct } from '../../../../supabase/functions/_shared/itemProduct';
import { defaultDiaryItemIds } from './defaultDiaryItems';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { applyTheme, useDiaryTheme, type ThemeSlot } from './diaryTheme';
import { proDiaryCatalog } from './proDiaryCatalog';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';

import { HERO_CAMERA_STORE_ITEMS, applyHeroCameraStyle, isProCameraStyle, useHeroCameraStyle } from './heroCameraStyle';
import { HERO_TRASH_BIN_ITEMS, applyHeroTrashBinStyle, isProTrashBinStyle, useHeroTrashBinStyle } from './heroTrashBinStyle';

import { DIARY_CLIPS, applyHeroDiaryClip, useHeroDiaryClip } from './heroDiaryClip';
import { PHOTO_CALENDARS } from './freePhotoCalendars';
import { applyHeroCalendarDesign, useHeroCalendarDesign } from './heroCalendarDesign';
let mockOwned: string | undefined;
const mockState = () => ({ itemProducts: new Set(mockOwned ? [itemProduct(mockOwned)] : []) });
let mockInstalled = false;
jest.mock('@features/subscriptions', () => ({
  useSubscriptionStore: Object.assign((select: (s: unknown) => unknown) => select(mockState()), { getState: () => mockState() }),
}));
jest.mock('../lib/calendarStoreDownload', () => ({
  diaryImages: (id: string) => mockInstalled ? {image: 'file:///qa/' + id + '.webp'} : undefined,
  installDiaryItem: jest.fn(async () => {}),
}));

beforeEach(() => { mockOwned = undefined; mockInstalled = false; localStorageClient.removeItem('pokit:diary-theme-items'); });
it.each(proDiaryCatalog)('gates and restores paid diary item $id in $category', item => {
  applyTheme(item, item.category);
  expect(localStorageClient.getJson('pokit:diary-theme-items')).toBeNull();
  mockOwned = item.id;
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
  mockOwned = undefined;
  act(() => tree.update(<Probe />));
  expect(selected!).toBeUndefined();
  expect(localStorageClient.getJson<Record<string,string>>('pokit:diary-theme-items')?.[item.category]).toBe(item.id);
  mockOwned = item.id;
  act(() => tree.update(<Probe />));
  expect(selected!.id).toBe(item.id);
  act(() => applyTheme(null, item.category as ThemeSlot));
  const defaultId = item.category === 'mark'
    ? defaultDiaryItemIds[item.category] : undefined;
  expect(selected?.id).toBe(defaultId);
  act(() => tree.unmount());
});

it.each(HERO_CAMERA_STORE_ITEMS)('keeps camera $id selection across refund and repurchase', ({id}) => {
  mockOwned = 'camera-' + id;
  applyHeroCameraStyle(id);
  let selected: ReturnType<typeof useHeroCameraStyle>;
  function Probe() { selected = useHeroCameraStyle(); return null; }
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<Probe />); });
  expect(selected!).toBe(id);
  mockOwned = undefined;
  act(() => tree.update(<Probe />));
  expect(selected!).toBe(isProCameraStyle(id) ? 'mini-evo' : id);
  expect(localStorageClient.getJson('yourday:diary-camera-style')).toBe(id);
  mockOwned = 'camera-' + id;
  act(() => tree.update(<Probe />));
  expect(selected!).toBe(id);
  act(() => tree.unmount());
});

it.each(HERO_TRASH_BIN_ITEMS)('keeps bin $id selection across refund and repurchase', ({id}) => {
  mockOwned = 'trash-' + id;
  applyHeroTrashBinStyle(id);
  let selected: ReturnType<typeof useHeroTrashBinStyle>;
  function Probe() { selected = useHeroTrashBinStyle(); return null; }
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<Probe />); });
  expect(selected!).toBe(id);
  mockOwned = undefined;
  act(() => tree.update(<Probe />));
  expect(selected!).toBe(isProTrashBinStyle(id) ? 'mesh' : id);
  expect(localStorageClient.getJson('yourday:diary-trash-bin-style')).toBe(id);
  mockOwned = 'trash-' + id;
  act(() => tree.update(<Probe />));
  expect(selected!).toBe(id);
  act(() => tree.unmount());
});

const selections = [
  ...DIARY_CLIPS.map(item => ({ id: item.id, product: 'clip-' + item.id, paid: item.pro, key: 'yourday:diary-clip', fallback: 'cherry-binder', apply: () => applyHeroDiaryClip(item.id), useSelected: useHeroDiaryClip })),
  ...PHOTO_CALENDARS.map(item => ({ id: item.id, product: item.id, paid: 'pro' in item && item.pro, key: 'pokit:calendar-design', fallback: 'cream-kitten', apply: () => applyHeroCalendarDesign(item.id), useSelected: useHeroCalendarDesign })),
];
it.each(selections)('gates saved $id after refund and restores on repurchase', async item => {
  mockOwned = item.product;
  mockInstalled = true;
  item.apply();
  let selected: string;
  function Probe() { selected = item.useSelected(); return null; }
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<Probe />); });
  expect(selected!).toBe(item.id);
  mockOwned = undefined;
  act(() => tree.update(<Probe />));
  expect(selected!).toBe(item.paid ? item.fallback : item.id);
  expect(localStorageClient.getJson(item.key)).toBe(item.id);
  localStorageClient.removeItem(item.key);
  act(() => item.apply());
  expect(localStorageClient.getJson(item.key)).toBe(item.paid ? null : item.id);
  mockOwned = item.product;
  act(() => { item.apply(); tree.update(<Probe />); });
  expect(selected!).toBe(item.id);
  act(() => tree.unmount());
});
