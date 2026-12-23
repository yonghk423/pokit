import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { getSupabaseClient, isSupabaseConfigured } from '@shared/lib/supabase';

import { resolveAnnouncementLocales } from '../lib/resolveAnnouncementLocales';
import type { Announcement, AnnouncementLocale, AnnouncementPriority, AnnouncementSummary } from '../model/types';

type SummaryRow = {
  id: string;
  locale: string;
  title: string;
  priority: string;
  published_at: string;
  expires_at: string | null;
};

type AnnouncementRow = SummaryRow & { body: string; link_url: string | null };

export type FetchAnnouncementsResult =
  | { ok: true; items: Announcement[] }
  | { ok: false; message: string };

// Keep the previous key for offline fallback on upgrade. Its old checkedOn value is ignored.
const cacheKey = 'pokit:announcements:daily-v1';
const summaryColumns = 'id, locale, title, priority, published_at, expires_at';
type SummaryCache = { items: AnnouncementSummary[] };
let sessionRequest: Promise<void> | undefined;

function asPriority(value: string): AnnouncementPriority {
  if (value === 'important' || value === 'force') return value;
  return 'info';
}

function mapSummary(row: SummaryRow): AnnouncementSummary | null {
  const { locale } = row;
  if (locale !== 'ko' && locale !== 'en' && locale !== 'ja' && locale !== 'zh-TW') return null;
  return {
    id: row.id,
    locale,
    title: row.title,
    priority: asPriority(row.priority),
    publishedAt: row.published_at,
    expiresAt: row.expires_at,
  };
}

function readCache() {
  const cache = localStorageClient.getJson<SummaryCache>(cacheKey);
  return Array.isArray(cache?.items) ? cache : null;
}

function localized<T extends AnnouncementSummary>(items: T[], preferred: AnnouncementLocale): T[] {
  const now = Date.now();
  for (const locale of resolveAnnouncementLocales(preferred)) {
    const active = items.filter(item => item.locale === locale &&
      (item.expiresAt === null || Date.parse(item.expiresAt) > now));
    if (active.length) return active;
  }
  return [];
}

async function loadSummaries() {
  // One lightweight query covers the home notice and badges even if the app language changes.
  const { data, error } = await getSupabaseClient()
    .from('announcements')
    .select(summaryColumns)
    .order('published_at', { ascending: false });
  if (error || !data) return;
  return data.map(mapSummary).filter((item): item is AnnouncementSummary => item !== null);
}

/** Share one request per foreground session. Only the data survives a cold start. */
export function prepareAnnouncementSummaries({ resume = false } = {}): Promise<void> {
  if (!resume && sessionRequest) return sessionRequest;
  if (!isSupabaseConfigured()) return Promise.resolve();
  const request: Promise<void> = loadSummaries().then(items => {
    // A later foreground entry or manual refresh takes precedence.
    if (items && sessionRequest === request) {
      localStorageClient.setJson<SummaryCache>(cacheKey, { items });
    }
  }).catch(() => undefined);
  sessionRequest = request;
  return request;
}

export async function getAnnouncementSummaries(locale: AnnouncementLocale): Promise<AnnouncementSummary[]> {
  await prepareAnnouncementSummaries();
  return localized(readCache()?.items ?? [], locale);
}

/** Opening the announcements list or explicitly retrying always requests current details. */
export async function fetchAnnouncements(
  preferredLocale: AnnouncementLocale,
): Promise<FetchAnnouncementsResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, message: 'Supabase env가 비어 있어요.' };
  }

  try {
    const sessionAtOpen = sessionRequest;
    const locales = resolveAnnouncementLocales(preferredLocale);
    const { data, error } = await getSupabaseClient()
      .from('announcements')
      .select('id, locale, title, body, priority, published_at, expires_at, link_url')
      .in('locale', locales)
      .order('published_at', { ascending: false });
    if (error) return { ok: false, message: error.message };

    const items: Announcement[] = [];
    const summaries = (readCache()?.items ?? []).filter(item => !locales.includes(item.locale));
    for (const row of (data ?? []) as AnnouncementRow[]) {
      const summary = mapSummary(row);
      if (!summary) continue;
      summaries.push(summary);
      items.push({ ...summary, body: row.body, linkUrl: row.link_url });
    }
    if (sessionAtOpen === sessionRequest) {
      sessionRequest = Promise.resolve();
      localStorageClient.setJson<SummaryCache>(cacheKey, { items: summaries });
    }
    return { ok: true, items: localized(items, preferredLocale) };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
}
