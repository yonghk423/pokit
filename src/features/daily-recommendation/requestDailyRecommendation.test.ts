import { venuePickUrl } from '../../../supabase/functions/daily-recommendation/venueSearch';
import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';
import { libraryBooksKey } from '@entities/day-plan/lib/libraryBooks';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { getAppLocale } from '@shared/lib/i18n/model/localeStore';
import { clearCachedDailyRecommendation, saveCachedDailyRecommendation } from './cache';
import { requestDailyRecommendation, requestNeighborhoodFood } from './requestDailyRecommendation';

const mockInvoke = jest.fn();
jest.mock('@shared/lib/supabase/heroAiAuth', () => ({
  getHeroAiAccessToken: async () => 'token',
  getHeroAiAuthClient: () => ({ functions: { invoke: mockInvoke } }),
}));

it('shares generation across simultaneous launch and sheet requests and reuses the saved response', async () => {
  clearCachedDailyRecommendation();
  const day = getLocalDateKey();
  const pick = { category: 'daily_prompt', name: 'A quiet moment', reason: 'Write about today.', url: null };
  mockInvoke.mockResolvedValue({ data: { day, locale: getAppLocale(), recommendations: [pick] } });
  try {
    const results = await Promise.all([
      requestDailyRecommendation(undefined, '', { day, background: true }),
      requestDailyRecommendation(undefined, '', { day }),
    ]);
    expect(results[0]).toEqual(results[1]);
    expect(mockInvoke.mock.calls[0][1].body.events).toEqual([]);
    expect(await requestDailyRecommendation(undefined, '', { day })).toMatchObject({ recommendations: [pick] });
    expect(mockInvoke).toHaveBeenCalledTimes(1);
  } finally {
    clearCachedDailyRecommendation();
  }
});

it('does not send the untouched starter book as a reading preference', async () => {
  clearCachedDailyRecommendation();
  const day = getLocalDateKey();
  localStorageClient.setJson(libraryBooksKey, [
    { id: 'sample', tutorial: true, title: 'The Little Prince' },
    { id: 'read', title: 'My book', reading: { status: 'done', days: {} }, completedAt: 100 },
  ]);
  try {
    mockInvoke.mockResolvedValueOnce({ data: { day, locale: getAppLocale(), recommendations: [] } });
    await requestDailyRecommendation(undefined, '', { day });
    expect(mockInvoke.mock.calls.at(-1)![1].body.finishedShelf.books).toEqual([expect.objectContaining({ id: 'read' })]);
  } finally {
    localStorageClient.removeItem(libraryBooksKey);
    clearCachedDailyRecommendation();
  }
});

it('treats a generation conflict on the first uncached request as pending', async () => {
  clearCachedDailyRecommendation();
  const day = getLocalDateKey();
  mockInvoke.mockResolvedValueOnce({ data: null, error: { context: { status: 409 } } });
  await expect(requestDailyRecommendation(undefined, '', { day })).resolves.toEqual({ day, status: 'pending' });
});

it.each(['new response', 'existing cache'])('cleans book description markup from a %s and keeps its chart rank', async source => {
  clearCachedDailyRecommendation();
  const day = getLocalDateKey();
  const pick = {
    category: 'season_book' as const, name: '독서의 기술', author: '작가',
    url: 'https://www.yes24.com/product/goods/192555379',
    reason: '<b>&ldquo;더 이상 독서는 취미가 아니다.&rdquo;</b><br>&lt;b&gt;*** 올해의 작가상 ***&lt;/b&gt; <b',
    bookChartPosition: { field: '에세이', rank: 16 },
  };
  if (source === 'existing cache') saveCachedDailyRecommendation(day, [pick], '');
  else mockInvoke.mockResolvedValueOnce({ data: { day, locale: getAppLocale(), recommendations: [pick] } });
  try {
    await expect(requestDailyRecommendation(undefined, '', { day })).resolves.toMatchObject({
      recommendations: [{ ...pick, reason: '“더 이상 독서는 취미가 아니다.” 올해의 작가상' }],
    });
  } finally {
    clearCachedDailyRecommendation();
  }
});

it.each([
  ['도쿄 시부야구 진난', '東京 渋谷区'],
  ['도쿄 신주쿠구 신주쿠', '東京 新宿区'],
  ['타이베이시 신이구 Xicun', '台北市 信義區'],
  ['NY 뉴욕 맨해튼 10010', 'New York Manhattan 10010'],
  ['NY 뉴욕 맨해튼', 'New York Manhattan'],
  ['서울특별시 수송동', '서울특별시 수송동'],
])('requests neighborhood food for the address used by local listings in %s', async (area, expected) => {
  mockInvoke.mockResolvedValueOnce({ data: { area: expected, recommendations: [] } });
  await expect(requestNeighborhoodFood(area)).resolves.toEqual([]);
  expect(mockInvoke).toHaveBeenLastCalledWith('daily-recommendation', expect.objectContaining({
    body: expect.objectContaining({ nearbyArea: expected }),
  }));
});

it('keeps a Korean-localized Taipei ward out of the Naver map route', () => {
  const pick = {
    category: 'cafe' as const, name: 'Cafe', nearbyArea: '타이베이시 신이구 Xicun',
    reason: '', url: 'https://example.com/cafe',
  };
  expect(venuePickUrl(pick)).toBe('https://www.google.com/search?q=Cafe');
});

it.each(['restaurant', 'cafe', 'work_place', 'nearby_place', 'friend_meal', 'anniversary'])(
  'uses Naver Search for a domestic %s even with a specific listing', category => {
    const name = '밍글 건대화양점';
    const url = 'https://m.place.naver.com/restaurant/123/home';
    expect(venuePickUrl({ category, name, nearbyArea: '서울 광진구', url }))
      .toBe('https://m.search.naver.com/search.naver?query=' + encodeURIComponent(name));
  });

it.each([
  ['https://www.diningcode.com/profile.php?rid=abcd', '파리바게뜨 성수점', 'm.search.naver.com'],
  ['https://www.openstreetmap.org/node/12', '도쿄역', 'www.google.com'],
  ['https://www.google.com/maps/place/Example', '서울 강남구', 'm.search.naver.com'],
  ['https://www.diningcode.com/profile.php?rid=abcd', '뉴욕시', 'www.google.com'],
  ['https://tabelog.com/tokyo/A1301/A130101/12345678/', '', 'www.google.com'],
])('chooses the search service for %s in %s', (url, nearbyArea, host) => {
  const result = venuePickUrl({ category:'nearby_place', name:'Coffee & Tea', url, nearbyArea });
  expect(new URL(result!).hostname).toBe(host);
});

it('leaves non-venue and invalid links out of place searches', () => {
  const place = { category:'restaurant', name:'Tea', nearbyArea:'서울', url:'https://example.com/tea' };
  expect(venuePickUrl({ ...place, category:'birthday' })).toBeNull();
  expect(venuePickUrl({ ...place, url:'http://example.com' })).toBeNull();
});
