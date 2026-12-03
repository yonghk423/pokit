import { saveCanvasEvents } from '@pages/day-plan/model/heroCanvasEvents';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { planSignature, refreshPlansOnEntry } from './planRefresh';

const mockInvoke = jest.fn();
jest.mock('@shared/lib/i18n/model/localeStore', () => ({ getAppLocale: () => 'ko' }));
jest.mock('@shared/lib/supabase/heroAiAuth', () => ({
  getHeroAiAccessToken: async () => 'test',
  getHeroAiAuthClient: () => ({ functions: { invoke: mockInvoke } }),
}));

it('batches saved events on entry and sends only edits after thirty minutes', async () => {
  mockInvoke.mockImplementation(async (_, { body }) => ({
    data: { plans: body.events.map(() => ({ name: '준비', reason: '준비 이유', searchQuery: '케이크 보관 방법' })) },
  }));
  const day = '2026-12-03';
  const first = { id: 'a', title: '가족 식사' };
  const second = { id: 'b', title: '케이크 픽업' };
  const key = 'pokit:assistant:event-preparations:ko';
  localStorageClient.setJson(key + ':last-attempt', new Date(2026, 11, 3, 7, 59).getTime());
  localStorageClient.setJson(key, {
    [second.id]: { signature: planSignature(day, second.title), name: '기존 준비', reason: '기존 이유', searchQuery: null },
  });
  saveCanvasEvents(day, [first, second]);
  saveCanvasEvents('2026-11-30', [{ id: 'monday', title: '주간 회의' }]);
  saveCanvasEvents('2026-12-07', [{ id: 'next-week', title: '다음 주 회의' }]);
  expect(mockInvoke).not.toHaveBeenCalled();
  await refreshPlansOnEntry(new Date(2026, 11, 3, 8));
  expect(mockInvoke.mock.calls[0][1].body.events.map((event: { date: string }) => event.date))
    .toEqual(['2026-11-30', day, day]);
  expect(localStorageClient.getJson(key)).toMatchObject({ [second.id]: { searchQuery: '케이크 보관 방법', searchQueryVersion: 1 } });
  saveCanvasEvents(day, [first, { ...second, time: '11:00' }]);
  await refreshPlansOnEntry(new Date(2026, 11, 3, 8, 29));
  expect(mockInvoke).toHaveBeenCalledTimes(1);
  await refreshPlansOnEntry(new Date(2026, 11, 3, 8, 30));
  expect(mockInvoke.mock.calls[1][1].body.events).toEqual([{ date: day, title: second.title, time: '11:00' }]);
  await refreshPlansOnEntry(new Date(2026, 11, 3, 9));
  expect(mockInvoke).toHaveBeenCalledTimes(2);
  for (const date of ['2026-11-30', day, '2026-12-07']) saveCanvasEvents(date, []);
});
