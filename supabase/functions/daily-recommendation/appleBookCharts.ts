import { isExamPrepBook } from './bookRecommendationPolicy.ts';
import type { BookChartPosition, Candidate } from './books.ts';
import type { RecommendationLocale } from './locale.ts';
import { cleanBookDescription } from './bookDescription.ts';

const storefronts = { en: 'us', ja: 'jp', 'zh-TW': 'tw' } as const;
const genres = [
  { id: 9031, en: 'Fiction & Literature', ja: '小説／文学', 'zh-TW': '小說與文學' },
  { id: 9002, en: 'Nonfiction', ja: 'ノンフィクション', 'zh-TW': '非小說' },
  { id: 9020, en: 'Sci-Fi & Fantasy', ja: 'SF／ファンタジー', 'zh-TW': '科幻與奇幻' },
  { id: 9003, en: 'Romance', ja: 'ロマンス', 'zh-TW': '羅曼史' },
];
const feeds = { paid: 'toppaidebooks', free: 'topfreeebooks' } as const;
type Chart = keyof typeof feeds;
type Label = { label?: string };
type FeedEntry = {
  id?: Label;
  'im:name'?: Label;
  'im:artist'?: Label;
  'im:image'?: Label[];
  summary?: Label;
};

function editionKey(link: unknown): string | undefined {
  if (typeof link !== 'string') return;
  const match = /^https:\/\/books\.apple\.com\/([a-z]{2})\/book\/(?:[^/?#]+\/)?(id\d+)(?:[/?#]|$)/.exec(link);
  if (match) return match[1] + '/' + match[2];
}

export function appleBookChartPosition(books: Candidate[], link: unknown): BookChartPosition | undefined {
  const key = editionKey(link);
  if (key) return books.find(book => editionKey(book.url) === key)?.bookChartPosition;
}

async function loadChart(storefront: string, genre: number, field: string, chart: Chart): Promise<Candidate[]> {
  const url = `https://itunes.apple.com/${storefront}/rss/${feeds[chart]}/limit=20/genre=${genre}/json`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  const { feed } = await (async () => {
    try {
      const response = await fetch(url, { signal: controller.signal });
      return response.ok ? await response.json() : {};
    } finally {
      clearTimeout(timeout);
    }
  })();
  if (feed?.id?.label !== url || !Array.isArray(feed.entry)) return [];

  return (feed.entry as FeedEntry[]).flatMap((entry, index) => {
    // Use Apple's feed order before filtering so skipped entries keep their chart positions.
    const title = entry?.['im:name']?.label;
    const link = entry?.id?.label;
    if (!link || !editionKey(link)?.startsWith(storefront + '/') ||
      typeof title !== 'string' || !title.trim() || isExamPrepBook(title)) return [];
    const cover = entry['im:image']?.at(-1)?.label;
    return [{
      title,
      author: entry['im:artist']?.label ?? '',
      url: link,
      description: typeof entry.summary?.label === 'string' ? cleanBookDescription(entry.summary.label).slice(0, 240) : undefined,
      imageUrl: cover?.startsWith('https://') ? cover : undefined,
      bookChartPosition: { field, rank: index + 1, appleChart: chart },
    }];
  });
}

export async function loadAppleBookCharts(locale: RecommendationLocale): Promise<Candidate[]> {
  if (locale === 'ko') return [];
  const lists = await Promise.allSettled(genres.flatMap(genre =>
    (['paid', 'free'] as const).map(chart => loadChart(storefronts[locale], genre.id, genre[locale], chart))
  ));
  return lists.flatMap(result => result.status === 'fulfilled' ? result.value : []);
}
