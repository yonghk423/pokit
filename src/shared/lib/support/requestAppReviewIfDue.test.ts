import { requireOptionalNativeModule } from 'expo-modules-core';
import { AppState, type AppStateStatus } from 'react-native';

import { loadAppReviewPrompt, saveAppReviewPrompt } from '@shared/lib/storage/appReviewPromptStorage';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { StorageKeys } from '@shared/lib/storage/storageKeys';
import { requestAppReviewIfDue, startAppReviewChecks } from './requestAppReviewIfDue';

jest.mock('expo-modules-core', () => ({
  ...jest.requireActual('expo-modules-core'),
  requireOptionalNativeModule: jest.fn(),
}));

const opened = Date.parse('2026-12-14T14:59:00Z');
const oneDay = 24 * 60 * 60 * 1000;
const initialState = AppState.currentState;
const requestReview = jest.fn();
const isAvailableAsync = jest.fn();
let listener: ((state: AppStateStatus) => void) | undefined;

function changeState(state: AppStateStatus) {
  AppState.currentState = state;
  listener?.(state);
}

beforeEach(() => {
  jest.useFakeTimers({ now: opened });
  localStorageClient.removeItem(StorageKeys.appReviewPrompt);
  AppState.currentState = 'active';
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, onChange) => {
    listener = onChange;
    return { remove: () => { listener = undefined; } };
  });
  requestReview.mockReset().mockResolvedValue(undefined);
  isAvailableAsync.mockReset().mockResolvedValue(true);
  jest.mocked(requireOptionalNativeModule).mockReturnValue({ requestReview, isAvailableAsync });
});

afterEach(() => {
  listener = undefined;
  AppState.currentState = initialState;
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it('waits for a real background return even if the app stays open past 24 hours', async () => {
  const stop = startAppReviewChecks();
  await jest.advanceTimersByTimeAsync(60_000);
  changeState('background');
  changeState('active');
  await jest.advanceTimersByTimeAsync(oneDay - 60_000);
  changeState('inactive');
  changeState('active');
  await jest.advanceTimersByTimeAsync(0);
  expect(requestReview).not.toHaveBeenCalled();
  expect(loadAppReviewPrompt()).toEqual({ firstOpenedAt: new Date(opened).toISOString() });

  changeState('background');
  changeState('inactive');
  changeState('active');
  await jest.advanceTimersByTimeAsync(0);
  expect(requestReview).toHaveBeenCalledTimes(1);
  expect(loadAppReviewPrompt()?.requestedAt).toBe(new Date(opened + oneDay).toISOString());
  changeState('background');
  changeState('active');
  await jest.advanceTimersByTimeAsync(0);
  expect(requestReview).toHaveBeenCalledTimes(1);
  stop?.();
  expect(listener).toBeUndefined();
});

it('checks a fresh launch after 24 hours and skips immediate relaunches', async () => {
  const stop = startAppReviewChecks();
  stop?.();
  await jest.advanceTimersByTimeAsync(oneDay);
  const stopNext = startAppReviewChecks();
  await jest.advanceTimersByTimeAsync(0);
  expect(requestReview).toHaveBeenCalledTimes(1);
  stopNext?.();
  startAppReviewChecks();
  await jest.advanceTimersByTimeAsync(0);
  expect(requestReview).toHaveBeenCalledTimes(1);
});

it('renews the 30-day interval on a late relaunch and again on a background return', async () => {
  const firstOpenedAt = new Date(opened).toISOString();
  saveAppReviewPrompt({ firstOpenedAt, requestedAt: new Date(opened + oneDay).toISOString() });
  const relaunch = opened + 100 * oneDay;
  jest.setSystemTime(relaunch);
  const stop = startAppReviewChecks();
  await jest.advanceTimersByTimeAsync(0);
  expect(requestReview).toHaveBeenCalledTimes(1);
  expect(loadAppReviewPrompt()).toEqual({ firstOpenedAt, requestedAt: new Date(relaunch).toISOString() });

  const nextRequest = relaunch + 30 * oneDay;
  jest.setSystemTime(nextRequest - 1);
  changeState('background');
  changeState('active');
  await jest.advanceTimersByTimeAsync(1);
  expect(requestReview).toHaveBeenCalledTimes(1);
  changeState('background');
  changeState('active');
  await jest.advanceTimersByTimeAsync(0);
  expect(requestReview).toHaveBeenCalledTimes(2);
  expect(loadAppReviewPrompt()).toEqual({ firstOpenedAt, requestedAt: new Date(nextRequest).toISOString() });
  stop?.();
});

it('keeps the previous request time if a repeat fails and retries on the next entry', async () => {
  const record = {
    firstOpenedAt: new Date(opened - 31 * oneDay).toISOString(),
    requestedAt: new Date(opened - 30 * oneDay).toISOString(),
  };
  saveAppReviewPrompt(record);
  requestReview.mockRejectedValueOnce(new Error('No active scene'));
  const stop = startAppReviewChecks();
  await jest.advanceTimersByTimeAsync(0);
  expect(loadAppReviewPrompt()).toEqual(record);
  changeState('background');
  changeState('active');
  await jest.advanceTimersByTimeAsync(0);
  expect(requestReview).toHaveBeenCalledTimes(2);
  expect(loadAppReviewPrompt()?.requestedAt).toBe(new Date(opened).toISOString());
  stop?.();
});

it('waits for activation when launched in the background and retries an unavailable prompt on return', async () => {
  saveAppReviewPrompt({ firstOpenedAt: new Date(opened - oneDay).toISOString() });
  isAvailableAsync.mockResolvedValueOnce(false);
  changeState('background');
  startAppReviewChecks();
  expect(isAvailableAsync).not.toHaveBeenCalled();
  changeState('active');
  await jest.advanceTimersByTimeAsync(0);
  expect(loadAppReviewPrompt()?.requestedAt).toBeUndefined();
  expect(requestReview).not.toHaveBeenCalled();
  changeState('background');
  changeState('active');
  await jest.advanceTimersByTimeAsync(0);
  expect(requestReview).toHaveBeenCalledTimes(1);
});

it('defers a pending request if the user leaves before the availability check finishes', async () => {
  saveAppReviewPrompt({ firstOpenedAt: new Date(opened - oneDay).toISOString() });
  const stop = startAppReviewChecks();
  changeState('background');
  await jest.advanceTimersByTimeAsync(0);
  expect(requestReview).not.toHaveBeenCalled();
  expect(loadAppReviewPrompt()?.requestedAt).toBeUndefined();

  changeState('active');
  await jest.advanceTimersByTimeAsync(0);
  expect(requestReview).toHaveBeenCalledTimes(1);
  stop?.();
});

it('shares overlapping checks and only records a successful system request', async () => {
  saveAppReviewPrompt({ firstOpenedAt: new Date(opened - oneDay).toISOString() });
  requestReview.mockRejectedValueOnce(new Error('No active scene'));
  await Promise.all([requestAppReviewIfDue(), requestAppReviewIfDue()]);
  expect(requestReview).toHaveBeenCalledTimes(1);
  expect(loadAppReviewPrompt()?.requestedAt).toBeUndefined();
  await requestAppReviewIfDue();
  expect(requestReview).toHaveBeenCalledTimes(2);
  expect(loadAppReviewPrompt()?.requestedAt).toBeDefined();
});
