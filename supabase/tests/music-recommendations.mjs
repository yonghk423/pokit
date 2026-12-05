import assert from 'node:assert/strict';
import { test } from 'node:test';
import { selectMusicVideos } from '../functions/music-recommendations/catalog.ts';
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
  assert.deepEqual(picks.map(pick => pick.title), remaining.slice(0, 5).map(item => item.snippet.title));
});
