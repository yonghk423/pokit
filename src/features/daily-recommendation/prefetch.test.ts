import { createElement } from 'react';
import { AppState } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { refreshPlansOnEntry } from './planRefresh';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import {
  assistantLocationChoiceKey,
  clearCachedDailyRecommendation,
  currentRecommendationCacheVersion,
  saveCachedDailyRecommendation,
  readCachedDailyRecommendation,
} from './cache';
import { fetchRecommendationCacheRevision } from './cachePolicy';
import { readNearbyArea } from './nearbyArea';
import {
  prefetchDailyRecommendation,
  resetPrefetchState,
  useDailyRecommendationPrefetch,
} from './prefetch';
import { ensureDefaultReminder, readReminder, refreshReminder } from './reminder';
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
  expect(ensureDefaultReminder).toHaveBeenCalledWith({ requestIfUndecided: false });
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

it('updates once per local date across repeated launches, independently of reminders', async () => {
  const now = new Date(2026, 11, 4, 2);
  jest.useFakeTimers().setSystemTime(now);
  localStorageClient.setJson(assistantLocationChoiceKey, false);
  jest.mocked(readReminder).mockResolvedValue({ enabled: false, blocked: false, time: '08:00' });
  jest.mocked(requestDailyRecommendation).mockImplementation(async (_events, _area, options) => {
    const day = options!.day!;
    saveCachedDailyRecommendation(day, [], '', 'ko');
    return { day, recommendations: [], recommendation: null };
  });
  await Promise.all([prefetchDailyRecommendation(now), prefetchDailyRecommendation(now)]);
  resetPrefetchState();
  await prefetchDailyRecommendation(now);
  expect(requestDailyRecommendation).toHaveBeenCalledTimes(1);
  expect(requestDailyRecommendation).toHaveBeenCalledWith(undefined, '', { day: '2026-12-04', background: true });
  const next = new Date(2026, 11, 5, 0, 1);
  jest.setSystemTime(next);
  await prefetchDailyRecommendation(next);
  expect(requestDailyRecommendation).toHaveBeenCalledTimes(2);
  expect(requestDailyRecommendation).toHaveBeenLastCalledWith(undefined, '', { day: '2026-12-05', background: true });
});

it('checks plans and first-time reminder permission on active entry without rescheduling new alarms', async () => {
  const subscribe = jest.spyOn(AppState, 'addEventListener');
  const previousState = AppState.currentState;
  function Root() {
    useDailyRecommendationPrefetch(true);
    return null;
  }
  let tree!: ReactTestRenderer;
  try {
    AppState.currentState = 'active';
    jest.mocked(ensureDefaultReminder).mockResolvedValueOnce(true);
    await act(async () => { tree = create(createElement(Root)); });
    expect(refreshPlansOnEntry).toHaveBeenCalledTimes(1);
    expect(ensureDefaultReminder).toHaveBeenCalledWith({ requestIfUndecided: true });
    await act(async () => {
      for (const [type, listener] of subscribe.mock.calls) if (type === 'change') listener('active');
    });
    expect(refreshPlansOnEntry).toHaveBeenCalledTimes(2);
    expect(ensureDefaultReminder).toHaveBeenCalledTimes(2);
    expect(refreshReminder).not.toHaveBeenCalled();
  } finally {
    AppState.currentState = previousState;
    act(() => tree?.unmount());
    subscribe.mockRestore();
  }
});

it('expires Sunday recommendations across languages on Monday and rejects late Sunday results', () => {
  jest.useFakeTimers().setSystemTime(new Date(2027, 0, 3, 23, 59));
  saveCachedDailyRecommendation('2027-01-03', [], '', 'en');
  saveCachedDailyRecommendation('2027-01-03', [], '', 'ko');
  expect(readCachedDailyRecommendation('2027-01-03', 'en')).toBeTruthy();
  jest.setSystemTime(new Date(2027, 0, 4));
  expect(readCachedDailyRecommendation('2027-01-03', 'en')).toBeNull();
  expect(readCachedDailyRecommendation('2027-01-03', 'ko')).toBeNull();
  expect(saveCachedDailyRecommendation('2027-01-03', [], '', 'ko')).toBe(false);
  expect(saveCachedDailyRecommendation('2027-01-04', [], '', 'ko')).toBe(true);
});
