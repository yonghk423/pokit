import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { fetchMusicCandidates, rotateMusicCandidates, selectMusicVideos } from '../functions/music-recommendations/catalog.ts';
import { isIdolMusic } from '../functions/music-recommendations/idolArtists.ts';

test('identifies idol groups, solo releases and featured credits across chart scripts', () => {
  for (const [title, channel] of [
    ['Love is Blind (Feat. Jung Kook of BTS)', 'CODE KUNST - Topic'],
    ['GiiiRIP', 'BIGBANG - Topic'],
    ['Wild Flower (with youjeen)', 'RM - Topic'],
    ['Track (ft. V)', 'Independent - Topic'],
    ['IVE - BANG BANG', 'STARSHIP TV'],
    ['레몬에이드 (Feat. 태연)', 'Producer - Topic'],
    ['Sink! (Feat. WOODZ)', 'CODE KUNST - Topic'],
    ['Snow Man「曲名」Music Video', 'Official channel'],
    ['Slidin -Choreography Video-', 'HANA official'],
  ]) assert.equal(isIdolMusic(title, channel), true, title);

  for (const [title, channel] of [
    ['What I Want To Hear From You', 'PATEKO - Topic'],
    ['Think Twice', 'Acoustic Artist'],
    ['아이들 노래', 'Independent - Topic'],
    ['新しい曲', 'LiSA - Topic'],
  ]) assert.equal(isIdolMusic(title, channel), false, title);
});

test('fills chart picks from lower ranks when the highest entries are idols', () => {
  const video = (index, title, channelTitle) => ({
    id: String(index).padStart(11, '0'),
    snippet: {
      title, channelTitle, categoryId: '10', liveBroadcastContent: 'none',
      thumbnails: { high: { url: 'https://i.ytimg.com/vi/example/hqdefault.jpg' } },
    },
    contentDetails: { duration: 'PT3M' },
  });
  const remaining = Array.from({ length: 6 }, (_, i) => video(i + 3, `Song ${i}`, 'Indie act'));
  const picks = selectMusicVideos([
    video(1, 'Love is Blind (Feat. Jung Kook of BTS)', 'CODE KUNST - Topic'),
    video(2, 'GiiiRIP', 'BIGBANG - Topic'),
    ...remaining,
  ], 'KR');
  assert.deepEqual(picks.map(pick => pick.title), remaining.map(item => item.snippet.title));
});

test('rotates seven songs across Korean midnight and fills with repeats only when required', async ({ mock }) => {
  let row = null;
  let handler;
  let chartIds = Array.from({ length: 14 }, (_, i) => i + 1);
  let requests = 0;
  let genreTags = new Map();
  const fakeDb = {
    auth: { getUser: async () => ({ data: { user: { id: 'test-user' } }, error: null }) },
    from(table) {
      assert.equal(table, 'music_recommendation_cache');
      return {
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row, error: null }) }) }),
        upsert: async value => { row = value; return { error: null }; },
      };
    },
  };
  const fakeModule = 'data:text/javascript,export const createClient = () => globalThis.__testMusicDb;';
  const hook = registerHooks({
    resolve(specifier, context, nextResolve) {
      return specifier === 'npm:@supabase/supabase-js@2'
        ? { url: fakeModule, shortCircuit: true }
        : nextResolve(specifier, context);
    },
  });
  const testClock = mock.timers;
  testClock.enable({ apis: ['Date'], now: new Date('2026-12-06T14:59:59Z') });
  globalThis.__testMusicDb = fakeDb;
  globalThis.Deno = { env: { get: () => 'fixture' }, serve: next => { handler = next; } };
  mock.method(globalThis, 'fetch', async input => {
    assert.equal(new URL(input).hostname, 'www.googleapis.com');
    const url = new URL(input);
    if (url.pathname.endsWith('/search') || url.searchParams.has('id')) return Response.json({ items: [] });
    requests++;
    return Response.json({ items: chartIds.map(id => ({
      id: String(id).padStart(11, '0'),
      snippet: {
        title: `Song ${id}`, channelTitle: 'Indie artist - Topic', categoryId: '10', liveBroadcastContent: 'none', tags: genreTags.get(id),
        thumbnails: { high: { url: 'https://i.ytimg.com/example.jpg' } },
      },
      topicDetails: { topicCategories: genreTags.get(id)?.some(tag => tag === 'Jazz' || tag === '재즈')
        ? ['https://en.wikipedia.org/wiki/Jazz'] : [] },
      contentDetails: { duration: 'PT3M' },
    })) });
  });
  async function read(count, locale = 'ko') {
    const response = await handler(new Request('https://example.test/music-recommendations', {
      method: 'POST', headers: { authorization: 'Bearer fixture' }, body: JSON.stringify({ locale, count }),
    }));
    assert.equal(response.status, 200);
    return response.json();
  }
  const titles = chart => chart.picks.map(pick => pick.title);
  try {
    await import('../functions/music-recommendations/index.ts');
    const before = await read(7);
    assert.equal(before.policyVersion, 7);
    assert.equal(before.picks.length, 7);
    assert.deepEqual(await read(7), before);
    assert.deepEqual(titles(await read()), titles(before).slice(0, 5));
    assert.equal(requests, 1);
    testClock.setTime(Date.parse('2026-12-06T15:00:01Z'));
    const after = await read(7);
    assert.equal(after.picks.length, 7);
    assert.equal(after.picks.filter(pick => titles(before).includes(pick.title)).length, 0);
    assert.equal(requests, 2);
    assert.deepEqual(await read(7), after);

    chartIds = [8, 9, 10, 21, 22, 23, 24, 24];
    testClock.setTime(Date.parse('2026-12-07T15:00:01Z'));
    const limited = await read(7);
    assert.deepEqual(titles(limited), [21, 22, 23, 24, 8, 9, 10].map(id => `Song ${id}`));
    assert.equal(new Set(limited.picks.map(pick => pick.id)).size, 7);
    assert.equal(requests, 3);

    genreTags = new Map([[1, ['New age']], [2, ['Jazz']], [8, ['뉴에이지']], [9, ['재즈']]]);
    for (const [locale, midnight] of [
      ['ko', '2026-12-06T15:00:00Z'],
      ['ja', '2026-12-06T15:00:00Z'],
      ['zh-TW', '2026-12-06T16:00:00Z'],
      ['en', '2026-12-07T05:00:00Z'],
    ]) {
      row = null;
      chartIds = Array.from({ length: 14 }, (_, i) => i + 1);
      testClock.setTime(Date.parse(midnight) - 1000);
      const previousDay = await read(7, locale);
      testClock.setTime(Date.parse(midnight) + 1000);
      const nextDay = await read(7, locale);
      for (const genre of ['new-age', 'jazz']) {
        const previous = previousDay.picks.filter(pick => pick.genre === genre);
        const next = nextDay.picks.filter(pick => pick.genre === genre);
        assert.equal(previous.length, 1, `${locale}/${genre}/previous`);
        assert.equal(next.length, 1, `${locale}/${genre}/next`);
        assert.notEqual(previous[0].id, next[0].id, `${locale}/${genre}/same song`);
      }
    }
  } finally {
    hook.deregister();
    delete globalThis.Deno;
    delete globalThis.__testMusicDb;
  }
});

test('fills New Age and jazz from genre search while preserving seven distinct songs', async ({ mock }) => {
  function video(index, title = `Song ${index}`, tags = [], topics = []) {
    return {
      id: String(index).padStart(11, '0'),
      snippet: {
        title, tags, channelTitle: 'Artist - Topic', categoryId: '10', liveBroadcastContent: 'none',
        thumbnails: { high: { url: 'https://i.ytimg.com/cover.jpg' } },
      },
      topicDetails: { topicCategories: topics },
      contentDetails: { duration: 'PT4M' },
    };
  }
  const newAge = video(21, 'Quiet evening', ['뉴에이지']);
  const jazz = video(22, 'Blue afternoon', [], ['https://en.wikipedia.org/wiki/Jazz']);
  const lengthyJazz = { ...video(23, 'Jazz radio'), contentDetails: { duration: 'PT1H' } };
  const jazzTopic = ['https://en.wikipedia.org/wiki/Jazz'];
  const mislabeled = { ...video(24, "Cristofori's Dream (Remastered)", ['jazz'], jazzTopic), id: 'hm8y6kzXwEU' };
  const tagsOnly = video(25, 'Quiet improvisation', ['piano jazz']);
  const duel = video(26, 'ジャズピアノ対決', [], jazzTopic);
  const extraJazz = video(27, 'Jazz standard', [], jazzTopic);
  const jazzBackup = { ...video(28, 'Take Five'), id: '-DHuW1h1wHw' };
  const moreNewAge = video(29, 'New Age original');
  const chart = Array.from({ length: 9 }, (_, i) => video(i + 1));
  assert.deepEqual(selectMusicVideos([mislabeled, tagsOnly, duel], 'US').map(pick => [pick.id, pick.genre]), [
    [mislabeled.id, 'new-age'],
  ]);
  const verifiedBackup = selectMusicVideos([jazzBackup], 'US')[0];
  assert.equal(rotateMusicCandidates([verifiedBackup, ...selectMusicVideos(chart, 'US')], [verifiedBackup], 7)[0].id, jazzBackup.id);
  mock.method(globalThis, 'fetch', async input => {
    const url = new URL(input);
    if (url.pathname.endsWith('/search')) {
      assert.equal(url.searchParams.get('regionCode'), 'KR');
      const items = url.searchParams.has('topicId') ? [jazz, lengthyJazz, duel, tagsOnly, extraJazz] : [newAge, moreNewAge];
      return Response.json({ items: items.map(item => ({ id: { videoId: item.id } })) });
    }
    const items = url.searchParams.has('id')
      ? [jazzBackup, extraJazz, moreNewAge, mislabeled, newAge, jazz, lengthyJazz, duel, tagsOnly]
        .filter(item => url.searchParams.get('id').split(',').includes(item.id))
      : chart;
    return Response.json({ items });
  });
  const candidates = await fetchMusicCandidates('fixture', 'KR', new Set());
  assert.equal(candidates.length, 15);
  const today = rotateMusicCandidates(candidates, [], 7).slice(0, 7);
  assert.deepEqual(today.slice(0, 2).map(pick => pick.genre), ['new-age', 'jazz']);
  assert.deepEqual(today.map(pick => pick.genre).filter(Boolean), ['new-age', 'jazz']);
  assert.deepEqual(today.slice(0, 2).map(pick => pick.id), [newAge.id, jazz.id]);
  assert.equal(new Set(today.map(pick => pick.id)).size, 7);
  const tomorrow = rotateMusicCandidates(candidates, today, 7).slice(0, 7);
  assert.deepEqual(tomorrow.slice(0, 2).map(pick => pick.id), [moreNewAge.id, extraJazz.id]);
  assert.equal(tomorrow.slice(0, 4).some(pick => today.some(prior => prior.id === pick.id)), false);
});
