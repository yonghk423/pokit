import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';
import { getAppLocale } from '@shared/lib/i18n/model/localeStore';
import { clearCachedDailyRecommendation } from './cache';
import { requestDailyRecommendation } from './requestDailyRecommendation';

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
