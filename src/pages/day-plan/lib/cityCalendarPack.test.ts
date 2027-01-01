import { PHOTO_CALENDARS } from '../model/freePhotoCalendars';
import { premiumCalendarItems } from '../model/premiumCalendarPapers';
import { EVERYDAY_CINEMA_THEMES, supportsCalendarPlanner } from '../model/heroCalendarDesign';
import { removeCityCalendarPack, isProCalendarPack, calendarPackThemes, getCalendarPackDownload, subscribeCalendarPackDownloads, isCityCalendarPackReady, downloadCityCalendarPack } from './cityCalendarPack';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { downloadIllustrationCalendarAssets, isStoredIllustrationCalendarCurrent, removeIllustrationCalendarThemes } from './illustrationCalendarAssets';
jest.mock('react-native-purchases', () => ({ __esModule: true, default: {}, LOG_LEVEL: { DEBUG: 'DEBUG' } }));
jest.mock('@features/subscriptions', () => ({ selectCanTestProStoreItems: () => true, useSubscriptionStore: { getState: () => ({}) } }));
jest.mock('@shared/lib/storage/localStorageClient', () => ({ localStorageClient: { getJson: jest.fn(), setJson: jest.fn(), removeItem: jest.fn() } }));
jest.mock('./illustrationCalendarAssets', () => ({ downloadIllustrationCalendarAssets: jest.fn(), isStoredIllustrationCalendarCurrent: jest.fn(), removeRetiredEverydayFiles: jest.fn(), removeIllustrationCalendarThemes: jest.fn() }));
beforeEach(() => jest.resetAllMocks());
it('uses monthly street illustrations as full-page calendars', () => {
  expect(calendarPackThemes('city').every(theme => !supportsCalendarPlanner(theme.design))).toBe(true);
  for (const pack of ['everyday', 'warm-sepia', 'citypop-retro', 'textured-watercolor', 'season-spring', 'season-summer', 'season-autumn', 'season-winter'] as const) {
    expect(calendarPackThemes(pack).every(theme => supportsCalendarPlanner(theme.design))).toBe(true);
  }
  for (const design of ['bold', 'clipboard', 'photo', 'weather', ...PHOTO_CALENDARS.map(theme => theme.id), ...premiumCalendarItems.map(theme => theme.id)] as const) {
    expect(supportsCalendarPlanner(design)).toBe(true);
  }
});
it('keeps a fresh customer locked even with old preview caches', async () => {
  (isStoredIllustrationCalendarCurrent as jest.Mock).mockResolvedValue(true);
  expect(await isCityCalendarPackReady()).toBe(false);
});
it('does not complete a partial or failed download', async () => {
  (downloadIllustrationCalendarAssets as jest.Mock).mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('offline'));
  await expect(downloadCityCalendarPack(jest.fn())).rejects.toThrow('offline');
  expect(localStorageClient.setJson).not.toHaveBeenCalledWith(expect.anything(), true);
});
it('unlocks only after all theme downloads complete', async () => {
  (downloadIllustrationCalendarAssets as jest.Mock).mockResolvedValue({});
  const progress = jest.fn();
  await downloadCityCalendarPack(progress);
  expect(EVERYDAY_CINEMA_THEMES).toHaveLength(100);
  expect(downloadIllustrationCalendarAssets).toHaveBeenCalledTimes(100);
  expect(progress).toHaveBeenLastCalledWith(EVERYDAY_CINEMA_THEMES.length);
  expect(localStorageClient.setJson).toHaveBeenLastCalledWith(expect.anything(), true);
});
it('locks again when a downloaded file is missing', async () => {
  (localStorageClient.getJson as jest.Mock).mockReturnValue(true);
  (isStoredIllustrationCalendarCurrent as jest.Mock).mockResolvedValueOnce(false).mockResolvedValue(true);
  expect(await isCityCalendarPackReady()).toBe(false);
});

it('downloads only the 50 City Animation themes when that pack is selected', async () => {
  (downloadIllustrationCalendarAssets as jest.Mock).mockResolvedValue({});
  const progress = jest.fn();
  await downloadCityCalendarPack(progress, 'city');
  expect(downloadIllustrationCalendarAssets).toHaveBeenCalledTimes(50);
  expect((downloadIllustrationCalendarAssets as jest.Mock).mock.calls.every(([id]) => !id.startsWith('everyday-cinema-'))).toBe(true);
  expect(progress).toHaveBeenLastCalledWith(50);
});

it('marks a previously installed pack migrated only after all 100 current files are ready', async () => {
  const oldKey = 'pokit:everyday-cinema-pack:20261112-v1';
  (localStorageClient.getJson as jest.Mock).mockImplementation(key => key === oldKey);
  (isStoredIllustrationCalendarCurrent as jest.Mock).mockResolvedValue(true);
  expect(await isCityCalendarPackReady('everyday')).toBe(true);
  expect(isStoredIllustrationCalendarCurrent).toHaveBeenCalledTimes(100);
  expect(localStorageClient.removeItem).toHaveBeenCalledWith(oldKey);
  expect(localStorageClient.setJson).toHaveBeenCalledWith('pokit:everyday-cinema-pack:20261112-top-only-v4', true);
});


it('retains progress across subscriber remounts and deduplicates the same pack', async () => {
  let resume!: () => void;
  jest.mocked(downloadIllustrationCalendarAssets).mockImplementationOnce(() => new Promise(resolve => { resume = () => resolve({ background: 'fixture' }); })).mockResolvedValue({ background: 'fixture' });
  const oldScreen = jest.fn();
  const unsubscribe = subscribeCalendarPackDownloads(oldScreen);
  const first = downloadCityCalendarPack(jest.fn(), 'city');
  expect(getCalendarPackDownload('city').status).toBe('downloading');
  unsubscribe();
  const newScreen = jest.fn();
  const unsubscribeNew = subscribeCalendarPackDownloads(newScreen);
  const duplicate = downloadCityCalendarPack(jest.fn(), 'city');
  expect(downloadIllustrationCalendarAssets).toHaveBeenCalledTimes(1);
  resume();
  await Promise.all([first, duplicate]);
  expect(downloadIllustrationCalendarAssets).toHaveBeenCalledTimes(50);
  expect(getCalendarPackDownload('city')).toEqual({ status: 'ready', count: 50 });
  expect(newScreen).toHaveBeenCalled();
  unsubscribeNew();
});

it('downloads all ten poster themes as a free pack with unique date marks', async () => {
  const posters = calendarPackThemes('poster-collection');
  expect(isProCalendarPack('poster-collection')).toBe(false);
  for (const pack of ['city', 'everyday', 'warm-sepia', 'citypop-retro', 'textured-watercolor'] as const) {
    expect(isProCalendarPack(pack)).toBe(false);
  }
  expect(isProCalendarPack('season-winter')).toBe(true);
  expect(posters).toHaveLength(10);
  expect(posters.every(theme => supportsCalendarPlanner(theme.design))).toBe(true);
  expect(new Set(posters.map(theme => 'mark' in theme ? theme.mark : undefined)).size).toBe(10);
  jest.mocked(downloadIllustrationCalendarAssets).mockResolvedValue({ background: 'fixture' });
  await downloadCityCalendarPack(jest.fn(), 'poster-collection');
  expect(jest.mocked(downloadIllustrationCalendarAssets).mock.calls.flat()).toEqual(posters.map(theme => theme.themeId));
  expect(getCalendarPackDownload('poster-collection')).toEqual({ status: 'ready', count: 10 });
});

it('downloads, deletes and restores a whole series without touching another series', async () => {
  const [other] = calendarPackThemes('season-summer');
  const themes = calendarPackThemes('season-spring');
  const ids = themes.map(theme => theme.themeId);
  const files = new Set<string>([other.themeId]);
  const values = new Map<string, unknown>();
  jest.mocked(localStorageClient.getJson).mockImplementation(key => values.get(key));
  jest.mocked(localStorageClient.setJson).mockImplementation((key, value) => { values.set(key, value); });
  jest.mocked(downloadIllustrationCalendarAssets).mockImplementation(async id => { files.add(id); return { background: id }; });
  jest.mocked(isStoredIllustrationCalendarCurrent).mockImplementation(async id => files.has(id));
  jest.mocked(removeIllustrationCalendarThemes).mockImplementation(async ids => { ids.forEach(id => files.delete(id)); });

  expect(await isCityCalendarPackReady('season-spring')).toBe(false);
  await downloadCityCalendarPack(jest.fn(), 'season-spring');
  expect(await isCityCalendarPackReady('season-spring')).toBe(true);
  values.set('pokit:calendar-design', themes[0].design);
  await removeCityCalendarPack('season-spring');
  expect(removeIllustrationCalendarThemes).toHaveBeenCalledTimes(1);
  expect(removeIllustrationCalendarThemes).toHaveBeenCalledWith(ids);
  expect([...files]).toEqual([other.themeId]);
  expect(values.get('pokit:calendar-design')).toBe('basic-cream');
  expect(await isCityCalendarPackReady('season-spring')).toBe(false);
  await downloadCityCalendarPack(jest.fn(), 'season-spring');
  expect(await isCityCalendarPackReady('season-spring')).toBe(true);
  expect(jest.mocked(downloadIllustrationCalendarAssets).mock.calls.map(([id]) => id)).toEqual([...ids, ...ids]);
});
