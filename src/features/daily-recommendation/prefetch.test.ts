import { createElement } from 'react';
import { AppState } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { refreshPlansOnEntry } from './planRefresh';
import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import {
  assistantLocationChoiceKey,
  clearCachedDailyRecommendation,
  currentRecommendationCacheVersion,
  readCachedDailyRecommendation,
  saveCachedDailyRecommendation,
  subscribeDailyRecommendationCache,
} from './cache';
import { fetchRecommendationCacheRevision } from './cachePolicy';
import { readNearbyArea } from './nearbyArea';
import {
  prefetchDailyRecommendation,
  resetPrefetchState,
  useDailyRecommendationPrefetch,
} from './prefetch';
import { readReminder, refreshReminder } from './reminder';
import { requestDailyRecommendation } from './requestDailyRecommendation';

jest.mock('./planRefresh', () => ({ refreshPlansOnEntry: jest.fn().mockResolvedValue(undefined) }));
jest.mock('./nearbyArea', () => ({ readNearbyArea: jest.fn() }));
jest.mock('./cachePolicy', () => ({ fetchRecommendationCacheRevision: jest.fn() }));
jest.mock('./exhibitions', () => ({ prefetchExhibitions: jest.fn(), readExhibitionRegion: () => '' }));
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
  jest.mocked(fetchRecommendationCacheRevision).mockResolvedValue(1);
});

afterEach(() => {
  resetPrefetchState();
  jest.useRealTimers();
});

it('skips prefetch when consent is unset or cache already exists', async () => {
  const now = new Date(2026, 10, 30, 14, 0, 0);
  jest.useFakeTimers().setSystemTime(now);
  await prefetchDailyRecommendation(now);
  expect(requestDailyRecommendation).not.toHaveBeenCalled();
  expect(fetchRecommendationCacheRevision).not.toHaveBeenCalled();

  localStorageClient.setJson(assistantLocationChoiceKey, false);
  for (const day of ['2026-11-30', '2026-12-01']) saveCachedDailyRecommendation(day, [
    { category: 'birthday', event: { date: '2026-12-01', title: '생일' }, name: '차', reason: '향이 좋아요.', url: 'https://smartstore.naver.com/tea/products/1' },
  ], '', 'ko', currentRecommendationCacheVersion, '', 1);
  await prefetchDailyRecommendation(now);
  expect(requestDailyRecommendation).not.toHaveBeenCalled();
  expect(refreshReminder).toHaveBeenCalledWith();
  await prefetchDailyRecommendation(now);
  expect(refreshReminder).toHaveBeenCalledTimes(1);
});

it('prefetches both days and retries only the pending day', async () => {
  jest.useFakeTimers();
  const now = new Date(2026, 10, 30, 14, 0, 0);
  localStorageClient.setJson(assistantLocationChoiceKey, true);
  jest.mocked(requestDailyRecommendation)
    .mockResolvedValueOnce({ day: getLocalDateKey(now), recommendation: null, recommendations: [] })
    .mockResolvedValueOnce({ day: '2026-12-01', status: 'pending' })
    .mockResolvedValueOnce({ day: '2026-12-01', recommendation: null, recommendations: [] });

  await prefetchDailyRecommendation(now);
  expect(readNearbyArea).not.toHaveBeenCalled();
  expect(requestDailyRecommendation).toHaveBeenCalledWith(undefined, '', {
    day: '2026-12-01',
    background: true,
  });

  await jest.advanceTimersByTimeAsync(10_000);
  expect(requestDailyRecommendation).toHaveBeenCalledTimes(3);
  await jest.advanceTimersByTimeAsync(30_000);
  expect(requestDailyRecommendation).toHaveBeenCalledTimes(3);
});

it.each([{ enabled: false, blocked: false }, { enabled: true, blocked: true }])(
  'prefetches both days without syncing an unavailable reminder (%o)', async settings => {
    const now = new Date(2026, 10, 30, 14);
    const day = getLocalDateKey(now);
    localStorageClient.setJson(assistantLocationChoiceKey, false);
    jest.mocked(readReminder).mockResolvedValue({ ...settings, time: '08:00' });
    jest.mocked(requestDailyRecommendation).mockResolvedValue({ day, recommendation: null, recommendations: [] });
    await prefetchDailyRecommendation(now);
    expect(requestDailyRecommendation).toHaveBeenCalledWith(undefined, '', { day, background: true });
    expect(requestDailyRecommendation).toHaveBeenCalledWith(undefined, '', { day: '2026-12-01', background: true });
    expect(readNearbyArea).not.toHaveBeenCalled();
    expect(refreshReminder).not.toHaveBeenCalled();
  },
);

it('keeps an existing list offline, refreshes both days once per new revision and ignores late writes', async () => {
  const now = new Date(2026, 11, 3, 8);
  jest.useFakeTimers().setSystemTime(now);
  localStorageClient.setJson(assistantLocationChoiceKey, false);
  jest.mocked(readReminder).mockResolvedValue({ enabled: false, blocked: false, time: '08:00' });
  const days = ['2026-12-03', '2026-12-04'];
  const oldPick = { category: 'daily_prompt' as const, name: '기존 글감', reason: '글감', url: null };
  const newPick = { ...oldPick, name: '새 글감' };
  for (const day of days) saveCachedDailyRecommendation(day, [oldPick], '', 'ko', currentRecommendationCacheVersion);
  jest.mocked(fetchRecommendationCacheRevision).mockRejectedValueOnce(Error('offline'));
  await prefetchDailyRecommendation(now);
  expect(requestDailyRecommendation).not.toHaveBeenCalled();

  jest.mocked(requestDailyRecommendation).mockImplementation(async (_events, _area, options) => ({
    day: options!.day!, status: 'pending',
  }));
  await Promise.all([prefetchDailyRecommendation(now), prefetchDailyRecommendation(now)]);
  expect(requestDailyRecommendation).toHaveBeenCalledTimes(2);
  expect(readCachedDailyRecommendation(days[0])?.recommendations).toEqual([oldPick]);

  const listener = jest.fn();
  const unsubscribe = subscribeDailyRecommendationCache(listener);
  try {
    jest.mocked(fetchRecommendationCacheRevision).mockResolvedValue(2);
    jest.mocked(requestDailyRecommendation).mockImplementation(async (_events, _area, options) => {
      const day = options!.day!;
      saveCachedDailyRecommendation(day, [newPick], '', 'ko', currentRecommendationCacheVersion, '', 2);
      return { day, recommendations: [newPick], recommendation: newPick };
    });
    await prefetchDailyRecommendation(now);
    expect(requestDailyRecommendation).toHaveBeenCalledTimes(4);
    for (const day of days) {
      expect(listener).toHaveBeenCalledWith(day, 'ko');
      expect(saveCachedDailyRecommendation(day, [oldPick], '', 'ko', currentRecommendationCacheVersion, '', 1)).toBe(false);
      expect(readCachedDailyRecommendation(day)?.recommendations).toEqual([newPick]);
    }
    await jest.advanceTimersByTimeAsync(15_000);
    await prefetchDailyRecommendation(now);
    expect(requestDailyRecommendation).toHaveBeenCalledTimes(4);
    expect(listener).toHaveBeenCalledTimes(2);
  } finally {
    unsubscribe();
  }
});

it('checks for changed plans on app launch and on returning to the foreground', async () => {
  const subscribe = jest.spyOn(AppState, 'addEventListener');
  function Root() {
    useDailyRecommendationPrefetch(true);
    return null;
  }
  let tree!: ReactTestRenderer;
  try {
    await act(async () => { tree = create(createElement(Root)); });
    expect(refreshPlansOnEntry).toHaveBeenCalledTimes(1);
    const listener = subscribe.mock.calls.find(([type]) => type === 'change')![1];
    await act(async () => { listener('active'); });
    expect(refreshPlansOnEntry).toHaveBeenCalledTimes(2);
  } finally {
    act(() => tree?.unmount());
    subscribe.mockRestore();
  }
});
