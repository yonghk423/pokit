import { randomUUID } from 'node:crypto';
import { uuid } from 'expo-modules-core';
import { saveCanvasEvents } from '@pages/day-plan/model/heroCanvasEvents';
import { localStorageClient as storage } from '@shared/lib/storage/localStorageClient';
import { assistantLocationChoiceKey } from './cache';
import { fetchRecommendationCacheRevision } from './cachePolicy';
import { linkedCalendarEntries } from './localInputs';
import { readNearbyArea } from './nearbyArea';
import { refreshPlansOnEntry } from './planRefresh';

jest.mock('./cachePolicy', () => ({ fetchRecommendationCacheRevision: jest.fn() }));
jest.mock('./localInputs', () => ({ linkedCalendarEntries: jest.fn() }));
jest.mock('./nearbyArea', () => ({ readNearbyArea: jest.fn() }));
const mockInvoke = jest.fn();
jest.mock('@shared/lib/i18n/model/localeStore', () => ({ getAppLocale: () => 'ko' }));
jest.mock('@shared/lib/supabase/heroAiAuth', () => ({
  getHeroAiAccessToken: async () => 'test',
  getHeroAiAuthClient: () => ({ functions: { invoke: mockInvoke } }),
}));
const date = '2026-12-10';
const now = new Date(2026, 11, 10, 10);
const key = 'pokit:assistant:plan-cards:v2:4:ko';
const card = { items: [{ field: 'next_step', name: '회의 안건 정리', detail: '', url: null }], question: '' };
beforeEach(() => {
  jest.mocked(fetchRecommendationCacheRevision).mockResolvedValue(4);
  storage.setJson('pokit:assistant:plan-card-policy:v2', 4);
  jest.spyOn(uuid, 'v4').mockImplementation(randomUUID);
  mockInvoke.mockReset();
  jest.mocked(linkedCalendarEntries).mockResolvedValue([]);
  jest.mocked(readNearbyArea).mockReset();
  storage.removeItem(key);
  storage.setJson(assistantLocationChoiceKey, false);
  saveCanvasEvents(date, []);
});
afterEach(() => {
  saveCanvasEvents(date, []);
  storage.removeItem(key);
  storage.removeItem(assistantLocationChoiceKey);
});

it('claims every event exactly once across foreground and sheet entry, late location and the next day', async () => {
  saveCanvasEvents(date, [{ id: 'a', title: '시내 서점에서 책 수령' }, { id: 'b', title: '공연 예매 취소' }]);
  const linked = { id: 'calendar-c', date, title: '해외 출장', time: '18:00', location: '김포공항', savedUrl: 'https://air.example.com/ticket' };
  jest.mocked(linkedCalendarEntries).mockResolvedValue([linked, linked]);
  mockInvoke.mockResolvedValue({ data: { plans: [card] } });
  await Promise.all([refreshPlansOnEntry(now), refreshPlansOnEntry(now)]);
  storage.setJson(assistantLocationChoiceKey, true);
  jest.mocked(readNearbyArea).mockResolvedValue('서울 용산구');
  await refreshPlansOnEntry(new Date(2026, 11, 11));
  expect(mockInvoke).toHaveBeenCalledTimes(3);
  expect(readNearbyArea).not.toHaveBeenCalled();
  expect(mockInvoke.mock.calls.map(([, request]) => request.body.events[0].title)).toEqual(['시내 서점에서 책 수령', '공연 예매 취소', '해외 출장']);
  expect(mockInvoke.mock.calls[2][1].body.events[0]).toMatchObject({ savedUrl: linked.savedUrl, location: linked.location });
  expect(Object.keys(storage.getJson(key)!)).toHaveLength(3);
});

it('persists a failed attempt and permits only an explicit retry or changed event', async () => {
  saveCanvasEvents(date, [{ id: 'a', title: '첫 일정' }]);
  mockInvoke.mockRejectedValueOnce(Error('timeout')).mockResolvedValue({ data: { plans: [card] } });
  await Promise.all([refreshPlansOnEntry(now), refreshPlansOnEntry(now)]);
  await refreshPlansOnEntry(now);
  expect(mockInvoke).toHaveBeenCalledTimes(1);
  await Promise.all([refreshPlansOnEntry(now, {id: 'a'}), refreshPlansOnEntry(now, {id: 'a'})]);
  expect(mockInvoke).toHaveBeenCalledTimes(2);
  expect(mockInvoke.mock.calls[0][1].body.requestId).not.toBe(mockInvoke.mock.calls[1][1].body.requestId);
  expect(storage.getJson(key)).toMatchObject({ a: { card } });
  saveCanvasEvents(date, [{ id: 'a', title: '날짜 대신 장소 변경' }]);
  await refreshPlansOnEntry(now);
  expect(mockInvoke).toHaveBeenCalledTimes(3);
});

it('only requests the selected event after the user supplies a missing detail', async () => {
  saveCanvasEvents(date, [{ id: 'a', title: '중앙역에서 미팅' }, { id: 'b', title: '등산' }]);
  mockInvoke.mockResolvedValueOnce({ data: { plans: [{ question: '어느 지역인가요?', items: [] }] } })
    .mockResolvedValueOnce({ data: { plans: [card] } });
  await refreshPlansOnEntry(now);
  await refreshPlansOnEntry(now, { id: 'a', clarification: '안산 중앙역' });
  await refreshPlansOnEntry(now);
  expect(mockInvoke).toHaveBeenCalledTimes(3);
  expect(mockInvoke.mock.calls[2][1].body.events).toEqual([{ date, time: '', title: '중앙역에서 미팅', clarification: '안산 중앙역' }]);
});

it('retains a visible linked event across a calendar read failure and never submits it twice', async () => {
  const linked = { id: 'meeting', date, time: '19:00', title: '미팅', location: '종로' };
  jest.mocked(linkedCalendarEntries).mockRejectedValue(Error('unavailable'));
  mockInvoke.mockResolvedValue({ data: { plans: [card] } });
  await refreshPlansOnEntry(now, undefined, [linked]);
  await refreshPlansOnEntry(now);
  await refreshPlansOnEntry(now, undefined, [linked]);
  expect(mockInvoke).toHaveBeenCalledTimes(1);
  expect(storage.getJson(key)).toMatchObject({ meeting: { card } });
});

it('replaces a previously generated v1 card once without removing its calendar event', async () => {
  const id = 'upgrade';
  const title = '망원에서 원고 편집 후 저녁';
  const oldKey = 'pokit:assistant:plan-cards:v1:ko';
  storage.setJson(oldKey, { [id]: { signature: JSON.stringify([date, title, '', '', '']), date, card } });
  storage.removeItem('pokit:assistant:plan-card-policy:v2');
  saveCanvasEvents(date, [{ id, title }]);
  const updated = { question: '', items: [
    { field: 'workspace', name: '작업 카페', detail: '넓은 테이블', url: 'https://example.org/cafe' },
    { field: 'meal', name: '근처 식당', detail: '도보 5분', url: 'https://example.org/meal' },
  ] };
  mockInvoke.mockResolvedValue({ data: { plans: [updated] } });
  try {
    await Promise.all([refreshPlansOnEntry(now), refreshPlansOnEntry(now)]);
    await refreshPlansOnEntry(now);
    expect(mockInvoke).toHaveBeenCalledTimes(1);
    expect(storage.getJson(key)).toMatchObject({ [id]: { card: updated } });
  } finally {
    storage.removeItem(oldKey);
  }
});

it('uses a newly available consented area once for a card that lacked a destination', async () => {
  saveCanvasEvents(date, [{ id: 'local', title: '면접 준비 작업' }]);
  mockInvoke.mockResolvedValueOnce({ data: { plans: [{ question: '', items: [], needsArea: true }] } })
    .mockResolvedValueOnce({ data: { plans: [card] } });
  await refreshPlansOnEntry(now);
  storage.setJson(assistantLocationChoiceKey, true);
  jest.mocked(readNearbyArea).mockResolvedValue('서울 마포구');
  await Promise.all([refreshPlansOnEntry(now), refreshPlansOnEntry(now)]);
  await refreshPlansOnEntry(now);
  expect(mockInvoke.mock.calls.map(([, request]) => request.body.nearbyArea)).toEqual(['', '서울 마포구']);
});

it('replaces the old movie card once when the server revision changes while the app is running', async () => {
  const updatedKey = 'pokit:assistant:plan-cards:v2:5:ko';
  saveCanvasEvents(date, [{ id: 'movie', title: '영화보기' }]);
  const previous = { question: '', items: [{ field: 'meal', name: '식당' }] };
  const current = { question: '', items: [{ field: 'screening', name: 'CGV 회차' }] };
  mockInvoke.mockResolvedValueOnce({ data: { plans: [previous] } })
    .mockResolvedValueOnce({ data: { plans: [current] } });
  try {
    await refreshPlansOnEntry(now);
    expect(storage.getJson(key)).toMatchObject({ movie: { card: previous } });
    jest.mocked(fetchRecommendationCacheRevision).mockResolvedValue(5);
    await Promise.all([refreshPlansOnEntry(now), refreshPlansOnEntry(now)]);
    await refreshPlansOnEntry(now);
    expect(storage.getJson(updatedKey)).toMatchObject({ movie: { card: current } });
    expect(mockInvoke).toHaveBeenCalledTimes(2);
  } finally {
    storage.removeItem(updatedKey);
  }
});
