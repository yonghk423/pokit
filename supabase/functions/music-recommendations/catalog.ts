import { isIdolMusic } from './idolArtists.ts';

export const musicMarkets = { ko: 'KR', ja: 'JP', 'zh-TW': 'TW', en: 'US' } as const;
export type MusicMarket = typeof musicMarkets[keyof typeof musicMarkets];
export type MusicPick = { id: string; title: string; channel: string; thumbnail: string };
export type MusicChart = { fetchedAt: string; picks: MusicPick[] };

type Video = {
  id?: string;
  snippet?: {
    title?: string;
    channelTitle?: string;
    categoryId?: string;
    liveBroadcastContent?: string;
    thumbnails?: Record<string, { url?: string }>;
  };
  contentDetails?: {
    duration?: string;
    regionRestriction?: { allowed?: string[]; blocked?: string[] };
  };
};

function songLength(duration?: string) {
  const parts = duration?.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!parts) return 0;
  return Number(parts[1] || 0) * 3600 + Number(parts[2] || 0) * 60 + Number(parts[3] || 0);
}

export function selectMusicVideos(videos: Video[], market: MusicMarket): MusicPick[] {
  const picks: MusicPick[] = [];
  const seen = new Set<string>();
  for (const video of videos) {
    const { id, snippet, contentDetails } = video;
    if (!id || !/^[\w-]{11}$/.test(id) || seen.has(id) || snippet?.categoryId !== '10' ||
      snippet.liveBroadcastContent !== 'none') continue;
    const duration = songLength(contentDetails?.duration);
    const restriction = contentDetails?.regionRestriction;
    if (duration < 90 || duration > 900 || restriction?.blocked?.includes(market) ||
      (restriction?.allowed && !restriction.allowed.includes(market))) continue;
    const title = snippet.title?.trim();
    const channel = snippet.channelTitle?.trim();
    const image = snippet.thumbnails;
    const thumbnail = (image?.high ?? image?.medium ?? image?.default)?.url;
    if (!title || !channel || !thumbnail?.startsWith('https://i.ytimg.com/') || isIdolMusic(title, channel)) continue;
    seen.add(id);
    picks.push({ id, title, channel, thumbnail });
    if (picks.length === 5) break;
  }
  return picks;
}

export async function fetchMusicChart(key: string, market: MusicMarket): Promise<MusicChart> {
  const query = new URLSearchParams({
    part: 'snippet,contentDetails',
    chart: 'mostPopular',
    regionCode: market,
    videoCategoryId: '10',
    maxResults: '50',
    fields: 'items(id,snippet(title,channelTitle,categoryId,liveBroadcastContent,thumbnails),contentDetails(duration,regionRestriction))',
  });
  const response = await fetch(`https://www.googleapis.com/youtube/v3/videos?${query}`, {
    headers: { 'X-Goog-Api-Key': key },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw Error(`youtube_${response.status}`);
  const data = await response.json() as { items?: Video[] };
  const picks = selectMusicVideos(Array.isArray(data.items) ? data.items : [], market);
  if (!picks.length) throw Error('youtube_chart_empty');
  return { fetchedAt: new Date().toISOString(), picks };
}

