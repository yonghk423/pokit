import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { resetDiaryItem } from './resetDiaryItem';
import { defaultDiaryItemIds, legacyDiaryStyleKeys } from './defaultDiaryItems';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { useDiaryTheme, type ThemeSlot } from './diaryTheme';
import { useHeroPhotoWall } from './heroPhotoWall';
import { useHeroCameraStyle } from './heroCameraStyle';
import { useHeroTrashBinStyle } from './heroTrashBinStyle';
jest.mock('../lib/calendarStoreDownload', () => ({ diaryImages: jest.fn(), installDiaryItem: jest.fn() }));
jest.mock('@features/subscriptions', () => ({
  useSubscriptionStore: Object.assign(jest.fn(), { getState: () => ({}) }),
  selectCanTestProStoreItems: () => false,
}));

const selectionKey = 'pokit:diary-theme-items';

it.each([
  ['clip', 'mark'], ['mark', 'mark'],
] as const)('resets %s to the bundled hand-drawn default', (slot, defaultSlot) => {
  const previous = localStorageClient.getJson(selectionKey);
  try {
    localStorageClient.setJson(selectionKey, { [slot]: 'some-decoration', memo: 'classic-memo' });
    resetDiaryItem(slot);
    expect(localStorageClient.getJson(selectionKey)).toEqual({
      [defaultSlot]: defaultDiaryItemIds[defaultSlot], memo: 'classic-memo',
    });
  } finally { localStorageClient.setJson(selectionKey, previous); }
});

it.each(['frame', 'tab', 'date', 'memo', 'corner', 'pin', 'charm', 'pocket'] as ThemeSlot[])('removes optional %s decoration without selecting a replacement', slot => {
  const previous = localStorageClient.getJson(selectionKey);
  try {
    localStorageClient.setJson(selectionKey, { [slot]: 'classic-' + slot });
    resetDiaryItem(slot);
    expect(localStorageClient.getJson(selectionKey)).toEqual({});
  } finally { localStorageClient.setJson(selectionKey, previous); }
});

it('uses bundled defaults without replacing a saved legacy selection', () => {
  const keys = [selectionKey, ...Object.values(legacyDiaryStyleKeys)];
  const previous = keys.map(key => localStorageClient.getJson(key));
  let tree: ReactTestRenderer | undefined;
  let items: (string | undefined)[] = [];
  function Preview() {
    const camera = useHeroCameraStyle();
    const trash = useHeroTrashBinStyle();
    items = [useDiaryTheme('camera')?.id ?? camera, useDiaryTheme('mark')?.id, useDiaryTheme('trash')?.id ?? trash];
    return null;
  }
  try {
    keys.forEach(key => localStorageClient.removeItem(key));
    act(() => { tree = create(createElement(Preview)); });
    expect(items).toEqual(['mini-evo', defaultDiaryItemIds.mark, 'mesh']);
    act(() => {
      localStorageClient.setJson(legacyDiaryStyleKeys.clip, 'red');
      localStorageClient.setJson(legacyDiaryStyleKeys.camera, 'polaroid-now');
      localStorageClient.setJson(legacyDiaryStyleKeys.trash, 'ivory');
      tree?.update(createElement(Preview));
    });
    expect(items).toEqual(['polaroid-now', undefined, 'ivory']);
    act(() => {
      localStorageClient.setJson(selectionKey, { camera: 'handdrawn-camera-mini-evo', trash: 'handdrawn-trash-mesh' });
      tree?.update(createElement(Preview));
    });
    expect(items).toEqual(['handdrawn-camera-mini-evo', undefined, 'handdrawn-trash-mesh']);
    act(() => resetDiaryItem('camera'));
    expect(items).toEqual(['mini-evo', undefined, 'handdrawn-trash-mesh']);
    act(() => resetDiaryItem('trash'));
    expect(items).toEqual(['mini-evo', undefined, 'mesh']);
  } finally {
    act(() => tree?.unmount());
    keys.forEach((key, index) => localStorageClient.setJson(key, previous[index]));
  }
});

it.each(['none', 'aligned'] as const)('uses the existing %s layout for an installed retired photo wall', layout => {
  const previous = localStorageClient.getJson(selectionKey);
  let tree: ReactTestRenderer | undefined;
  let applied: string | undefined;
  function Preview() {
    expect(useDiaryTheme('photoWall')).toBeUndefined();
    applied = useHeroPhotoWall();
    return null;
  }
  try {
    localStorageClient.setJson(selectionKey, { photoWall: 'handdrawn-photowall-' + layout });
    act(() => { tree = create(createElement(Preview)); });
    expect(applied).toBe(layout);
  } finally {
    act(() => tree?.unmount());
    localStorageClient.setJson(selectionKey, previous);
  }
});
