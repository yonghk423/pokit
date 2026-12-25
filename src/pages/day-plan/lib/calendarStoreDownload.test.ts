import { Platform } from 'react-native';
import * as fs from 'expo-file-system/legacy';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { diaryImages, installDiaryItem, uninstallDiaryStoreItem, subscribeStoreDownloads } from './calendarStoreDownload';
import { getHeroAiAccessToken, getHeroAiAuthClient } from '@shared/lib/supabase/heroAiAuth';
jest.mock('@features/subscriptions/lib/downloadClient', () => ({ invokeDownload: (...args: unknown[]) => jest.requireMock('@shared/lib/supabase/heroAiAuth').getHeroAiAuthClient().functions.invoke(...args) }));
jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///documents/',
  makeDirectoryAsync: jest.fn(async () => {}),
  writeAsStringAsync: jest.fn(async () => {}),
  getInfoAsync: jest.fn(async () => ({exists: true, size: 20})),
  deleteAsync: jest.fn(async () => {}),
  EncodingType: {Base64: 'base64'},
}));
jest.mock('@shared/lib/supabase/heroAiAuth', () => ({
  getHeroAiAccessToken: jest.fn(),
  getHeroAiAuthClient: jest.fn(),
}));

it('migrates both bin states offline and coalesces simultaneous installs', async () => {
  const original = Platform.OS;
  Object.defineProperty(Platform, 'OS', {value:'ios', configurable:true});
  try {
    localStorageClient.setJson('pokit:calendar-store:v4:mini-bunny-trash', {
      image: 'data:image/webp;base64,ZW1wdHk=', filled:'data:image/webp;base64,ZnVsbA==',
    });
    const onDownload = jest.fn();
    const first = installDiaryItem('mini-bunny-trash', onDownload);
    expect(installDiaryItem('mini-bunny-trash')).toBe(first);
    await first;
    expect(fs.writeAsStringAsync).toHaveBeenCalledTimes(2);
    expect(diaryImages('mini-bunny-trash')).toEqual({
      image:'file:///documents/diary-store-v4/mini-bunny-trash/image.webp',
      filled:'file:///documents/diary-store-v4/mini-bunny-trash/filled.webp',
    });
    expect(getHeroAiAccessToken).not.toHaveBeenCalled();
    await installDiaryItem('mini-bunny-trash', onDownload);
    expect(onDownload).not.toHaveBeenCalled();
    expect(fs.writeAsStringAsync).toHaveBeenCalledTimes(2);
  } finally { Object.defineProperty(Platform, 'OS', {value:original, configurable:true}); }
});


it('replaces an old camera cache with the new remote icon revision', async () => {
  const original = Platform.OS;
  Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
  try {
    localStorageClient.setJson('pokit:calendar-store:v2:decor-ribbon-camera', { image: 'data:image/webp;base64,b2xk' });
    jest.mocked(getHeroAiAccessToken).mockResolvedValue('token');
    const invoke = jest.fn(async () => ({ data: { id: 'decor-ribbon-camera', revision: 1, images: { image: 'data:image/webp;base64,bmV3' } }, error: null }));
    jest.mocked(getHeroAiAuthClient).mockReturnValue({ functions: { invoke } } as unknown as ReturnType<typeof getHeroAiAuthClient>);
    const onDownload = jest.fn();
    await installDiaryItem('decor-ribbon-camera', onDownload);
    expect(onDownload).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(diaryImages('decor-ribbon-camera')).toEqual({ image: 'data:image/webp;base64,bmV3' });
    expect(localStorageClient.getJson('pokit:calendar-store:v2:decor-ribbon-camera')).toBeNull();
    expect(fs.deleteAsync).toHaveBeenCalledWith('file:///documents/diary-store-v2/decor-ribbon-camera/', { idempotent: true });
  } finally { Object.defineProperty(Platform, 'OS', { value: original, configurable: true }); }
});

it('re-downloads a revised hand-drawn camera instead of reusing its old installed cache', async () => {
  const id = 'handdrawn-camera-mini-evo';
  const oldKey = 'pokit:calendar-store:v7-handdrawn:' + id;
  const newKey = 'pokit:calendar-store:v8-handdrawn:' + id;
  const images = { image: 'data:image/webp;base64,bmV3' };
  localStorageClient.setJson(oldKey, { image: 'data:image/webp;base64,b2xk' });
  const invoke = jest.fn(async () => ({ data: { id, revision: 1, images }, error: null }));
  jest.mocked(getHeroAiAuthClient).mockReturnValue({ functions: { invoke } } as unknown as ReturnType<typeof getHeroAiAuthClient>);
  try {
    expect(diaryImages(id)).toBeNull();
    await installDiaryItem(id);
    expect(invoke).toHaveBeenCalledWith('store-download', { body: { id, format: 2 }, includePurchaseProof: false });
    expect(localStorageClient.getJson(newKey)).toEqual(images);
  } finally {
    localStorageClient.removeItem(oldKey);
    localStorageClient.removeItem(newKey);
  }
});

it('refreshes a previously installed photo wall and removes its old files only after installation', async () => {
  const original = Platform.OS;
  Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
  try {
    localStorageClient.setJson('pokit:calendar-store:v3:wall-mail', { image: 'file:///documents/diary-store-v3/wall-mail/image.webp' });
    jest.mocked(getHeroAiAccessToken).mockResolvedValue('token');
    const invoke = jest.fn(async () => ({ data: { id: 'wall-mail', revision: 1, images: { image: 'data:image/webp;base64,bmV3' } }, error: null }));
    jest.mocked(getHeroAiAuthClient).mockReturnValue({ functions: { invoke } } as unknown as ReturnType<typeof getHeroAiAuthClient>);
    expect(diaryImages('wall-mail')).toBeNull();
    await installDiaryItem('wall-mail');
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(localStorageClient.getJson('pokit:calendar-store:v5:wall-mail')).toEqual({ image: 'data:image/webp;base64,bmV3' });
    expect(localStorageClient.getJson('pokit:calendar-store:v3:wall-mail')).toBeNull();
    expect(fs.deleteAsync).toHaveBeenCalledWith('file:///documents/diary-store-v3/wall-mail/', { idempotent: true });
  } finally { Object.defineProperty(Platform, 'OS', { value: original, configurable: true }); }
});

it('refreshes restored small artwork into a new cache instead of reusing its old v2 original', async () => {
  const original = Platform.OS;
  Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
  try {
    localStorageClient.setJson('pokit:calendar-store:v2:date-label-mail', { image: 'file:///documents/diary-store-v2/date-label-mail/image.webp' });
    jest.mocked(getHeroAiAccessToken).mockResolvedValue('token');
    const invoke = jest.fn(async () => ({ data: { id: 'date-label-mail', revision: 1, images: { image: 'data:image/webp;base64,cmVzdG9yZWQ=' } }, error: null }));
    jest.mocked(getHeroAiAuthClient).mockReturnValue({ functions: { invoke } } as unknown as ReturnType<typeof getHeroAiAuthClient>);
    await installDiaryItem('date-label-mail');
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(localStorageClient.getJson('pokit:calendar-store:v6-release:date-label-mail')).toEqual({ image: 'data:image/webp;base64,cmVzdG9yZWQ=' });
    expect(localStorageClient.getJson('pokit:calendar-store:v2:date-label-mail')).toBeNull();
  } finally { Object.defineProperty(Platform, 'OS', { value: original, configurable: true }); }
});

it('recovers a missing frame edge even when the cached representative still exists', async () => {
  const original = Platform.OS;
  Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
  try {
    const roles = ['image','tl','tr','bl','br','top','bottom','left','right'];
    localStorageClient.setJson('pokit:calendar-store:v6-release:print-border-berry', Object.fromEntries(roles.map(role => [role, `file:///documents/diary-store-v6-release/print-border-berry/${role}.webp`])));
    jest.mocked(fs.getInfoAsync).mockImplementation(async uri => ({ exists: !String(uri).endsWith('/right.webp'), size: 20 }) as never);
    const invoke = jest.fn(async () => ({ data: { id: 'print-border-berry', revision: 1, images: Object.fromEntries(roles.map(role => [role, 'data:image/webp;base64,cmVzdG9yZWQ='])) }, error: null }));
    jest.mocked(getHeroAiAuthClient).mockReturnValue({ functions: { invoke } } as unknown as ReturnType<typeof getHeroAiAuthClient>);
    await installDiaryItem('print-border-berry');
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(diaryImages('print-border-berry')?.right).toBe('data:image/webp;base64,cmVzdG9yZWQ=');
  } finally { Object.defineProperty(Platform, 'OS', { value: original, configurable: true }); }
});

it('uninstalls both versions of one decoration, invalidates its in-memory image and refreshes its store status', async () => {
  const id = 'pin-sample';
  const other = 'pokit:calendar-store:v1:pin-retained';
  const old = 'pokit:calendar-store:v1:' + id;
  const newer = 'pokit:calendar-store:v6-release:' + id;
  localStorageClient.setJson(old, { image: 'data:image/webp;base64,YQ==' });
  localStorageClient.setJson(newer, { image: 'file:///documents/diary-store-v6-release/' + id + '/image.webp' });
  localStorageClient.setJson(other, { image: 'keep' });
  const listener = jest.fn();
  const unsubscribe = subscribeStoreDownloads(listener);
  try {
    expect(diaryImages(id)).toBeTruthy();
    await uninstallDiaryStoreItem(id, ['diary-store-v2/' + id, 'diary-store-v6-release/' + id]);
    expect(diaryImages(id)).toBeNull();
    expect(localStorageClient.getJson(newer)).toBeNull();
    expect(localStorageClient.getJson(other)).toEqual({ image: 'keep' });
    expect(listener).toHaveBeenCalledTimes(1);
    for (const folder of ['diary-store-v2', 'diary-store-v6-release']) {
      expect(fs.deleteAsync).toHaveBeenCalledWith('file:///documents/' + folder + '/' + id, { idempotent: true });
    }
  } finally { unsubscribe(); localStorageClient.removeItem(other); }
});
