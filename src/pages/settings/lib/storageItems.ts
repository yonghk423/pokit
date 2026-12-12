import * as fs from 'expo-file-system/legacy';
import { localStorageClient as storage } from '@shared/lib/storage/localStorageClient';
import { getAppLocale, t } from '@shared/lib/i18n';
import { calendarPackThemes, calendarPackTitle, type CalendarPackId } from '../../day-plan/lib/cityCalendarPack';
import { ILLUSTRATION_CALENDAR_CATEGORIES } from '../../day-plan/model/illustrationCalendarCategories';
import { colorCalendar } from '../../day-plan/model/colorCalendars';
import { PHOTO_CALENDARS } from '../../day-plan/model/freePhotoCalendars';
import { isPremiumPaper, premiumPapers, requiresCalendarPaperDownload } from '../../day-plan/model/premiumCalendarPapers';
import { handdrawnDiaryItem, handdrawnDiaryTitle } from '../../day-plan/model/handdrawnDiaryCatalog';
import { proDiaryCatalog } from '../../day-plan/model/proDiaryCatalog';
import { photoDocumentPath, readStoragePhotos, type StoragePhoto } from './storagePhotos';

export type StorageCategory = 'photos' | 'calendars' | 'illustrationCalendars' | 'diary';
export type StorageItem = Omit<StoragePhoto, 'preview'> & {
  pack?: CalendarPackId;
  type: 'media' | 'illustrations' | 'cover' | 'store' | 'character';
  paths: string[];
  preview?: string | number;
};

const products = new Map(proDiaryCatalog.map(product => [String(product.id), product]));
const calendars = new Map(PHOTO_CALENDARS.map(theme => [String(theme.id), theme]));
const storeFolder = /^diary-store-v\d+(?:-[\w-]+)?$/;
const storeRecord = /^pokit:calendar-store:v\d+(?:-[\w-]+)?:([\w-]+)$/;
const imageName = /\.(?:webp|png|jpe?g|heic|heif|gif|avif)$/i;
const categoryFor = (id: string) => calendars.has(id) || colorCalendar(id) || requiresCalendarPaperDownload(id) ? 'calendars' : 'diary';
function productTitle(id: string) {
  const drawnItem = handdrawnDiaryItem(id);
  if (drawnItem) return handdrawnDiaryTitle(drawnItem, getAppLocale());
  return products.get(id)?.title ?? calendars.get(id)?.name ?? colorCalendar(id)?.name ??
    (isPremiumPaper(id) ? premiumPapers[id].name : id.replace(/[-_]/g, ' '));
}

const packsByTheme = new Map<string, CalendarPackId>();
for (const category of ILLUSTRATION_CALENDAR_CATEGORIES) {
  for (const pack of category.packs) {
    for (const theme of calendarPackThemes(pack)) packsByTheme.set(theme.themeId, pack);
  }
}

async function readIllustrationPacks(docs: string): Promise<StorageItem[]> {
  const root = 'calendar-themes';
  if (!(await fs.readDirectoryAsync(docs)).includes(root)) return [];
  const packs = new Map<string, StorageItem>();
  const safeName = /^[\w-]+$/;
  const revisions = await fs.readDirectoryAsync(docs + root);
  await Promise.all(revisions.filter(name => safeName.test(name)).map(async revision => {
    const parent = root + '/' + revision;
    const themes = await fs.readDirectoryAsync(docs + parent);
    await Promise.all(themes.filter(name => safeName.test(name)).map(async theme => {
      const path = parent + '/' + theme;
      const info = await fs.getInfoAsync(docs + path);
      if (!info.exists || !info.isDirectory || !info.size) return;
      const pack = packsByTheme.get(theme);
      const name = pack ?? 'legacy';
      let entry = packs.get(name);
      if (!entry) {
        entry = { type: 'illustrations', id: 'pack:' + name, name, pack,
          title: pack ? calendarPackTitle(pack) : t('settings.storage.legacyCalendarDownloads'),
          bytes: 0, paths: [], modified: 0 };
        packs.set(name, entry);
      }
      entry.bytes += info.size;
      entry.paths.push(path);
      entry.modified = Math.max(entry.modified, info.modificationTime);
    }));
  }));
  return [...packs.values()];
}

export async function readStorageItems(category: StorageCategory): Promise<StorageItem[]> {
  if (category === 'photos') return (await readStoragePhotos()).map(photo => ({ ...photo, type: 'media', paths: [photo.id] }));
  const docs = fs.documentDirectory;
  if (!docs) throw new Error('Storage unavailable');
  if (category === 'illustrationCalendars') return readIllustrationPacks(docs);
  const items = new Map<string, StorageItem>();

  function item(type: StorageItem['type'], name: string, title: string) {
    const id = type + ':' + name;
    let entry = items.get(id);
    if (!entry) {
      entry = { type, id, name, title, bytes: 0, paths: [], modified: 0 };
      items.set(id, entry);
    }
    return entry;
  }

  async function readProducts(parent: string, type: 'store' | 'character') {
    const names = await fs.readDirectoryAsync(docs + parent);
    await Promise.all(names.map(async name => {
      if (!/^[\w-]+$/.test(name) || (type === 'store' && categoryFor(name) !== category)) return;
      const path = parent + '/' + name;
      const info = await fs.getInfoAsync(docs + path);
      if (!info.exists || !info.isDirectory || !info.size) return;
      const roles = await fs.readDirectoryAsync(docs + path);
      const thumb = ['background.webp', 'image.webp', 'empty.webp', 'p7-01.webp'].find(role => roles.includes(role)) ?? roles.find(role => imageName.test(role));
      const entry = item(type, name, type === 'character' && name === 'protagonist-7' ? t('settings.storage.characterPack') : productTitle(name));
      entry.paths.push(path);
      entry.bytes += info.size;
      if (thumb && (!entry.preview || info.modificationTime >= entry.modified)) entry.preview = docs + path + '/' + encodeURIComponent(thumb);
      entry.modified = Math.max(entry.modified, info.modificationTime);
    }));
  }

  const roots = await fs.readDirectoryAsync(docs);
  await Promise.all(roots.map(async root => {
    if (category === 'diary' && root === 'character-packs') await readProducts(root, 'character');
    if (storeFolder.test(root)) await readProducts(root, 'store');
  }));

  if (category === 'calendars') {
    const covers = new Map<string, string>();
    if (roots.includes('calendar-covers')) {
      for (const name of await fs.readDirectoryAsync(docs + 'calendar-covers')) {
        if (imageName.test(name) && !name.includes('/')) covers.set('calendar-covers/' + encodeURIComponent(name), name.slice(0, 7));
      }
    }
    for (const key of storage.listKeys('pokit:calendar-cover:')) {
      const path = photoDocumentPath(storage.getJson<string>(key) ?? undefined);
      if (path && !path.split('/').some(p => p === '..' || p === '.') && /^(calendar-covers|drive-backups|hero-photos)\//.test(path)) {
        covers.set(path, key.slice('pokit:calendar-cover:'.length));
      }
    }
    await Promise.all([...covers].map(async ([path, month]) => {
      const info = await fs.getInfoAsync(docs + path);
      if (!info.exists || info.isDirectory) return;
      const entry = item('cover', path, t('settings.storage.monthCover', { month }));
      entry.bytes = info.size;
      entry.preview = docs + path;
      entry.paths.push(path);
    }));
  }
  for (const key of storage.listKeys('pokit:calendar-store:')) {
    const id = storeRecord.exec(key)?.[1];
    if (!id || categoryFor(id) !== category) continue;
    const raw = storage.getItemRaw(key) ?? '';
    const images = raw.match(/data:image\/[\w.+-]+;base64,[A-Za-z0-9+/=]+/g) ?? [];
    if (!images.length && !(requiresCalendarPaperDownload(id) && storage.getJson<{ paper?: string }>(key)?.paper)) continue;
    const entry = item('store', id, productTitle(id));
    entry.bytes += images.length ? images.reduce((sum, uri) => sum + uri.length, 0) : raw.length;
    entry.preview ??= products.get(id)?.preview ?? calendars.get(id)?.thumbnail ?? images[0];
  }
  return [...items.values()].sort((a, b) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
}
