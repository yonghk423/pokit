import { randomUUID } from 'node:crypto';
import { uuid } from 'expo-modules-core';
import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { appendCanvasEvent, readCanvasEvents, saveCanvasEvents, saveRecommendationEvent, toggleCanvasEventStar } from '@pages/day-plan/model/heroCanvasEvents';
import { localStorageClient as storage } from '@shared/lib/storage/localStorageClient';
import { assistantLocationChoiceKey, clearCachedDailyRecommendation, saveCachedDailyRecommendation } from './cache';
import { fetchRecommendationCacheRevision } from './cachePolicy';
import { linkedCalendarEntries } from './localInputs';
import { readNearbyArea } from './nearbyArea';
import { refreshPlansOnEntry } from './planRefresh';
import { createPlanAgenda, daylight, planAgenda, type PlanSource } from './planSources';
import { resetPrefetchState, useDailyRecommendationPrefetch } from './prefetch';
import { ensureDefaultReminder } from './reminder';
import { requestDailyRecommendation } from './requestDailyRecommendation';

jest.mock('./reminder', () => ({
  ensureDefaultReminder: jest.fn().mockResolvedValue(true),
  readReminder: jest.fn().mockResolvedValue({ enabled: true, time: '08:00', blocked: false }),
}));
jest.mock('./exhibitions', () => ({ prefetchExhibitions: jest.fn() }));
jest.mock('./requestDailyRecommendation', () => ({ requestDailyRecommendation: jest.fn(), cleanAssistantCopy: (s: string) => s }));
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
  jest.mocked(linkedCalendarEntries).mockClear().mockResolvedValue([]);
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

function Root() {
  useDailyRecommendationPrefetch(true);
  return null;
}

it('updates on save after the 08:00 reminder without opening AI, including late changes from another registered source', async () => {
  jest.useFakeTimers().setSystemTime(new Date(2026, 11, 10, 8));
  resetPrefetchState();
  jest.clearAllMocks();
  saveCachedDailyRecommendation(date, [], '', 'ko');
  mockInvoke.mockResolvedValue({ data: { plans: [card] } });
  let notify!: (date: string) => void;
  let ready = false;
  const stop = jest.fn();
  const extra: PlanSource = {
    id: 'test-source',
    readDay: day => ready && day === date ? [{ id: 'a', title: '동기화된 일정', time: '14:00' }] : [],
    subscribe: listener => { notify = listener; return stop; },
  };
  const combined = createPlanAgenda([daylight, extra]);
  const read = jest.spyOn(planAgenda, 'read').mockImplementation(combined.read);
  const subscribe = jest.spyOn(planAgenda, 'subscribe').mockImplementation(combined.subscribe);
  let tree: ReactTestRenderer | undefined;
  try {
    await act(async () => { tree = create(createElement(Root)); });
    expect(mockInvoke).not.toHaveBeenCalled();
    jest.setSystemTime(new Date(2026, 11, 10, 11));
    await act(async () => { appendCanvasEvent(date, { title: '직접 추가', time: '13:00' }, 'a'); });
    expect(mockInvoke).toHaveBeenCalledTimes(1);
    expect(mockInvoke.mock.calls[0][1].body).toMatchObject({ mode: 'plan_cards', events: [{ date, title: '직접 추가', time: '13:00' }] });
    await act(async () => {
      toggleCanvasEventStar(date, 'a');
      appendCanvasEvent('2026-12-14', { title: '다음 주 일정' }, 'outside');
    });
    expect(mockInvoke).toHaveBeenCalledTimes(1);
    expect(fetchRecommendationCacheRevision).toHaveBeenCalledTimes(1);
    await act(async () => { saveCanvasEvents(date, [{ id: 'a', title: '직접 추가', time: '13:30' }]); });
    expect(fetchRecommendationCacheRevision).toHaveBeenCalledTimes(1);
    expect(mockInvoke).toHaveBeenCalledTimes(1);
    await refreshPlansOnEntry(new Date());
    expect(mockInvoke).toHaveBeenCalledTimes(1);
    await act(async () => { saveCanvasEvents(date, [{ id: 'a', title: '제목 변경', time: '13:30' }]); });
    expect(mockInvoke).toHaveBeenCalledTimes(2);
    expect(mockInvoke.mock.calls[1][1].body.events[0].time).toBe('13:30');
    ready = true;
    await act(async () => { notify(date); notify(date); });
    expect(mockInvoke).toHaveBeenCalledTimes(3);
    expect(mockInvoke.mock.calls[2][1].body.events[0].title).toBe('동기화된 일정');
    expect(Object.keys(storage.getJson(key)!)).toHaveLength(2);
    expect(requestDailyRecommendation).not.toHaveBeenCalled();
    expect(ensureDefaultReminder).toHaveBeenCalledTimes(1);
    act(() => tree?.unmount());
    tree = undefined;
    expect(stop).toHaveBeenCalledTimes(1);
    await act(async () => { appendCanvasEvent(date, { title: '저장' }, 'after'); });
    expect(mockInvoke).toHaveBeenCalledTimes(3);
  } finally {
    act(() => tree?.unmount());
    read.mockRestore();
    subscribe.mockRestore();
    saveCanvasEvents('2026-12-14', []);
    clearCachedDailyRecommendation();
    resetPrefetchState();
    jest.useRealTimers();
  }
});

it('reuses cards from older builds across time edits, time removal and app entry', async () => {
  const title = '친구 만나기';
  storage.setJson(key, { a: { signature: JSON.stringify([date, title, '13:00', '', '']), date, card } });
  for (const time of ['17:00', undefined, '00:00']) {
    saveCanvasEvents(date, [{ id: 'a', title, time }]);
    await refreshPlansOnEntry(now);
  }
  expect(mockInvoke).not.toHaveBeenCalled();
  expect(storage.getJson(key)).toMatchObject({ a: { card } });
});

it('claims only Daylight events once across foreground and sheet entry, late location and the next day', async () => {
  saveCanvasEvents(date, [{ id: 'a', title: '시내 서점에서 책 수령' }, { id: 'b', title: '공연 예매 취소' }]);
  const linked = { id: 'calendar-c', date, title: '해외 출장', time: '18:00', location: '김포공항', savedUrl: 'https://air.example.com/ticket' };
  jest.mocked(linkedCalendarEntries).mockResolvedValue([linked, linked]);
  mockInvoke.mockResolvedValue({ data: { plans: [card] } });
  await Promise.all([refreshPlansOnEntry(now), refreshPlansOnEntry(now)]);
  storage.setJson(assistantLocationChoiceKey, true);
  jest.mocked(readNearbyArea).mockResolvedValue('서울 용산구');
  await refreshPlansOnEntry(new Date(2026, 11, 11));
  expect(mockInvoke).toHaveBeenCalledTimes(2);
  expect(linkedCalendarEntries).not.toHaveBeenCalled();
  expect(readNearbyArea).not.toHaveBeenCalled();
  expect(mockInvoke.mock.calls.map(([, request]) => request.body.events[0].title)).toEqual(['시내 서점에서 책 수령', '공연 예매 취소']);
  expect(Object.keys(storage.getJson(key)!)).toHaveLength(2);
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

it('ignores linked calendars even on retry and does not wait for them before preparing a local event', async () => {
  jest.mocked(linkedCalendarEntries).mockReturnValue(new Promise(() => {}));
  await refreshPlansOnEntry(now);
  await refreshPlansOnEntry(now, { id: 'calendar-c' });
  expect(mockInvoke).not.toHaveBeenCalled();
  appendCanvasEvent(date, { title: '미팅', time: '13:00' }, 'meeting');
  mockInvoke.mockResolvedValue({ data: { plans: [card] } });
  await refreshPlansOnEntry(now);
  await refreshPlansOnEntry(now, { id: 'calendar-c' });
  expect(linkedCalendarEntries).not.toHaveBeenCalled();
  expect(mockInvoke).toHaveBeenCalledTimes(1);
  expect(storage.getJson(key)).toMatchObject({ meeting: { card } });
});

it('starts a new event while another is pending and merges out-of-order results', async () => {
  let complete!: () => void;
  let started!: () => void;
  const firstStarted = new Promise<void>(resolve => { started = resolve; });
  const second = { ...card, items: [{ ...card.items[0], name: '두 번째 준비' }] };
  mockInvoke.mockImplementationOnce(() => new Promise(resolve => {
    complete = () => resolve({ data: { plans: [card] } });
    started();
  })).mockResolvedValue({ data: { plans: [second] } });
  appendCanvasEvent(date, { title: '첫 일정', time: '13:00' }, 'a');
  const first = refreshPlansOnEntry(now);
  await firstStarted;
  try {
    appendCanvasEvent(date, { title: '두 번째 일정', time: '13:00' }, 'b');
    await Promise.all([refreshPlansOnEntry(now), refreshPlansOnEntry(now)]);
    expect(storage.getJson(key)).toMatchObject({ b: { card: second } });
  } finally {
    complete();
    await first;
  }
  expect(mockInvoke).toHaveBeenCalledTimes(2);
  expect(storage.getJson(key)).toMatchObject({ a: { card }, b: { card: second } });
});

it('discards an older response after an edit, even when the previous request completes last', async () => {
  let complete!: () => void;
  let started!: () => void;
  const firstStarted = new Promise<void>(resolve => { started = resolve; });
  mockInvoke.mockImplementationOnce(() => new Promise(resolve => {
    complete = () => resolve({ data: { plans: [{ question: '', items: [] }] } });
    started();
  })).mockResolvedValue({ data: { plans: [card] } });
  saveCanvasEvents(date, [{ id: 'edited', title: '첫 일정' }]);
  const first = refreshPlansOnEntry(now);
  await firstStarted;
  try {
    saveCanvasEvents(date, [{ id: 'edited', title: '회의 준비' }]);
    await refreshPlansOnEntry(now);
  } finally {
    complete();
    await first;
  }
  expect(mockInvoke).toHaveBeenCalledTimes(2);
  expect(storage.getJson(key)).toMatchObject({ edited: { card } });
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

it('keeps a past cafe meeting and its hours across revisions while refreshing today and edited events', async () => {
  const past = '2026-12-09';
  const title = '카페 헬리어드에서 체육관 모임';
  const url = 'https://m.search.naver.com/search.naver?query=' + encodeURIComponent('카페 헬리어드');
  const meeting = {question:'', items:[
    {field:'meeting_place',name:'카페 헬리어드',url,detail:''},
    {field:'hours',name:'영업시간',url,detail:'10:00–21:00'},
  ]};
  const revisedKey = 'pokit:assistant:plan-cards:v2:5:ko';
  saveCanvasEvents(past,[{id:'keep',title},{id:'edit',title},{id:'fallback',title:'책 읽기'}]);
  saveCanvasEvents(date,[{id:'today',title:'이력서 준비 후 제출'}]);
  storage.setJson(key,{
    keep:{date:past,signature:JSON.stringify([past,title,'','']),card:meeting},
    edit:{date:past,signature:JSON.stringify([past,'이전 제목','','']),card:meeting},
    fallback:{date:past,signature:JSON.stringify([past,'책 읽기','','']),card:{
      question:'',workspaceFallback:true,items:[{field:'workspace',name:'주변 카페 검색',url,detail:''}],
    }},
  });
  jest.mocked(fetchRecommendationCacheRevision).mockResolvedValue(5);
  mockInvoke.mockResolvedValue({data:{plans:[card]}});
  try {
    await refreshPlansOnEntry(now);
    expect(mockInvoke).toHaveBeenCalledTimes(3);
    expect(storage.getJson(revisedKey)).toMatchObject({keep:{card:meeting},edit:{card},today:{card},fallback:{card}});
  } finally {
    saveCanvasEvents(past,[]);
    storage.removeItem(revisedKey);
  }
});

it('reuses an old DiningCode calendar entry when saving the same venue via Naver Search', () => {
  const name = '파리바게뜨 성수점';
  const old = { name, description: '서울 성동구', linkLabel: 'assistant.details' as const,
    url: 'https://www.diningcode.com/profile.php?rid=abc123' };
  saveCanvasEvents(date, [{id:'branch', title:name, recommendation:old}]);
  const url = 'https://m.search.naver.com/search.naver?query=' + encodeURIComponent(name);
  expect(daylight.readDay(date)[0].savedUrl).toBe(url);
  saveRecommendationEvent(date, { ...old, url });
  expect(readCanvasEvents(date)).toHaveLength(1);
  expect(readCanvasEvents(date)[0].recommendation).toEqual(old);
});

it('keeps a working result on a failed refresh and discards it if the event is edited', async () => {
  const title = '이력서 보강';
  const id = 'resume';
  const previous = {question:'',items:[{
    field:'workspace',name:'동네 서재',detail:'',url:'https://m.search.naver.com/search.naver?query=library',
  }]};
  const revisedKey = 'pokit:assistant:plan-cards:v2:5:ko';
  saveCanvasEvents(date,[{id,title}]);
  storage.setJson(key,{[id]:{date,signature:JSON.stringify([date,title,'','']),card:previous}});
  jest.mocked(fetchRecommendationCacheRevision).mockResolvedValue(5);
  mockInvoke.mockRejectedValue(Error('interrupted'));
  try {
    await refreshPlansOnEntry(now);
    await refreshPlansOnEntry(now);
    expect(mockInvoke).toHaveBeenCalledTimes(1);
    expect(storage.getJson(revisedKey)).toMatchObject({resume:{retainedCard:previous}});
    await refreshPlansOnEntry(now,{id});
    expect(storage.getJson(revisedKey)).toMatchObject({resume:{retainedCard:previous}});
    saveCanvasEvents(date,[{id,title:'해외 출장'}]);
    await refreshPlansOnEntry(now);
    expect(mockInvoke).toHaveBeenCalledTimes(3);
    expect(storage.getJson(revisedKey)).not.toHaveProperty('resume.retainedCard');
  } finally {
    storage.removeItem(revisedKey);
  }
});
