import { isExamPrepBook } from './bookRecommendationPolicy.ts';
import { seededShuffle } from './seed.ts';
import type { RecommendationLocale } from './locale.ts';
import { loadAppleBookCharts } from './appleBookCharts.ts';
import { cleanBookDescription } from './bookDescription.ts';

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

export type BookChartPosition = { field: string; rank: number; appleChart?: 'paid' | 'free' };

export type Candidate = {
  title: string;
  author: string;
  url: string;
  description?: string;
  imageUrl?: string;
  id?: string;
  bookChartPosition?: BookChartPosition;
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
    description: typeof b.description === 'string' ? cleanBookDescription(b.description).slice(0, 240) : undefined,
    imageUrl: typeof b.coverUrl === 'string' && b.coverUrl.startsWith('https://') ? b.coverUrl : undefined,
    url: useYes24 ? 'https://www.yes24.com/product/goods/' + b.itemId : b.link!,
  }));
}

const chartFeeds = [
  'bestsellerRealtime',
  'bestseller',
  'bestsellerDaily',
  'bestsellerMonthly',
  'bestsellerDeal',
  'newproduct',
  'bestsellerSteady',
  'newproductAttention',
];

const appleChartFeeds = ['toppaidebooks', 'topfreeebooks'];

const yes24BookFields = [
  ['001001046', '소설/시/희곡'],
  ['001001047', '에세이'],
  ['001001019', '인문'],
  ['001001025', '경제/경영'],
  ['001001026', '자기계발'],
  ['001001010', '역사'],
] as const;

async function yes24FieldChart(categoryId: string, field: string, apiKey: string): Promise<Candidate[]> {
  const url = new URL('https://apis.yes24.com/v1/category/bestseller');
  url.search = new URLSearchParams({ categoryId, page: '1', pageSize: '20' }).toString();
  const response = await fetch(url, {
    headers: { 'X-Api-Key': apiKey, Accept: 'application/json' },
    signal: AbortSignal.timeout(6000),
    redirect: 'error',
  });
  if (!response.ok) return [];
  const payload = await response.json();
  if (payload?.success !== true || !Array.isArray(payload.data?.items)) return [];

  const books: Candidate[] = [];
  for (const item of payload.data.items) {
    if (!Number.isSafeInteger(item?.itemId) || item.itemId <= 0 ||
      !Number.isSafeInteger(item.sortOrder) || item.sortOrder <= 0 ||
      typeof item.title !== 'string' || !item.title.trim() || isExamPrepBook(item.title)) continue;
    const description = item.contentDetail?.bookIntroduction || item.contentDetail?.bookSummary;
    books.push({
      title: item.title,
      author: typeof item.author === 'string' ? item.author : '',
      description: typeof description === 'string' ? cleanBookDescription(description).slice(0, 240) : undefined,
      imageUrl: typeof item.cover === 'string' && item.cover.startsWith('https://') ? item.cover : undefined,
      url: 'https://www.yes24.com/product/goods/' + item.itemId,
      bookChartPosition: { field, rank: item.sortOrder },
    });
  }
  return books;
}

export type BookChartOptions = {
  yes24ApiKey?: string;
  appleBooks?: Promise<Candidate[]>;
};

export async function chartBooks(recent: string[], seed: string, size = 8, locale: RecommendationLocale = 'ko', options: BookChartOptions = {}) {
  const skip = new Set(recent.map(work));
  const seen = new Set<string>();
  const repeated: Candidate[] = [];
  const { yes24ApiKey } = options;
  const fieldCharts = yes24ApiKey && locale === 'ko'
    ? await Promise.allSettled(yes24BookFields.map(([id, field]) => yes24FieldChart(id, field, yes24ApiKey)))
    : [];
  const rankedBooks = locale === 'ko'
    ? fieldCharts.flatMap(result => result.status === 'fulfilled' ? result.value : [])
    : await (options.appleBooks ?? loadAppleBookCharts(locale));
  const candidates = rankedBooks.length ? rankedBooks : (await Promise.allSettled(
    (locale === 'ko' ? chartFeeds : appleChartFeeds).map((feed) => searchBooks(null, feed, locale)),
  )).flatMap(result => result.status === 'fulfilled' ? result.value : []);
  const pool = candidates.filter((book) => {
    const key = work(book.title);
    if (seen.has(key)) return false;
    seen.add(key);
    if (skip.has(key)) {
      repeated.push(book);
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
  chartOptions?: BookChartOptions,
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
        : await chartBooks([], String(shelf.completedAt), 40, locale, chartOptions);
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
