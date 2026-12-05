import { t } from '@shared/lib/i18n';
import { googleSdk as sdk } from '../googleSignin';
import { loadHeroOriginalPhotoLibrary } from '../../pages/day-plan/lib/heroOriginalPhoto';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as fs from 'expo-file-system/legacy';
import { resolveHeroArtworkUri } from '../../pages/day-plan/lib/heroArtworkUri';
import { localStorageClient as storage, flushLocalStorageClientWrites, physicalStorageKey } from '@shared/lib/storage/localStorageClient';
import { loadHeroAiLibrary } from '../../pages/day-plan/lib/heroAiLibrary';
import { dateOf, collectDate, mergeDate, type DateData, validDate } from './dateData';
const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const API = 'https://www.googleapis.com/drive/v3/files';
export async function connectDrive() {
  if (Platform.OS === 'ios' && !process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID) throw new Error(t('drive.backup.oauth'));
  const google = sdk();
  await google.hasPlayServices();
  const result = await google.signIn();
  if (result.type !== 'success') throw new Error(t('drive.backup.cancelled'));
  if (!result.data.scopes.includes(SCOPE)) {
    const added = await google.addScopes({ scopes: [SCOPE] });
    if (!added || added.type !== 'success' || !added.data.scopes.includes(SCOPE)) throw new Error(t('drive.backup.permission'));
  }
  return result.data.user.email;
}
export async function restoreDriveConnection(): Promise<string | null> {
  const google = sdk();
  if (!google.hasPreviousSignIn()) return null;
  const result = await google.signInSilently();
  return result.type === 'success' && result.data.scopes.includes(SCOPE) ? result.data.user.email : null;
}
export async function disconnectDrive() { await sdk().signOut(); }
export function driveEmail() { try { const user = sdk().getCurrentUser(); return user?.scopes.includes(SCOPE) ? user.user.email : null; } catch { return null; } }
async function token() {
  const google = sdk();
  if (!google.getCurrentUser()) { const result = await google.signInSilently(); if (result.type !== 'success') throw new Error(t('drive.backup.connectFirst')); }
  return (await google.getTokens()).accessToken;
}
async function request(url: string, init: RequestInit = {}, allowNotFound = false): Promise<Response> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const accessToken = await token();
    const response = await fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${accessToken}` } });
    if (response.ok) return response;
    if (allowNotFound && response.status === 404) return response;
    if (response.status === 401 && attempt === 0) { await sdk().clearCachedAccessToken(accessToken); continue; }
    throw new Error(response.status === 403 ? t('drive.backup.quota') : t('drive.backup.httpError', { status: response.status }));
  }
  throw new Error(t('drive.backup.reconnect'));
}
export type DriveBackup = { id: string; name: string; createdTime: string; appProperties: { date: string; kind: string } };
export type DriveStorageQuota = { usage: number; limit: number | null };
export async function getDriveStorageQuota(): Promise<DriveStorageQuota> {
  const params = new URLSearchParams({ fields: 'storageQuota(usage,limit)' });
  const result = await (await request(`https://www.googleapis.com/drive/v3/about?${params}`)).json();
  const usage = Number(result.storageQuota?.usage);
  const limit = result.storageQuota?.limit == null ? null : Number(result.storageQuota.limit);
  if (!Number.isFinite(usage) || (limit !== null && !Number.isFinite(limit))) throw new Error(t('drive.backup.quotaRead'));
  return { usage, limit };
}
export async function listBackups(): Promise<DriveBackup[]> {
  const rows: DriveBackup[] = []; let pageToken = '';
  do {
    const params = new URLSearchParams({ spaces: 'appDataFolder', q: "trashed = false and appProperties has { key='kind' and value='pokit-date-v1' }", fields: 'nextPageToken,files(id,name,createdTime,appProperties)', pageSize: '100', orderBy: 'createdTime desc', ...(pageToken ? { pageToken } : {}) });
    const result = await (await request(`${API}?${params}`)).json(); rows.push(...result.files); pageToken = result.nextPageToken ?? '';
  } while (pageToken);
  return rows;
}
async function createFile(name: string, mimeType: string, date: string, kind: string) {
  return (await (await request(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, mimeType, parents: ['appDataFolder'], appProperties: { date, kind } }) })).json()).id as string;
}
const uploadUrl = (id: string) => `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(id)}?uploadType=media`;
async function removeFile(id: string) { await request(`${API}/${encodeURIComponent(id)}`, { method: 'DELETE' }, true); }
function walk(value: unknown, replace: (s: string) => string): any {
  if (typeof value === 'string') return replace(value);
  if (Array.isArray(value)) return value.map(v => walk(v, replace));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, walk(v, replace)]));
  return value;
}
type Manifest = { format: 'pokit-date'; version: 1; date: string; data: DateData; assets: { ref: string; id: string; size: number; ext: string }[] };
export async function backupDate(date: string, progress: (s: string) => void) {
  const { independentNotes, rangePlans, libraryBooks, ...data } = collectDate(date);
  data.originals = (await loadHeroOriginalPhotoLibrary()).filter(image => dateOf(image.createdAt) === date);
  const uris = new Set<string>(); walk(data, s => { if (/^(file|content):\/\//.test(s)) uris.add(s); return s; });
  const created: string[] = []; const assets: Manifest['assets'] = []; const refs = new Map<string, string>();
  try {
    for (const uri of uris) {
      progress(t('drive.backup.savingImages', { current: assets.length + 1, total: uris.size }));
      const local = resolveHeroArtworkUri(uri); const info = await fs.getInfoAsync(local);
      if (!info.exists || info.isDirectory) throw new Error(t('drive.backup.missingOriginal'));
      const ext = /\.(png|jpe?g|webp|heic|mp4)$/i.exec(uri)?.[1] ?? 'bin';
      const id = await createFile(`asset-${Date.now()}-${assets.length}.${ext}`, 'application/octet-stream', date, 'pokit-asset-v1'); created.push(id);
      const uploaded = await fs.uploadAsync(uploadUrl(id), local, { httpMethod: 'PATCH', uploadType: fs.FileSystemUploadType.BINARY_CONTENT, headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/octet-stream' } });
      if (uploaded.status < 200 || uploaded.status >= 300) throw new Error(t('drive.backup.uploadError'));
      const remote = await (await request(`${API}/${id}?fields=size`)).json();
      if (Number(remote.size) !== info.size) throw new Error(t('drive.backup.sizeMismatch'));
      const ref = `pokit-asset:${assets.length}`; refs.set(uri, ref); assets.push({ ref, id, size: info.size, ext });
    }
    const manifest: Manifest = { format: 'pokit-date', version: 1, date, data: { ...walk(data, s => refs.get(s) ?? s), independentNotes, rangePlans, libraryBooks }, assets };
    // A file becomes discoverable only once its complete manifest has been uploaded.
    progress(t('drive.backup.finishing'));
    const id = await createFile(`YOUR-DAY-${date}-${Date.now()}.json`, 'application/json', date, 'pokit-pending-v1'); created.push(id);
    await request(uploadUrl(id), { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(manifest) });
    await request(`${API}/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ appProperties: { date, kind: 'pokit-date-v1' } }) });
  } catch (error) { await Promise.allSettled(created.map(removeFile)); throw error; }
}
export async function deleteDateBackup(backup: DriveBackup, progress: (s: string) => void) {
  const manifest = await (await request(`${API}/${encodeURIComponent(backup.id)}?alt=media`)).json() as Manifest;
  if (manifest.format !== 'pokit-date' || manifest.version !== 1 || manifest.date !== backup.appProperties.date || !Array.isArray(manifest.assets)) throw new Error(t('drive.backup.invalidDelete'));
  const assetIds = [...new Set(manifest.assets.map(asset => asset?.id))];
  if (assetIds.some(id => typeof id !== 'string' || !/^[\w-]+$/.test(id))) throw new Error(t('drive.backup.invalidImageDelete'));
  for (const [index, id] of assetIds.entries()) {
    progress(t('drive.backup.deletingFiles', { current: index + 1, total: assetIds.length }));
    await removeFile(id);
  }
  progress(t('drive.backup.deletingRecord'));
  await removeFile(backup.id);
}
export async function restoreDate(backup: DriveBackup, progress: (s: string) => void, restorePreferences = false) {
  const manifest = await (await request(`${API}/${encodeURIComponent(backup.id)}?alt=media`)).json() as Manifest;
  if (manifest.format !== 'pokit-date' || manifest.version !== 1 || !validDate(manifest.date) || manifest.date !== backup.appProperties.date || manifest.data?.date !== manifest.date || !Array.isArray(manifest.assets)) throw new Error(t('drive.backup.damaged'));
  mergeDate(manifest.data); // Validate dates and permitted storage before downloading.
  if (!fs.documentDirectory) throw new Error(t('drive.backup.deviceStorage'));
  const dir = `${fs.documentDirectory}drive-backups/${Date.now()}-${Math.random().toString(36).slice(2)}/`;
  await fs.makeDirectoryAsync(dir, { intermediates: true });
  const refs = new Map<string, string>();
  try {
    for (const asset of manifest.assets) {
      if (!asset || !/^pokit-asset:\d+$/.test(asset.ref) || refs.has(asset.ref) || !/^[\w-]+$/.test(asset.id) || !/^[a-z0-9]+$/i.test(asset.ext) || !Number.isSafeInteger(asset.size) || asset.size < 0) throw new Error(t('drive.backup.invalidImage'));
      progress(t('drive.backup.importImages', { current: refs.size + 1, total: manifest.assets.length }));
      const path = `${dir}restored-${Date.now()}-${Math.random().toString(36).slice(2)}-${refs.size}.${asset.ext}`;
      const result = await fs.downloadAsync(`${API}/${encodeURIComponent(asset.id)}?alt=media`, path, { headers: { Authorization: `Bearer ${await token()}` } });
      const info = await fs.getInfoAsync(path);
      if (result.status !== 200 || !info.exists || info.isDirectory || info.size !== asset.size) throw new Error(t('drive.backup.downloadError'));
      refs.set(asset.ref, path);
    }
    const { independentNotes, rangePlans, libraryBooks, ...dateData } = manifest.data;
    const restored: DateData = { ...walk(dateData, s => {
      if (s.startsWith('pokit-asset:')) { const path = refs.get(s); if (!path) throw new Error(t('drive.backup.missingImage')); return path; }
      if (/^(file|content):\/\//.test(s)) throw new Error(t('drive.backup.missingOriginalBackup'));
      return s;
    }), independentNotes, rangePlans, libraryBooks };
    const writes = mergeDate(restored, restorePreferences);
    if (restored.contentVersion !== 2) {
    const replacedImages = (await loadHeroAiLibrary()).filter(image => dateOf(image.createdAt) === manifest.date);
    const deleted = new Set(storage.getJson<string[]>('pokit:hero-ai-library-deleted:v1') ?? []);
    for (const image of replacedImages) { const name = image.uri.split('/').pop(); if (name) deleted.add(name); }
    for (const image of restored.gallery) { const name = image.uri?.split('/').pop(); if (name) deleted.delete(name); }
    writes['pokit:hero-ai-library-deleted:v1'] = [...deleted];
    }
    const records = Object.entries(writes).map(([key, value]) => ({
      key,
      nativeKey: physicalStorageKey(key),
      previous: storage.getItemRaw(key),
      next: key.startsWith('pokit:canvas-note:') || key.startsWith('pokit:monthly-album-note:')
        ? String(value)
        : JSON.stringify(value),
    }));
    const previous = Object.fromEntries(records.map(record => [record.nativeKey, record.previous]));
    progress(t('drive.backup.restoring'));
    // Recovery uses physical keys so it can run before the storage profile is hydrated.
    const journal = { date: manifest.date, previous };
    await fs.writeAsStringAsync(`${dir}rollback.json`, JSON.stringify(journal));
    storage.setJson('pokit:drive-restore-rollback', journal);
    await flushLocalStorageClientWrites();
    await AsyncStorage.setItem('pokit:drive-restore-pending', JSON.stringify(previous));
    try {
      for (const record of records) storage.setItemRaw(record.key, record.next);
      await flushLocalStorageClientWrites();
      if (Platform.OS !== 'web') {
        const persisted = new Map(await AsyncStorage.multiGet(records.map(record => record.nativeKey)));
        if (records.some(record => persisted.get(record.nativeKey) !== record.next)) {
          throw new Error(t('drive.backup.rollback'));
        }
      }
      await AsyncStorage.removeItem('pokit:drive-restore-pending');
    } catch (error) {
      for (const record of records) {
        if (record.previous === null) storage.removeItem(record.key);
        else storage.setItemRaw(record.key, record.previous);
      }
      await flushLocalStorageClientWrites();
      await AsyncStorage.multiSet(Object.entries(previous).filter((entry): entry is [string, string] => entry[1] !== null));
      await AsyncStorage.multiRemove(Object.entries(previous).filter(([, value]) => value === null).map(([key]) => key));
      await AsyncStorage.removeItem('pokit:drive-restore-pending');
      throw error;
    }
  } catch (error) { await fs.deleteAsync(dir, { idempotent: true }); throw error; }
}
