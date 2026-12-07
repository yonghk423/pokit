import { googleFoodLink } from './googleFoodLink';
import { naverFoodLink } from './naverFoodLink';
import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';
import { getAppLocale } from '@shared/lib/i18n/model/localeStore';
import { clearCachedDailyRecommendation } from './cache';
import { requestDailyRecommendation, requestNeighborhoodFood } from './requestDailyRecommendation';

const mockInvoke = jest.fn();
jest.mock('@shared/lib/supabase/heroAiAuth', () => ({
  getHeroAiAccessToken: async () => 'token',
  getHeroAiAuthClient: () => ({ functions: { invoke: mockInvoke } }),
}));
jest.mock('./localInputs', () => ({ localCalendarEntries: async () => [] }));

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
    expect(await requestDailyRecommendation(undefined, '', { day })).toMatchObject({ recommendations: [pick] });
    expect(mockInvoke).toHaveBeenCalledTimes(1);
  } finally {
    clearCachedDailyRecommendation();
  }
});

it('treats a generation conflict on the first uncached request as pending', async () => {
  clearCachedDailyRecommendation();
  const day = getLocalDateKey();
  mockInvoke.mockResolvedValueOnce({ data: null, error: { context: { status: 409 } } });
  await expect(requestDailyRecommendation(undefined, '', { day })).resolves.toEqual({ day, status: 'pending' });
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
  expect(naverFoodLink(pick, 'ko')).toBeNull();
  expect(googleFoodLink(pick, 'ko')?.url).toContain('www.google.com/maps/');
});
