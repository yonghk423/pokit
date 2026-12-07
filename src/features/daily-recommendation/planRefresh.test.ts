import { assistantLocationChoiceKey } from './cache';
import { appendCanvasEvent, saveCanvasEvents, readCanvasEvents } from '@pages/day-plan/model/heroCanvasEvents';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { planSignature, refreshPlansOnEntry } from './planRefresh';

jest.mock('./localInputs', () => ({ localCalendarEntries: jest.fn() }));
const mockInvoke = jest.fn();
jest.mock('@shared/lib/i18n/model/localeStore', () => ({ getAppLocale: () => 'ko' }));
jest.mock('@shared/lib/supabase/heroAiAuth', () => ({
  getHeroAiAccessToken: async () => 'test',
  getHeroAiAuthClient: () => ({ functions: { invoke: mockInvoke } }),
}));

it('only requests newly added events; cached, legacy and edited entries do not retrigger the service', async () => {
  mockInvoke.mockImplementation(async (_, { body }) => ({
    data: { plans: body.events.map(() => ({ name: '준비', reason: '준비 이유', searchQuery: '케이크 보관 방법', links: [] })) },
  }));
  const day = '2026-12-03';
  const first = { id: 'a', title: '가족 식사' };
  const second = { id: 'b', title: '케이크 픽업' };
  const key = 'pokit:assistant:event-preparations:ko';
  localStorageClient.setJson(key + ':last-search-attempt:1', new Date(2026, 11, 3, 7, 59).getTime());
  localStorageClient.setJson(key, {
    [second.id]: { signature: planSignature(day, second.title), name: '기존 준비', reason: '기존 이유', searchQuery: null },
  });
  saveCanvasEvents(day, [first, second]);
  saveCanvasEvents('2026-11-30', [{ id: 'monday', title: '주간 회의' }]);
  saveCanvasEvents('2026-12-07', [{ id: 'next-week', title: '다음 주 회의' }]);
  await refreshPlansOnEntry(new Date(2026, 11, 3, 8));
  expect(mockInvoke).not.toHaveBeenCalled();
  appendCanvasEvent(day, { title: '어머니 생신' }, 'mom');
  appendCanvasEvent(day, { title: '식사' }, 'meal');
  const nextEntry = new Date(2026, 11, 3, 8, 1);
  await Promise.all([refreshPlansOnEntry(nextEntry), refreshPlansOnEntry(nextEntry)]);
  expect(mockInvoke).toHaveBeenCalledTimes(1);
  expect(mockInvoke.mock.calls[0][1].body.events).toEqual([
    { date: day, title: '어머니 생신', time: '' }, { date: day, title: '식사', time: '' },
  ]);
  saveCanvasEvents(day, readCanvasEvents(day).map(event => ({ ...event, time: '11:00' })));
  await refreshPlansOnEntry(new Date(2026, 11, 4, 9));
  expect(mockInvoke).toHaveBeenCalledTimes(1);
  await refreshPlansOnEntry(new Date(2026, 11, 7, 0));
  expect(mockInvoke).toHaveBeenCalledTimes(1);
  expect(localStorageClient.getJson(key)).toEqual({});
  expect(localStorageClient.getJson('pokit:assistant:requested-plan-ids')).toEqual([]);
  expect(readCanvasEvents(day).map(event => event.id)).toContain('mom');
  for (const date of ['2026-11-30', day, '2026-12-07']) saveCanvasEvents(date, []);
});

it('refreshes an existing plan once when a consenting user applies a neighborhood', async () => {
  mockInvoke.mockClear();
  mockInvoke.mockResolvedValue({ data: { plans: [{ name: '준비', reason: '이유', links: [] }] } });
  const now = new Date(2026, 11, 7, 9);
  const date = '2026-12-07';
  try {
    localStorageClient.setJson(assistantLocationChoiceKey, false);
    appendCanvasEvent(date, { title: '친구랑 밥 먹기' }, 'friend-meal');
    await refreshPlansOnEntry(now);
    await refreshPlansOnEntry(now, '성수동');
    localStorageClient.setJson(assistantLocationChoiceKey, true);
    await Promise.all([refreshPlansOnEntry(now, '성수동'), refreshPlansOnEntry(now, '성수동')]);
    expect(mockInvoke.mock.calls.map(([, { body }]) => body.nearbyArea)).toEqual(['', '성수동']);
  } finally {
    saveCanvasEvents(date, []);
    localStorageClient.removeItem(assistantLocationChoiceKey);
  }
});
