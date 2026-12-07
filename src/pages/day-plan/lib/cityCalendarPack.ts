import { translateUiText } from '@shared/lib/i18n/lib/translateUiText';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { EVERYDAY_CINEMA_THEMES, WARM_SEPIA_OPEN_PANEL_THEMES, CITYPOP_RETRO_THEMES, TEXTURED_WATERCOLOR_THEMES, CITY_ANIMATION_THEMES, DEFAULT_HERO_CALENDAR_DESIGN, readHeroCalendarDesign, applyHeroCalendarDesign } from '../model/heroCalendarDesign';
import { isStoredIllustrationCalendarCurrent, downloadIllustrationCalendarAssets, removeIllustrationCalendarDownloads, removeIllustrationCalendarThemes, removeRetiredEverydayFiles } from './illustrationCalendarAssets';
import { SEASON_WINTER_THEMES } from '../model/seasonWinterThemes';
import { SEASON_COLLECTION_THEMES } from '../model/seasonCollectionThemes';
import { POSTER_COLLECTION_ID, POSTER_COLLECTION_REVISION, POSTER_COLLECTION_THEMES } from '../model/posterCollectionThemes';
export type CalendarPackId = typeof POSTER_COLLECTION_ID | 'season-spring' | 'season-summer' | 'season-autumn' | 'season-winter' | 'everyday' | 'city' | 'warm-sepia' | 'citypop-retro' | 'textured-watercolor';
export const isProCalendarPack = (pack: CalendarPackId) => pack !== 'city' && pack !== POSTER_COLLECTION_ID;
const packTitles: Record<CalendarPackId, string> = {
  'poster-collection': '포스터 컬렉션', 'season-spring': '봄', 'season-summer': '여름', 'season-autumn': '가을', 'season-winter': '겨울',
  city: '시티 애니메이션', everyday: 'Everyday Cinema', 'warm-sepia': 'Warm Sepia Open Panel',
  'citypop-retro': '시티팝 레트로', 'textured-watercolor': '텍스처 수채화',
};
export const calendarPackTitle = (pack: CalendarPackId) => translateUiText(packTitles[pack]);
export const calendarPackThemes = (pack: CalendarPackId) => pack === 'city'
  ? CITY_ANIMATION_THEMES
  : pack === POSTER_COLLECTION_ID ? POSTER_COLLECTION_THEMES
  : pack === 'season-spring' ? SEASON_COLLECTION_THEMES.spring : pack === 'season-summer' ? SEASON_COLLECTION_THEMES.summer : pack === 'season-autumn' ? SEASON_COLLECTION_THEMES.autumn : pack === 'season-winter' ? SEASON_WINTER_THEMES : pack === 'warm-sepia' ? WARM_SEPIA_OPEN_PANEL_THEMES
    : pack === 'citypop-retro' ? CITYPOP_RETRO_THEMES : pack === 'textured-watercolor' ? TEXTURED_WATERCOLOR_THEMES : EVERYDAY_CINEMA_THEMES;
const oldEverydayKey = 'pokit:everyday-cinema-pack:20261112-v1';
const key = (pack: CalendarPackId) => pack === POSTER_COLLECTION_ID ? `pokit:${POSTER_COLLECTION_REVISION}` : ['season-spring', 'season-summer', 'season-autumn'].includes(pack) ? `pokit:${pack}-pack:20261115-v1` : pack === 'season-winter' ? 'pokit:season-winter-pack:20261114-v2' : pack === 'city' ? 'pokit:city-calendar-pack:completed-v2'
  : pack === 'warm-sepia' ? 'pokit:warm-sepia-open-panel-pack:20261113-100-v2'
    : pack === 'citypop-retro' ? 'pokit:citypop-retro-pack:20261112-v1'
    : pack === 'textured-watercolor' ? 'pokit:textured-watercolor-pack:20261112-v1'
    : 'pokit:everyday-cinema-pack:20261112-top-only-v4';
export async function isCityCalendarPackReady(pack: CalendarPackId = 'everyday') {
  const migrating = pack === 'everyday' && localStorageClient.getJson(oldEverydayKey) === true;
  if (!migrating && localStorageClient.getJson(key(pack)) !== true) return false;
  const ready = (await Promise.all(calendarPackThemes(pack).map(t => isStoredIllustrationCalendarCurrent(t.themeId)))).every(Boolean);
  if (ready && migrating) await finishDownload(pack);
  return ready;
}
async function finishDownload(pack: CalendarPackId) {
  if (pack === 'everyday') {
    await removeRetiredEverydayFiles();
    localStorageClient.removeItem(oldEverydayKey);
  }
  localStorageClient.setJson(key(pack), true);
}
let downloadGeneration = 0;

type PackDownloadState = { status: 'idle' | 'downloading' | 'removing' | 'ready' | 'error'; count: number };
const idleDownload: PackDownloadState = { status: 'idle', count: 0 };
const downloadStates = new Map<CalendarPackId, PackDownloadState>();
const downloadTasks = new Map<CalendarPackId, Promise<void>>();
const removalTasks = new Map<CalendarPackId, Promise<void>>();
const downloadListeners = new Set<() => void>();
export const getCalendarPackDownload = (pack: CalendarPackId) => downloadStates.get(pack) ?? idleDownload;
export function subscribeCalendarPackDownloads(listener: () => void) {
  downloadListeners.add(listener);
  return () => { downloadListeners.delete(listener); };
}
function publishDownload(pack: CalendarPackId, state: PackDownloadState) {
  downloadStates.set(pack, state);
  downloadListeners.forEach(listener => listener());
}
export async function downloadCityCalendarPack(progress: (count: number) => void, pack: CalendarPackId = 'everyday') {
  if (removalTasks.has(pack)) await removalTasks.get(pack);
  const existing = downloadTasks.get(pack);
  if (existing) { progress(getCalendarPackDownload(pack).count); return existing; }
  localStorageClient.setJson(key(pack), false);
  const generation = downloadGeneration;
  publishDownload(pack, { status: 'downloading', count: 0 });
  const task = (async () => {
    try {
      const themes = calendarPackThemes(pack);
      for (let i = 0; i < themes.length; i++) {
        await downloadIllustrationCalendarAssets(themes[i].themeId);
        if (generation !== downloadGeneration) throw new Error('calendar_download_cancelled');
        publishDownload(pack, { status: 'downloading', count: i + 1 });
        progress(i + 1);
      }
      await finishDownload(pack);
      publishDownload(pack, { status: 'ready', count: themes.length });
    } catch (error) {
      publishDownload(pack, { status: 'error', count: getCalendarPackDownload(pack).count });
      throw error;
    } finally { downloadTasks.delete(pack); }
  })();
  downloadTasks.set(pack, task);
  return task;
}

export function removeCityCalendarPack(pack: CalendarPackId = 'everyday') {
  const existing = removalTasks.get(pack);
  if (existing) return existing;
  const task = removePackFiles(pack).finally(() => {
    removalTasks.delete(pack);
    publishDownload(pack, idleDownload);
  });
  removalTasks.set(pack, task);
  return task;
}

async function removePackFiles(pack: CalendarPackId) {
  await downloadTasks.get(pack)?.catch(() => undefined);
  publishDownload(pack, { status: 'removing', count: 0 });
  localStorageClient.setJson(key(pack), false);
  if (pack === 'everyday') localStorageClient.removeItem(oldEverydayKey);
  const themes = calendarPackThemes(pack);
  const selected = readHeroCalendarDesign();
  if (themes.some(theme => theme.design === selected)) applyHeroCalendarDesign(DEFAULT_HERO_CALENDAR_DESIGN);
  await removeIllustrationCalendarThemes(themes.map(theme => theme.themeId));
}

export async function clearCityCalendarDownloads() {
  downloadGeneration++;
  await Promise.allSettled([...downloadTasks.values(), ...removalTasks.values()]);
  await removeIllustrationCalendarDownloads();
  downloadStates.clear();
  downloadListeners.forEach(listener => listener());
}
