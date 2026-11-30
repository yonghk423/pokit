import type { Book, LibraryReadingDay, LibraryReadingRecord } from './libraryBooks';
import { getLocalDateKey } from './localDateKey';
import { pagesToReadFromLog, resolveFurthestReadingTargetPage } from './readingPageLog';
import { normalizeReadingLiveActivityConfig, SEED_READING_LITTLE_PRINCE_BOOK_ID } from './readingLiveActivityConfig';
import { resolveReadingBookAuthor, resolveReadingBookCoverUrl, resolveReadingBookExternalLink, resolveReadingBookTotalPages } from './readingBookCatalog';

export type ReadingPeriod = 'Monthly' | 'Yearly';

export function currentBookPage(book: Book) {
  return resolveFurthestReadingTargetPage(book.reading?.days ?? {}, book.reading?.previousPage ?? 0);
}

/** A day spent reading two books still counts as one reading day. */
export function readingTotals(books: readonly Book[], prefix: string) {
  const dates = new Set<string>();
  let pages = 0;
  for (const book of books) {
    for (const [key, log] of Object.entries(book.reading?.days ?? {})) {
      const count = pagesToReadFromLog(log);
      if (key.startsWith(prefix) && count > 0) {
        pages += count;
        dates.add(key);
      }
    }
  }
  return { pages, days: dates.size, average: dates.size ? Math.round(pages / dates.size) : 0 };
}

export function readingRecord(book: Book): LibraryReadingRecord {
  return book.reading ?? { status: 'want', days: {} };
}

export function precedingPage(book: Book, date: string) {
  const earlier = Object.entries(book.reading?.days ?? {}).filter(([key]) => key < date);
  return resolveFurthestReadingTargetPage(Object.fromEntries(earlier), book.reading?.previousPage ?? 0);
}

export function changeReadingDay(book: Book, date: string, log: LibraryReadingDay | null): Book {
  const record = readingRecord(book);
  const days = { ...record.days };
  if (log) days[date] = log;
  else delete days[date];

  if (log || record.days[date]) {
    let oldEnd = record.days[date]?.targetPage ?? precedingPage(book, date);
    let newEnd = log?.targetPage ?? precedingPage(book, date);
    for (const key of Object.keys(days).sort()) {
      if (key <= date) continue;
      const later = days[key];
      // A different starting page marks an independent reading position.
      if (later.startPage !== oldEnd || oldEnd === newEnd) break;
      const nextEnd = newEnd + pagesToReadFromLog(later);
      days[key] = { ...later, startPage: newEnd, targetPage: nextEnd };
      oldEnd = later.targetPage;
      newEnd = nextEnd;
    }
  }
  const base = record.statusBeforeProgress ?? record.status;
  const progress = resolveFurthestReadingTargetPage(days, record.previousPage ?? 0);
  const hasRead = Object.values(days).some(day => pagesToReadFromLog(day) > 0);
  let status = base;
  if (hasRead && book.totalPages && progress >= book.totalPages) status = 'done';
  else if (hasRead && base === 'want') status = 'reading';
  return { ...book, reading: { ...record, days, status, statusBeforeProgress: status === base ? undefined : base } };
}

/** Import the previous routine's books once. Catalogue IDs identify editions, titles do not. */
export function importRoutineLibrary(shelf: Book[], raw: unknown, now: Date): Book[] {
  if (!raw) return shelf;
  const entries = normalizeReadingLiveActivityConfig(raw).books;
  let result = shelf;
  const claimed = new Set<string>();
  for (const entry of entries) {
    const logs = entry.pageLogs ?? {};
    if (entry.id === SEED_READING_LITTLE_PRINCE_BOOK_ID && !Object.keys(logs).length && !entry.memo
      && entry.status === 'reading' && entry.targetPage <= 1) continue;

    const catalogId = entry.yes24 ? 'yes24:' + entry.yes24.itemId
      : entry.appleBooks ? 'apple-books:' + entry.appleBooks.itemId : undefined;
    const id = catalogId && !claimed.has(catalogId) ? catalogId : 'routine:' + entry.id;
    claimed.add(id);
    const existing = result.find(book => book.id === id);
    if (existing?.reading) continue;
    const lastDate = Object.keys(logs).sort().at(-1);
    const added = entry.addedAtMs && entry.addedAtMs > 1 ? getLocalDateKey(new Date(entry.addedAtMs)) : lastDate ?? getLocalDateKey(now);
    const book: Book = {
      id, title: entry.title, author: resolveReadingBookAuthor(entry), cover: resolveReadingBookCoverUrl(entry),
      link: resolveReadingBookExternalLink(entry), addedMonth: added.slice(0, 7),
      ...existing,
      review: existing?.review || entry.memo,
      totalPages: existing?.totalPages ?? resolveReadingBookTotalPages(entry) ?? undefined,
      reading: {
        status: entry.status ?? 'reading', days: logs,
        previousPage: entry.targetPage > resolveFurthestReadingTargetPage(logs, 0) ? entry.targetPage : undefined,
      },
      updatedAt: now.getTime(),
    };
    result = existing ? result.map(item => item.id === id ? book : item) : [...result, book];
  }
  return result;
}
