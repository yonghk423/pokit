import { dailyMusicPickCount } from './chartDay.ts';
import { isIdolMusic } from './idolArtists.ts';

export const musicMarkets = { ko: 'KR', ja: 'JP', 'zh-TW': 'TW', en: 'US' } as const;
export type MusicMarket = typeof musicMarkets[keyof typeof musicMarkets];
const featuredGenres = ['new-age', 'jazz'] as const;
type MusicGenre = typeof featuredGenres[number];
export type MusicPick = { id: string; title: string; channel: string; thumbnail: string; genre?: MusicGenre };
export type MusicChart = { fetchedAt: string; picks: MusicPick[] };

type Video = {
  id?: string;
  snippet?: {
    title?: string;
    channelTitle?: string;
    tags?: string[];
    categoryId?: string;
    liveBroadcastContent?: string;
    thumbnails?: Record<string, { url?: string }>;
  };
  topicDetails?: { topicCategories?: string[] };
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

const genreNames: Record<MusicGenre, RegExp> = {
  'new-age': /\bnew[ _-]?age\b|뉴에이지|ニューエイジ|新世紀音樂|新世纪音乐/i,
  jazz: /\bjazz\b|재즈|ジャズ|爵士/i,
};

// Artist and label releases used when the chart and search lack a fresh match.
const verifiedTracks = new Map<string, MusicGenre>([
  ['hm8y6kzXwEU', 'new-age'], // David Lanz, Cristofori's Dream (Remastered)
  ['Bw2aGr_wqMg', 'new-age'], // George Winston, Thanksgiving
  ['fKIqKvSKJfc', 'jazz'], // Eddie Higgins, Autumn Leaves
  ['-DHuW1h1wHw', 'jazz'], // The Dave Brubeck Quartet, Take Five
  ['ZYngM3RrcrU', 'jazz'], // Bill Evans, Waltz for Debby
]);
const nonTrackTitle = /\b(?:compilation|playlist|tutorial|lesson|reaction|interview|challenge|battle|mix|full album)\b|모음|레슨|대결|인터뷰|플레이리스트|対決|解説|レッスン|メドレー|合輯|教學|訪談/i;

function musicGenre(video: Video) {
  const verified = video.id && verifiedTracks.get(video.id);
  if (verified) return verified;
  const title = video.snippet?.title ?? '';
  const channel = video.snippet?.channelTitle ?? '';
  const tags = video.snippet?.tags ?? [];
  const topics = (video.topicDetails?.topicCategories ?? []).map(topic =>
    topic.split('/').at(-1)?.replaceAll('_', ' ') ?? '');
  const mentions = (genre: MusicGenre, labels: string[]) => labels.some(label => genreNames[genre].test(label));
  const newAge = mentions('new-age', [title, ...tags, ...topics]);
  const jazzTopic = mentions('jazz', topics);
  const jazz = jazzTopic || mentions('jazz', [title, ...tags]);
  if (!newAge && !jazz) return undefined;
  if (nonTrackTitle.test(title)) return 'unverified';
  if (newAge && (mentions('new-age', [title, ...topics]) || !jazz)) return 'new-age';
  if (!newAge && jazzTopic && (/- Topic$/i.test(channel) || mentions('jazz', [title]))) return 'jazz';
  return 'unverified';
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
    const genre = musicGenre(video);
    if (genre === 'unverified') continue;
    seen.add(id);
    picks.push({ id, title, channel, thumbnail, ...(genre && { genre }) });
  }
  return picks;
}

const videoParts = 'snippet,contentDetails,topicDetails';
const videoFields = 'id,snippet(title,channelTitle,tags,categoryId,liveBroadcastContent,thumbnails),contentDetails(duration,regionRestriction),topicDetails(topicCategories)';
const searchTerms: Record<MusicGenre, Record<MusicMarket, string>> = {
  'new-age': { KR: '뉴에이지 피아노|new age piano', JP: 'ニューエイジ ピアノ|new age piano', TW: '新世紀音樂 鋼琴|new age piano', US: 'new age piano' },
  jazz: { KR: 'jazz|재즈', JP: 'jazz|ジャズ', TW: 'jazz|爵士', US: 'jazz' },
};

async function fetchGenrePicks(key: string, market: MusicMarket, genres: MusicGenre[]): Promise<MusicPick[]> {
  const signal = AbortSignal.timeout(4500);
  const headers = { 'X-Goog-Api-Key': key };
  const found = await Promise.all(genres.map(async genre => {
    const search = new URLSearchParams({
      part: 'snippet', type: 'video', q: searchTerms[genre][market], regionCode: market, videoCategoryId: '10',
      videoDuration: 'medium', maxResults: '16', fields: 'items(id(videoId))',
      ...(genre === 'jazz' ? { topicId: '/m/03_d0' } : {}),
    });
    try {
      const response = await fetch(`https://www.googleapis.com/youtube/v3/search?${search}`, { headers, signal });
      if (!response.ok) return [];
      const data = await response.json() as { items?: { id?: { videoId?: string } }[] };
      return (data.items ?? []).flatMap(item => item.id?.videoId && /^[\w-]{11}$/.test(item.id.videoId) ? [item.id.videoId] : []);
    } catch { return []; }
  }));
  const backupIds = [...verifiedTracks].filter(([, genre]) => genres.includes(genre)).map(([id]) => id);
  const ids = [...new Set([...found.flat(), ...backupIds])];
  try {
    const videos = new URLSearchParams({ part: videoParts, id: ids.join(','), fields: `items(${videoFields})` });
    const response = await fetch(`https://www.googleapis.com/youtube/v3/videos?${videos}`, { headers, signal });
    if (!response.ok) return [];
    const data = await response.json() as { items?: Video[] };
    const videosById = new Map((data.items ?? []).map(video => [video.id, video]));
    return selectMusicVideos(ids.flatMap(id => {
      const video = videosById.get(id);
      return video ? [video] : [];
    }), market).filter(pick => pick.genre && genres.includes(pick.genre));
  } catch { return []; }
}

export async function fetchMusicCandidates(
  key: string,
  market: MusicMarket,
  previousIds: ReadonlySet<string>,
): Promise<MusicPick[]> {
  const query = new URLSearchParams({
    part: videoParts,
    chart: 'mostPopular',
    regionCode: market,
    videoCategoryId: '10',
    maxResults: '50',
    fields: `nextPageToken,items(${videoFields})`,
  });
  const candidates = new Map<string, MusicPick>();
  const signal = AbortSignal.timeout(8000);
  for (let page = 0; page < 3; page++) {
    const response = await fetch(`https://www.googleapis.com/youtube/v3/videos?${query}`, {
      headers: { 'X-Goog-Api-Key': key }, signal,
    });
    if (!response.ok) throw Error(`youtube_${response.status}`);
    const data = await response.json() as { items?: Video[]; nextPageToken?: string };
    for (const pick of selectMusicVideos(Array.isArray(data.items) ? data.items : [], market)) {
      candidates.set(pick.id, pick);
    }
    if ([...candidates.values()].filter(pick => !pick.genre && !previousIds.has(pick.id)).length >= dailyMusicPickCount ||
      !data.nextPageToken) break;
    query.set('pageToken', data.nextPageToken);
  }
  const freshGenres = new Set([...candidates.values()].filter(pick => !previousIds.has(pick.id)).map(pick => pick.genre));
  const missingGenres = featuredGenres.filter(genre => !freshGenres.has(genre));
  if (missingGenres.length) {
    for (const pick of await fetchGenrePicks(key, market, missingGenres)) candidates.set(pick.id, pick);
  }
  return [...candidates.values()];
}

/** Put songs outside the previous selection first and use repeats only to fill the list. */
export function rotateMusicCandidates(fresh: MusicPick[], previous: MusicPick[], previousCount: number): MusicPick[] {
  const previousIds = new Set(previous.slice(0, previousCount).map(pick => pick.id));
  const freshById = new Map(fresh.map(pick => [pick.id, pick]));
  // Continue through the previous queue when the same songs are still in the chart.
  const candidates = new Map<string, MusicPick>();
  for (const pick of previous.slice(previousCount)) {
    const current = freshById.get(pick.id);
    if (current) candidates.set(pick.id, current);
  }
  for (const pick of fresh) candidates.set(pick.id, pick);
  const freshQueue = [...candidates.values()].filter(pick => !previousIds.has(pick.id));
  const repeatQueue = [...candidates.values()].filter(pick => previousIds.has(pick.id));
  const featured = featuredGenres.flatMap(genre => {
    const pick = freshQueue.find(item => item.genre === genre) ?? repeatQueue.find(item => item.genre === genre);
    return pick ? [pick] : [];
  });
  const general = [...freshQueue, ...repeatQueue].filter(pick => !pick.genre);
  const published = [...featured, ...general.slice(0, dailyMusicPickCount - featured.length)];
  if (published.length < dailyMusicPickCount) return published;
  const publishedIds = new Set(published.map(pick => pick.id));
  return [...published, ...[...freshQueue, ...repeatQueue].filter(pick => !publishedIds.has(pick.id))];
}

