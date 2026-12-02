import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import {
  assistantLocationChoiceKey,
  clearCachedDailyRecommendation,
  currentRecommendationCacheVersion,
  kstDayKey,
  saveCachedDailyRecommendation,
} from './cache';
import { readNearbyArea } from './nearbyArea';
import {
  prefetchDailyRecommendation,
  resetPrefetchState,
  resolvePrefetchTargetDay,
} from './prefetch';
import { readReminder, refreshReminder } from './reminder';
import { requestDailyRecommendation } from './requestDailyRecommendation';

jest.mock('./nearbyArea', () => ({ readNearbyArea: jest.fn() }));
jest.mock('./reminder', () => ({
  readReminder: jest.fn(),
  refreshReminder: jest.fn().mockResolvedValue(undefined),
  ensureDefaultReminder: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('./requestDailyRecommendation', () => ({ requestDailyRecommendation: jest.fn(), cleanAssistantCopy: (value: string) => value }));

beforeEach(() => {
  jest.clearAllMocks();
  jest.useRealTimers();
  resetPrefetchState();
  clearCachedDailyRecommendation();
  localStorageClient.removeItem(assistantLocationChoiceKey);
  jest.mocked(readNearbyArea).mockResolvedValue('서울 강남구');
  jest.mocked(readReminder).mockResolvedValue({ enabled: true, blocked: false, time: '08:00' });
});

afterEach(() => {
  resetPrefetchState();
  jest.useRealTimers();
});

it('targets today before the alarm time and tomorrow once the alarm time has passed', () => {
  const before = new Date(2026, 10, 30, 7, 30, 0);
  const after = new Date(2026, 10, 30, 8, 0, 0);
  expect(resolvePrefetchTargetDay('08:00', before)).toBe(kstDayKey(before));
  expect(resolvePrefetchTargetDay('08:00', after)).toBe('2026-12-01');
});

it('skips prefetch when consent is unset or cache already exists', async () => {
  const now = new Date(2026, 10, 30, 14, 0, 0);
  await prefetchDailyRecommendation(now);
  expect(requestDailyRecommendation).not.toHaveBeenCalled();

  localStorageClient.setJson(assistantLocationChoiceKey, false);
  saveCachedDailyRecommendation('2026-12-01', [
    { category: 'birthday', event: { date: '2026-12-01', title: '생일' }, name: '차', reason: '향이 좋아요.', url: 'https://smartstore.naver.com/tea/products/1' },
  ], '', 'ko', currentRecommendationCacheVersion);
  await prefetchDailyRecommendation(now);
  expect(requestDailyRecommendation).not.toHaveBeenCalled();
  expect(refreshReminder).toHaveBeenCalledWith();
  await prefetchDailyRecommendation(now);
  expect(refreshReminder).toHaveBeenCalledTimes(1);
});

it('prefetches tomorrow in background after alarm time and follows up once pending resolves', async () => {
  jest.useFakeTimers();
  const now = new Date(2026, 10, 30, 14, 0, 0);
  localStorageClient.setJson(assistantLocationChoiceKey, true);
  jest.mocked(requestDailyRecommendation)
    .mockResolvedValueOnce({ day: '2026-12-01', status: 'pending' })
    .mockResolvedValueOnce({ day: '2026-12-01', recommendation: null, recommendations: [] });

  await prefetchDailyRecommendation(now);
  expect(readNearbyArea).not.toHaveBeenCalled();
  expect(requestDailyRecommendation).toHaveBeenCalledWith(undefined, '', {
    day: '2026-12-01',
    background: true,
  });

  await jest.advanceTimersByTimeAsync(10_000);
  expect(requestDailyRecommendation).toHaveBeenCalledTimes(2);
  await jest.advanceTimersByTimeAsync(30_000);
  expect(requestDailyRecommendation).toHaveBeenCalledTimes(2);
});

it.each([{ enabled: false, blocked: false }, { enabled: true, blocked: true }])(
  'prefetches today without syncing an unavailable reminder (%o)', async settings => {
    const now = new Date(2026, 10, 30, 14);
    const day = kstDayKey(now);
    localStorageClient.setJson(assistantLocationChoiceKey, false);
    jest.mocked(readReminder).mockResolvedValue({ ...settings, time: '08:00' });
    jest.mocked(requestDailyRecommendation).mockResolvedValue({ day, recommendation: null, recommendations: [] });
    await prefetchDailyRecommendation(now);
    expect(requestDailyRecommendation).toHaveBeenCalledWith(undefined, '', { day, background: true });
    expect(readNearbyArea).not.toHaveBeenCalled();
    expect(refreshReminder).not.toHaveBeenCalled();
  },
);
