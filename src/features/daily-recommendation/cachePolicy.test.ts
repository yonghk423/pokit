import { getHeroAiAccessToken, getHeroAiAuthClient } from '@shared/lib/supabase/heroAiAuth';
import { fetchRecommendationCacheRevision } from './cachePolicy';

jest.mock('@shared/lib/supabase/heroAiAuth', () => ({
  getHeroAiAccessToken: jest.fn().mockResolvedValue('session'),
  getHeroAiAuthClient: jest.fn(),
}));

it('shares the policy lookup on concurrent entries and retries after an error', async () => {
  const single = jest.fn()
    .mockResolvedValueOnce({ data: null, error: Error('offline') })
    .mockResolvedValueOnce({ data: { revision: 3 }, error: null });
  const query = { select: jest.fn().mockReturnThis(), eq: jest.fn().mockReturnThis(), abortSignal: jest.fn().mockReturnThis(), single };
  const from = jest.fn().mockReturnValue(query);
  jest.mocked(getHeroAiAuthClient).mockReturnValue({ from } as unknown as ReturnType<typeof getHeroAiAuthClient>);
  const first = fetchRecommendationCacheRevision();
  expect(fetchRecommendationCacheRevision()).toBe(first);
  await expect(first).rejects.toThrow('recommendation_policy_unavailable');
  await expect(fetchRecommendationCacheRevision()).resolves.toBe(3);
  expect(getHeroAiAccessToken).toHaveBeenCalledTimes(2);
  expect(from).toHaveBeenCalledWith('recommendation_cache_policy');
  expect(single).toHaveBeenCalledTimes(2);
});
