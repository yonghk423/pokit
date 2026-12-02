import { isExamPrepBook } from './bookRecommendationPolicy.ts';
import { seededShuffle } from './seed.ts';
import type { RecommendationLocale } from './locale.ts';

type ShelfEntry = {
  id: string;
  title: string;
  author: string;
  status: 'want' | 'reading' | 'done';
};
export type FinishedShelf = {
  finishedId: string;
  completedAt: number;
  books: ShelfEntry[];
};
export function parseShelf(raw: unknown): FinishedShelf | undefined {
  if (raw === undefined) return undefined;
  const s = raw as FinishedShelf;
  if (
    !s || !Number.isSafeInteger(s.completedAt) || s.completedAt <= 0 ||
    !Array.isArray(s.books) ||
    !s.books.length || s.books.length > 10000 ||
    !s.books.every((b) =>
      b && [b.id, b.title, b.author].every((v) =>
        typeof v === 'string' && v.length <= 1000
      ) &&
      b.id && b.title.trim() && ['want', 'reading', 'done'].includes(b.status)
    ) ||
    !s.books.some((b) => b.id === s.finishedId && b.status === 'done')
  ) throw Error('invalid_shelf');
  return s;
}

type Candidate = {
  title: string;
  author: string;
  url: string;
  description?: string;
  imageUrl?: string;
  id?: string;
};
export function isTaiwanAppleBookLink(link: unknown): boolean {
  return typeof link === 'string' && link.startsWith('https://books.apple.com/tw/book/');
}
const work = (s: string) =>
  s.normalize('NFKC').toLowerCase().split(/\s+[-–|]\s+|\s*[（(\[]/)[0].replace(
    /[\p{P}\p{Z}]/gu,
    '',
  );
async function searchBooks(
  finished: ShelfEntry | null,
  feed = 'bestsellerSteady',
  locale: RecommendationLocale = 'ko',
): Promise<Candidate[]> {
  const author = finished?.author.split(/\s*[,(（]|\s+(?:저|지음)(?:\s|$)/)[0]
    .trim();
  const useYes24 = locale === 'ko';
  const searchTaiwan = locale === 'zh-TW' && finished !== null;
  const url = new URL(searchTaiwan ? 'https://itunes.apple.com/search' : useYes24
    ? 'https://www.pokitstory.com/api/pokitstory-books'
    : 'https://www.pokitstory.com/api/library-books');
  url.search = new URLSearchParams(
    finished
      ? {
        operation: 'search',
        query: (author || finished.title).slice(0, 100),
      }
      : { operation: 'chart', query: feed },
  ).toString();
  if (!useYes24) url.searchParams.set('locale', locale);
  if (searchTaiwan) {
    url.search = new URLSearchParams({
      term: (author || finished.title).slice(0, 100),
      country: 'TW',
      media: 'ebook',
      entity: 'ebook',
      limit: '35',
    }).toString();
  }
  const response = await fetch(url, { signal: AbortSignal.timeout(useYes24 ? 6000 : 12000) });
  if (!response.ok) throw Error('book_search_failed');
  type Item = {
    itemId: number;
    title: string;
    author?: string;
    description?: string;
    link?: string;
    coverUrl?: string;
  };
  const data = await response.json() as {
    items?: Item[];
    results?: { trackId: number; trackName: string; artistName?: string; trackViewUrl?: string; artworkUrl100?: string }[];
  };
  if (searchTaiwan && Array.isArray(data.results)) {
    data.items = data.results.map(book => ({
      itemId: book.trackId, title: book.trackName, author: book.artistName, link: book.trackViewUrl, coverUrl: book.artworkUrl100,
    }));
  }
  if (!Array.isArray(data.items)) throw Error('invalid_book_search');
  return data.items.filter((b) =>
    Number.isSafeInteger(b.itemId) && b.itemId > 0 &&
    typeof b.title === 'string' && b.title.trim() && !isExamPrepBook(b.title) &&
    (useYes24 || typeof b.link === 'string' && /^https:\/\/books\.apple\.com\/[a-z]{2}\/book\/(?:[^/?#]+\/)?id\d+(?:[/?#]|$)/i.test(b.link) &&
      (locale !== 'zh-TW' || isTaiwanAppleBookLink(b.link)))
  ).map((b) => ({
    title: b.title,
    author: b.author ?? '',
    description: b.description?.slice(0, 240),
    imageUrl: typeof b.coverUrl === 'string' && b.coverUrl.startsWith('https://') ? b.coverUrl : undefined,
    url: useYes24 ? 'https://www.yes24.com/product/goods/' + b.itemId : b.link!,
  }));
}

// Deal and plain new-release charts are mostly calendars, sets and exam prep.
const chartFeeds = [
  'bestsellerRealtime',
  'bestseller',
  'bestsellerMonthly',
  'bestsellerSteady',
  'newproductAttention',
];

const appleChartFeeds = ['toppaidebooks', 'topfreeebooks'];

export async function chartBooks(recent: string[], seed: string, size = 8, locale: RecommendationLocale = 'ko') {
  const skip = new Set(recent.map(work));
  const seen = new Set<string>();
  const repeated: Candidate[] = [];
  const lists = await Promise.allSettled(
    (locale === 'ko' ? chartFeeds : appleChartFeeds).map((feed) => searchBooks(null, feed, locale)),
  );
  const pool = lists.flatMap((r) => r.status === 'fulfilled' ? r.value : [])
    .filter((b) => {
      const key = work(b.title);
      if (seen.has(key)) return false;
      seen.add(key);
      if (skip.has(key)) {
        repeated.push(b);
        return false;
      }
      return true;
    });
  const fresh = seededShuffle(pool, seed);
  return (fresh.length ? fresh : seededShuffle(repeated, seed)).slice(0, size);
}

export async function bookChoices(
  shelf: FinishedShelf,
  recent: string[],
  locale: RecommendationLocale = 'ko',
) {
  const finished = shelf.books.find((b) => b.id === shelf.finishedId)!;
  const excluded = new Set([
    ...shelf.books.filter((b) => b.status !== 'want').map((b) => work(b.title)),
  ]);
  const recentWorks = new Set(recent.map(work));
  const unread = shelf.books.filter((b) =>
    b.status === 'want' && !excluded.has(work(b.title))
  );
  const fresh = unread.filter((b) => !recentWorks.has(work(b.title)));
  const wants = locale === 'ko' ? (fresh.length ? fresh : unread) : [];
  const source = wants.length ? 'shelf' : 'search';
  let candidates: Candidate[];
  if (wants.length) {
    candidates = wants.map((b) => ({
      title: b.title,
      author: b.author,
      id: b.id,
      url: 'pokit://library?bookId=' + encodeURIComponent(b.id),
    }));
  } else {
    for (const b of shelf.books) excluded.add(work(b.title));
    const owned = new Set(excluded);
    const notOwned = (b: Candidate) => !owned.has(work(b.title));
    for (const title of recentWorks) excluded.add(title);
    const isNew = (b: Candidate) => !excluded.has(work(b.title));
    const byAuthor = await searchBooks(finished, undefined, locale).catch(error => {
      if (locale === 'ko') throw error;
      return [];
    });
    candidates = byAuthor.filter(isNew);
    if (!candidates.length) {
      const chart = locale === 'ko'
        ? await searchBooks(null)
        : await chartBooks([], String(shelf.completedAt), 40, locale);
      candidates = chart.filter(isNew);
      if (!candidates.length) {
        candidates = (byAuthor.length ? byAuthor : chart).filter(notOwned);
      }
    }
  }
  const seen = new Set<string>();
  candidates = candidates.filter((b) => {
    const key = work(b.title);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 35);
  if (!candidates.length) return null;
  return { finished, source, candidates, completedAt: shelf.completedAt };
}
