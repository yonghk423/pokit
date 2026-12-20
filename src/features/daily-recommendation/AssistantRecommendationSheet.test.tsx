import { uuid } from 'expo-modules-core';
import { randomUUID } from 'node:crypto';
import { chartWeek, netflixDayIndex } from '../../../supabase/functions/daily-recommendation/netflixChartWeek';
import { recommendationDay } from './recommendationDay';
import { AppState, Linking, StyleSheet, type AppStateStatus } from 'react-native';
import { appendCanvasEvent, saveCanvasEvents } from '@pages/day-plan/model/heroCanvasEvents';
import { recommendationActivityKey, startRecommendationActivity } from './recommendationActivity';
import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';
import { planSignature } from './planSources';
import { useDeviceEvents } from '@features/apple-calendar/useDeviceEvents';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { clearCachedDailyRecommendation, currentRecommendationCacheVersion, kstDayKey, saveCachedDailyRecommendation } from './cache';
import { readNearbyArea } from './nearbyArea';
import * as exhibitionClient from './exhibitions';
import { Image } from 'expo-image';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { AssistantRecommendationSheet } from './AssistantRecommendationSheet';
import { requestDailyRecommendation, requestNeighborhoodFood } from './requestDailyRecommendation';
import { openWebLink } from '@shared/lib/url/openWebLink';
import { loadAppleBookCharts } from '../../../supabase/functions/daily-recommendation/appleBookCharts';

jest.mock('./cachePolicy', () => ({ fetchRecommendationCacheRevision: async () => 4 }));

const mockPlanToken = jest.fn();
const mockPlanInvoke = jest.fn();
jest.mock('@shared/lib/supabase/heroAiAuth', () => ({
  getHeroAiAccessToken: () => mockPlanToken(),
  getHeroAiAuthClient: () => ({ functions: { invoke: mockPlanInvoke } }),
}));
const mockNavigate = jest.fn();
let mockLocale = 'ko';
jest.mock('../../../supabase/functions/daily-recommendation/appleBookCharts', () => ({
  ...jest.requireActual('../../../supabase/functions/daily-recommendation/appleBookCharts'),
  loadAppleBookCharts: jest.fn(),
}));
jest.mock('@features/apple-calendar/useDeviceEvents', () => ({ useDeviceEvents: jest.fn(() => ({ events: [] })) }));
jest.mock('./nearbyArea', () => ({ readNearbyArea: jest.fn() }));
jest.mock('@shared/ui/icon-symbol', () => ({ IconSymbol: 'Icon' }));
jest.mock('react-native-reanimated', () => {
  const native = jest.requireActual('react-native');
  const react = jest.requireActual('react');
  return {
    __esModule: true,
    default: { View: native.View, createAnimatedComponent: (component: unknown) => component },
    useAnimatedProps: (props: () => object) => props(),
    Easing: native.Easing,
    ReduceMotion: { System: 'system' },
    FadeOut: { duration: () => ({ reduceMotion: () => undefined }) },
    FadeIn: { duration: () => ({ reduceMotion: () => undefined }) },
    runOnJS: (fn: (...args: unknown[]) => unknown) => fn,
    useSharedValue: (value: number) => react.useRef({ value }).current,
    useAnimatedStyle: (style: () => object) => style(),
    withRepeat: (value: number) => value,
    cancelAnimation: jest.fn(),
    withTiming: (value: number, _config: unknown, done?: (finished: boolean) => void) => { done?.(true); return value; },
  };
});
jest.mock('@shared/lib/hooks', () => ({
  useMeasuredAccordion: (expanded: boolean) => ({
    mounted: expanded,
    panelStyle: expanded ? null : { height: 0, overflow: 'hidden' },
    onContentLayout: () => undefined,
  }),
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ navigate: mockNavigate }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }));
jest.mock('@shared/lib/hooks/use-color-scheme', () => ({ useColorScheme: () => 'light' }));
jest.mock('@shared/lib/i18n', () => ({
  useTranslation: () => ({
    t: (key: string, params?: { field: string; rank: number }) => {
      const messages = mockLocale === 'en'
        ? jest.requireActual('../../shared/lib/i18n/model/messages/en.json')
        : jest.requireActual('../../shared/lib/i18n/model/messages/ko.json');
      return params?.field
        ? messages[key].replace('{field}', params.field).replace('{rank}', String(params.rank))
        : key;
    },
    locale: mockLocale,
  }),
}));
jest.mock('@shared/ui/app-modal', () => ({ AppModal: 'Modal' }));
jest.mock('@shared/ui/themed-text', () => ({ ThemedText: 'Text' }));
jest.mock('@shared/lib/url/openWebLink', () => ({ openWebLink: jest.fn().mockResolvedValue(true) }));
jest.mock('./requestDailyRecommendation', () => ({
  requestDailyRecommendation: jest.fn(),
  requestNeighborhoodFood: jest.fn(),
  isFoodPick: (pick: { category: string }) => ['restaurant', 'cafe'].includes(pick.category),
  cleanAssistantCopy: (value: string) => value,
}));

function pressable(tree: ReactTestRenderer, label: string) {
  const text = [...tree.root.findAll(node => node.props.children === label)].at(-1);
  let node = text?.parent ?? null;
  while (node && typeof node.props.onPress !== 'function') node = node.parent;
  if (!node) node = tree.root.findAll(n => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function').at(-1) ?? null;
  if (!node) throw new Error(label);
  return node;
}

function seedGift(date: string, title: string, name: string, detail: string, url: string) {
  localStorageClient.setJson('pokit:assistant:plan-cards:v2:4:ko', { birthday: {
    date, signature: planSignature(date, title), card: { question: '', items: [{ field: 'gift', name, detail, url }] },
  } });
}

beforeEach(() => {
  localStorageClient.setJson('pokit:assistant:plan-card-policy:v2', 4);
  jest.clearAllMocks();
  jest.spyOn(uuid, 'v4').mockImplementation(randomUUID);
  localStorageClient.removeItem('pokit:assistant:plan-cards:v2:4:ko');
  mockPlanToken.mockRejectedValue(Error('offline'));
  localStorageClient.removeItem('pokit:canvas-events:' + getLocalDateKey());
  localStorageClient.removeItem('pokit:diary-assistant:general-place-region');
  localStorageClient.removeItem('pokit:diary-assistant:detected-exhibition-region');
  localStorageClient.removeItem('pokit:diary-assistant:location-consent');
  localStorageClient.removeItem('pokit:diary-assistant:pending-location-settings');
  localStorageClient.removeItem('pokit:weather-location-opt-in');
  localStorageClient.removeItem('pokit:diary-assistant:recommendation-neighborhood:ko');
  clearCachedDailyRecommendation();
});

it('shows the current calendar week and switches to the new week when Sunday ends', async () => {
  jest.useFakeTimers().setSystemTime(new Date(2027, 0, 3, 23, 59, 59));
  const days = ['2026-12-28', '2027-01-03', '2027-01-04'];
  const legacyId = new Date(2026, 11, 26, 12).getTime() + ':legacy';
  for (const day of days) localStorageClient.setJson('pokit:canvas-events:' + day, [{
    id: day === days[1] ? legacyId : day,
    title: 'Meeting ' + day,
    ...(day === days[0] ? { createdOn: '2026-12-27' } : {}),
  }]);
  let tree!: ReactTestRenderer;
  const titles = (day: string) => tree.root.findAllByProps({ children: 'Meeting ' + day });
  const dates = (label: string) => tree.root.findAllByProps({ children: label });
  try {
    await act(async () => { tree = create(<AssistantRecommendationSheet onClose={jest.fn()} />); });
    expect(titles(days[0]).length).toBeGreaterThan(0);
    expect(titles(days[1]).length).toBeGreaterThan(0);
    expect(titles(days[2])).toHaveLength(0);
    expect(dates('12/27')).toHaveLength(0);
    expect(dates('12/28').length).toBeGreaterThan(0);
    expect(dates('12/26')).toHaveLength(0);
    expect(dates('1/3').length).toBeGreaterThan(0);
    expect(dates('1/4')).toHaveLength(0);
    await act(async () => { await jest.advanceTimersByTimeAsync(1000); });
    expect(titles(days[0])).toHaveLength(0);
    expect(titles(days[1])).toHaveLength(0);
    expect(titles(days[2]).length).toBeGreaterThan(0);
    expect(dates('12/27')).toHaveLength(0);
    expect(dates('12/26')).toHaveLength(0);
    expect(dates('1/4').length).toBeGreaterThan(0);
  } finally {
    act(() => tree?.unmount());
    for (const day of days) localStorageClient.removeItem('pokit:canvas-events:' + day);
    jest.useRealTimers();
  }
});

it('labels a December 8 event with its scheduled day when registered on December 7', async () => {
  jest.useFakeTimers().setSystemTime(new Date(2026, 11, 7, 12));
  const key = 'pokit:canvas-events:2026-12-08';
  localStorageClient.setJson(key, [{ id: 'dinner', title: '저녁 약속', createdOn: '2026-12-07' }]);
  let tree!: ReactTestRenderer;
  try {
    await act(async () => { tree = create(<AssistantRecommendationSheet onClose={jest.fn()} />); });
    expect(tree.root.findAllByProps({ children: '12/8' }).length).toBeGreaterThan(0);
    expect(tree.root.findAllByProps({ children: '12/7' })).toHaveLength(0);
  } finally {
    act(() => tree?.unmount());
    localStorageClient.removeItem(key);
    jest.useRealTimers();
  }
});

it('keeps newer registrations first within a single scheduled day', async () => {
  jest.useFakeTimers().setSystemTime(new Date(2026, 11, 4, 12));
  const monday = '2026-11-30';
  const sunday = '2026-12-06';
  const key = (day: string) => 'pokit:canvas-events:' + day;
  localStorageClient.setJson(key(monday), [
    { id: 'unknown', title: '날짜 없음' },
    { id: 'previous', title: '이전에 등록', createdOn: '2026-12-01' },
  ]);
  localStorageClient.setJson(key(sunday), [
    { id: 'today', title: '오늘 등록', createdOn: '2026-12-04' },
    { id: 'second', title: '이틀 전 등록', createdOn: '2026-12-02' },
  ]);
  let tree!: ReactTestRenderer;
  try {
    await act(async () => { tree = create(<AssistantRecommendationSheet onClose={jest.fn()} />); });
    const labels = tree.root.findAll(node => String(node.type) === 'Text' &&
      ['오늘 등록', '이틀 전 등록', '이전에 등록', '날짜 없음'].includes(node.props.children));
    expect(labels.map(node => node.props.children)).toEqual(['오늘 등록', '이틀 전 등록', '이전에 등록', '날짜 없음']);
  } finally {
    act(() => tree?.unmount());
    for (const day of [monday, sunday]) localStorageClient.removeItem(key(day));
    jest.useRealTimers();
  }
});

it('moves the expired day below today at midnight, dims past cards and keeps the cafe link active', async () => {
  jest.useFakeTimers().setSystemTime(new Date(2026, 11, 18, 23, 59, 59));
  const entries = ['16','18','19','20'].map(day => ({
    date:'2026-12-'+day, id:'event-'+day, title:day+'일 일정', createdOn:'2026-12-16',
  }));
  const name = '카페 헬리어드';
  const link = 'https://m.search.naver.com/search.naver?query=' + encodeURIComponent(name);
  const key = 'pokit:assistant:plan-cards:v2:4:ko';
  for (const event of entries) localStorageClient.setJson('pokit:canvas-events:'+event.date,[event]);
  const past = entries[1];
  localStorageClient.setJson(key,{[past.id]:{
    date:past.date, signature:planSignature(past.date,past.title),
    card:{question:'',items:[{field:'meeting_place',name,detail:'',url:link}]},
  }});
  let tree!: ReactTestRenderer;
  const cards = () => tree.root.findAll(node => typeof node.type === 'string' && node.props.testID === 'plan-card');
  const order = () => cards().map(node => [
    node.findAll(n => typeof n.props.children === 'string' && n.props.children.endsWith('일 일정'))[0].props.children,
    StyleSheet.flatten(node.props.style).opacity ?? 1,
  ]);
  try {
    await act(async () => { tree = create(<AssistantRecommendationSheet onClose={jest.fn()} />); });
    expect(order()).toEqual([['18일 일정',1],['19일 일정',1],['20일 일정',1],['16일 일정',0.45]]);
    await act(async () => { await jest.advanceTimersByTimeAsync(1000); });
    expect(order()).toEqual([['19일 일정',1],['20일 일정',1],['18일 일정',0.45],['16일 일정',0.45]]);
    await act(async () => tree.root.findAllByProps({testID:'plan-link-meeting_place'})[0].props.onPress());
    expect(openWebLink).toHaveBeenCalledWith(link);
  } finally {
    act(() => tree?.unmount());
    for (const event of entries) localStorageClient.removeItem('pokit:canvas-events:'+event.date);
    localStorageClient.removeItem(key);
    jest.useRealTimers();
  }
});

it('automatically resolves a pending first load after a transient failure and opens both results', async () => {
  jest.useFakeTimers();
  const close = jest.fn();
  const date = getLocalDateKey();
  localStorageClient.setJson('pokit:canvas-events:' + date, [{ id: 'birthday', title: '생신' }]);
  const url = 'https://example.com/gifts/tea';
  seedGift(date, '생신', '차', '따뜻한 차를 즐기세요.', url);
  jest.mocked(requestDailyRecommendation).mockResolvedValueOnce({ day: date, status: 'pending' }).mockRejectedValueOnce(Error('offline')).mockResolvedValueOnce({
    day: date, recommendation: null, recommendations: [
      { category: 'birthday', event: { date, title: '생신' }, name: '차', reason: '따뜻한 차를 즐기세요.', url },
      { category: 'next_book', source: 'shelf', bookId: '2', finishedId: '1', completedAt: 1, name: '데미안', author: '헤르만 헤세', reason: '이어서 읽어 보세요.', url: 'pokit://library?bookId=2' },
    ],
  });
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<AssistantRecommendationSheet onClose={close} />); });
  expect(requestDailyRecommendation).not.toHaveBeenCalled();
  await act(async () => { tree.root.find(node => typeof node.props.onShow === 'function').props.onShow(); });
  expect(requestDailyRecommendation).toHaveBeenCalledTimes(1);
  expect(readNearbyArea).not.toHaveBeenCalled();
  expect(tree.root.findAllByProps({ children: 'assistant.loadError' })).toHaveLength(0);
  await act(async () => { jest.advanceTimersByTime(2000); });
  expect(tree.root.findAllByProps({ children: 'assistant.loadError' })).toHaveLength(0);
  await act(async () => { jest.advanceTimersByTime(2000); });
  expect(requestDailyRecommendation).toHaveBeenCalledTimes(3);
  jest.useRealTimers();
  expect(tree.root.findAll(node => typeof node.props.children === 'string' && /^assistant\.weeklyRecommendations · (?:\d{4}\/)?\d{1,2}\/\d{1,2}–(?:\d{4}\/)?\d{1,2}\/\d{1,2}$/.test(node.props.children)).length).toBeGreaterThan(0);
  expect(tree.root.findAllByProps({ children: 'assistant.details' })).toHaveLength(0);
  act(() => { pressable(tree, 'assistant.sectionPlans').props.onPress(); });
  await act(async () => { tree.root.findAllByProps({ testID: 'plan-link-gift' })[0].props.onPress(); });
  expect(openWebLink).toHaveBeenCalledWith(url);
  expect(tree.root.findAll(node => node.props.children === 'assistant.openShelf')).toHaveLength(0);
  act(() => { pressable(tree, 'assistant.sectionReading').props.onPress(); });
  expect(tree.root.findAll(node => node.props.children === 'assistant.details')).toHaveLength(0);
  act(() => { pressable(tree, 'assistant.openShelf').props.onPress(); });
  expect(close).toHaveBeenCalledTimes(1);
  expect(mockNavigate).toHaveBeenCalledWith({ pathname: '/(tabs)/library', params: { bookId: '2' } });
  act(() => tree.unmount());
});


it('opens the calendar recommendations directly without changing location consent', async () => {
  jest.mocked(requestDailyRecommendation).mockResolvedValue({ day: recommendationDay(), recommendation: null, recommendations: [] });
  let tree!: ReactTestRenderer;
  async function show() {
    await act(async () => { tree = create(<AssistantRecommendationSheet entry="calendar" onClose={jest.fn()} />); });
    await act(async () => { tree.root.find(node => typeof node.props.onShow === 'function').props.onShow(); });
  }
  try {
    await show();
    expect(tree.root.findAllByProps({ testID: 'assistant-guide-toggle' })).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'assistant-guide' })).toHaveLength(0);
    expect(localStorageClient.getJson('pokit:diary-assistant:location-consent')).toBeNull();
    expect(readNearbyArea).not.toHaveBeenCalled();
  } finally {
    act(() => tree?.unmount());
  }
});

it('opens from a reminder without asking for location or blocking recommendations', async () => {
  jest.mocked(requestDailyRecommendation).mockResolvedValue({ day: recommendationDay(), recommendation: null, recommendations: [] });
  let tree!: ReactTestRenderer;
  try {
    await act(async () => {
      tree = create(<AssistantRecommendationSheet onClose={jest.fn()} entry="reminder" />);
    });
    await act(async () => { tree.root.find(node => typeof node.props.onShow === 'function').props.onShow(); });
    expect(tree.root.findAll(node => node.props.children === 'assistant.locationPrompt')).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'assistant-guide' })).toHaveLength(0);
    expect(readNearbyArea).not.toHaveBeenCalled();
    expect(requestDailyRecommendation).toHaveBeenCalledWith(undefined, '', { day: recommendationDay() });
  } finally {
    act(() => tree?.unmount());
  }
});

it('asks for AI location separately from weather and remembers the AI choice', async () => {
  localStorageClient.setJson('pokit:weather-location-opt-in', true);
  jest.mocked(requestDailyRecommendation).mockResolvedValue({ day: '2026-11-29', recommendation: null, recommendations: [] });
  jest.mocked(readNearbyArea).mockResolvedValue('부산 해운대구');
  jest.mocked(requestNeighborhoodFood).mockResolvedValue(['식당 A', '식당 B', '카페 C'].map((name, i) => ({
    category: i === 2 ? 'cafe' : 'restaurant', name, reason: name, url: 'https://example.com/' + i, nearbyArea: '부산 해운대구',
  })));
  let tree!: ReactTestRenderer;
  async function show() {
    await act(async () => { tree = create(<AssistantRecommendationSheet onClose={jest.fn()} />); });
    await act(async () => { tree.root.find(node => typeof node.props.onShow === 'function').props.onShow(); });
  }
  const prompt = () => tree.root.findAll(node => node.props.children === 'assistant.locationPrompt');
  await show();
  expect(requestDailyRecommendation).toHaveBeenCalledWith(undefined, '', { day: recommendationDay() });
  expect(readNearbyArea).not.toHaveBeenCalled();
  expect(prompt()).not.toHaveLength(0);
  await act(async () => {
    tree.root.find(node => typeof node.props.onPress === 'function' && node.props.children?.props?.children === 'assistant.skipArea').props.onPress();
  });
  act(() => tree.unmount());

  await show();
  expect(prompt()).toHaveLength(0);
  expect(readNearbyArea).not.toHaveBeenCalled();
  expect(requestDailyRecommendation).toHaveBeenLastCalledWith(undefined, '', { day: recommendationDay() });
  await act(async () => { tree.root.findAllByProps({ testID: 'assistant-enable-location' })[0].props.onPress(); });
  expect(prompt()).not.toHaveLength(0);
  expect(readNearbyArea).not.toHaveBeenCalled();
  await act(async () => {
    tree.root.find(node => typeof node.props.onPress === 'function' && node.props.children?.props?.children === 'assistant.useArea').props.onPress();
  });
  expect(readNearbyArea).toHaveBeenLastCalledWith(true, true, expect.any(Function));
  expect(requestNeighborhoodFood).toHaveBeenCalledWith('부산 해운대구', []);
  act(() => tree.unmount());

  await show();
  expect(prompt()).toHaveLength(0);
  expect(readNearbyArea).toHaveBeenCalledTimes(1);
  act(() => { pressable(tree, 'assistant.sectionOuting').props.onPress(); });
  expect(tree.root.findAll(node => node.props.children === 'assistant.neighborhoodBasis').length).toBeGreaterThan(0);
  act(() => tree.unmount());
  expect(localStorageClient.getJson('pokit:weather-location-opt-in')).toBe(true);
});

it('reads location on return from Settings without requesting permission again', async () => {
  const listeners: ((state: AppStateStatus) => void)[] = [];
  const originalAddEventListener = AppState.addEventListener;
  AppState.addEventListener = (_, listener) => {
    listeners.push(listener);
    return { remove: jest.fn() };
  };
  jest.mocked(readNearbyArea).mockImplementation(async (ask, _fresh, onOpeningSettings) => {
    if (!ask) return '부산 해운대구';
    onOpeningSettings?.();
    return '';
  });
  jest.mocked(requestNeighborhoodFood).mockResolvedValue(['식당 A', '식당 B', '카페 C'].map((name, i) => ({
    category: i === 2 ? 'cafe' : 'restaurant', name, reason: name,
    url: 'https://example.com/' + i, nearbyArea: '부산 해운대구',
  })));
  let tree!: ReactTestRenderer;
  try {
    localStorageClient.setJson('pokit:diary-assistant:location-consent', true);
    await act(async () => { tree = create(<AssistantRecommendationSheet onClose={jest.fn()} />); });
    await act(async () => tree.root.find(node => typeof node.props.onShow === 'function').props.onShow());
    act(() => tree.root.findAllByProps({ testID: 'assistant-enable-location' })[0].props.onPress());
    await act(async () => pressable(tree, 'assistant.useArea').props.onPress());
    await act(async () => listeners.forEach(listener => listener('active')));
    expect(readNearbyArea).toHaveBeenLastCalledWith(false, true);
    expect(requestNeighborhoodFood).toHaveBeenCalledWith('부산 해운대구', []);
    const outing = pressable(tree, 'assistant.sectionOuting');
    if (!outing.props.accessibilityState.expanded) act(() => outing.props.onPress());
    expect(tree.root.findAll(node => node.props.children === 'assistant.neighborhoodBasis').length).toBeGreaterThan(0);
    await act(async () => listeners.forEach(listener => listener('active')));
    expect(readNearbyArea).toHaveBeenCalledTimes(2);
  } finally {
    act(() => tree?.unmount());
    AppState.addEventListener = originalAddEventListener;
  }
});

it('renders a cached recommendation immediately without waiting for location or network', async () => {
  const today = getLocalDateKey();
  localStorageClient.setJson('pokit:diary-assistant:location-consent', true);
  localStorageClient.setJson('pokit:canvas-events:' + today, [{ id: 'birthday', title: '엄마 생신' }]);
  localStorageClient.setJson('pokit:assistant:plan-cards:v2:4:ko', { birthday: {
    date: today, signature: planSignature(today, '엄마 생신'), card: { question: '', items: [
      { field: 'gift', name: '배 향 티백 세트', detail: '향이 좋은 차예요.', url: 'https://gift.kakao.com/product/123' },
    ] },
  } });
  saveCachedDailyRecommendation(today, [], '', 'ko', currentRecommendationCacheVersion);
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<AssistantRecommendationSheet onClose={jest.fn()} />); });
  await act(async () => { tree.root.find(node => typeof node.props.onShow === 'function').props.onShow(); });
  expect(readNearbyArea).not.toHaveBeenCalled();
  expect(requestDailyRecommendation).not.toHaveBeenCalled();
  act(() => { pressable(tree, 'assistant.sectionPlans').props.onPress(); });
  expect(tree.root.findAll(node => node.props.children === '배 향 티백 세트').length).toBeGreaterThan(0);
  expect(tree.root.findAllByProps({ testID: 'assistant-enable-location' }).length).toBeGreaterThan(0);
  act(() => tree.unmount());
});

it('labels general picks shown when there are no personal records', async () => {
  const today = getLocalDateKey();
  localStorageClient.setJson('pokit:diary-assistant:location-consent', false);
  const book = 'https://www.yes24.com/product/goods/8';
  saveCachedDailyRecommendation(today, [
    { category: 'daily_prompt', name: '창밖 풍경 찍기', reason: '오늘 하늘을 남겨 보세요.', url: null },
    { category: 'season_idea', name: '군고구마 먹기', reason: '따뜻한 간식이 좋아요.', url: null },
    { category: 'season_book', name: '겨울 책', author: 'B', reason: '긴 밤에 읽기 좋아요.', url: book, bookChartPosition: { field: '소설/시/희곡', rank: 3 } },
    { category: 'nearby_place', name: '서울숲', reason: '산책하기 좋아요.', url: 'https://example.com/park', nearbyArea: '서울 성동구' },
    { category: 'restaurant', name: '성수 국밥', reason: '국물이 진해요.', url: 'https://example.com/restaurant', nearbyArea: '서울 성동구' },
    { category: 'cafe', name: '성수 커피', reason: '창가가 좋아요.', url: 'https://example.com/cafe', nearbyArea: '서울 성동구' },
    { category: 'performance', name: '겨울 공연', reason: '이번 주에 해요.', url: 'https://tickets.example.com/events/winter-concert', nearbyArea: '서울 성동구' },
  ], '', 'ko', currentRecommendationCacheVersion);
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<AssistantRecommendationSheet onClose={jest.fn()} />); });
  const shown = (text: string) => tree.root.findAll(node => node.props.children === text).length > 0;
  expect(shown('assistant.addPlanByDate')).toBe(true);
  act(() => { pressable(tree, 'assistant.sectionPlans').props.onPress(); });
  expect(pressable(tree, 'assistant.sectionPlans').props.accessibilityState.expanded).toBe(false);
  act(() => { pressable(tree, 'assistant.sectionOuting').props.onPress(); });
  const outingOrder = ['서울숲', 'assistant.foodHeading', '성수 국밥', '성수 커피'];
  const orderedText = tree.root.findAll(node => String(node.type) === 'Text' && outingOrder.includes(node.props.children));
  expect(orderedText.map(node => node.props.children)).toEqual(outingOrder);
  expect(requestNeighborhoodFood).not.toHaveBeenCalled();
  for (const label of ['assistant.nearbyPlace', 'assistant.restaurant', 'assistant.cafe', 'assistant.performance']) {
    expect(shown(label)).toBe(true);
  }
  expect(shown('assistant.viewVenueSource')).toBe(false);
  await act(async () => { tree.root.findAllByProps({testID:'qa-cafe'})[0].props.onPress(); });
  expect(openWebLink).toHaveBeenCalledWith('https://m.search.naver.com/search.naver?query=' + encodeURIComponent('성수 커피'));
  jest.mocked(openWebLink).mockClear();
  expect(shown('assistant.noPlansThisWeek')).toBe(false);
  act(() => { pressable(tree, 'assistant.sectionPlans').props.onPress(); });
  expect(shown('assistant.addPlanByDate')).toBe(true);
  expect(shown('assistant.addPlanFromHome')).toBe(true);
  expect(shown('assistant.dailyPrompt')).toBe(false);
  act(() => { pressable(tree, 'assistant.sectionWriting').props.onPress(); });
  for (const label of ['assistant.dailyPrompt', 'assistant.seasonIdea']) {
    expect(shown(label)).toBe(true);
  }
  expect(shown('assistant.seasonBook')).toBe(false);
  expect(shown('예스24 · 소설/시/희곡 분야 3위')).toBe(false);
  act(() => { pressable(tree, 'assistant.sectionReading').props.onPress(); });
  expect(shown('assistant.seasonBook')).toBe(true);
  const bookText = tree.root.findAll(node => String(node.type) === 'Text').map(node => node.props.children);
  expect(bookText[bookText.indexOf('겨울 책') + 1]).toBe('예스24 · 소설/시/희곡 분야 3위');
  await act(async () => { pressable(tree, 'assistant.viewBook').props.onPress(); });
  expect(mockNavigate).toHaveBeenCalledWith({ pathname: '/(tabs)/library', params: { recommendedBookTitle: '겨울 책' } });
  expect(openWebLink).not.toHaveBeenCalled();
  act(() => tree.unmount());
});

it.each([['jp', 'paid', '유료'], ['tw', 'free', '무료'], ['us', 'paid', '유료']] as const)(
  'shows the Apple Books chart position and opens the exact edition in the %s storefront',
  async (country, appleChart, label) => {
    const today = getLocalDateKey();
    const title = 'Recommended edition';
    const url = `https://books.apple.com/${country}/book/recommended-edition/id123456`;
    localStorageClient.setJson('pokit:diary-assistant:location-consent', false);
    saveCachedDailyRecommendation(today, [
      { category: 'season_book', name: title, author: 'Author', reason: 'Recommended', url: url + '?uo=4',
        bookChartPosition: { field: '소설', rank: 3, appleChart } },
    ], '', 'ko', currentRecommendationCacheVersion);
    let tree!: ReactTestRenderer;
    await act(async () => { tree = create(<AssistantRecommendationSheet onClose={jest.fn()} />); });
    act(() => { pressable(tree, 'assistant.sectionReading').props.onPress(); });
    const bookText = tree.root.findAll(node => String(node.type) === 'Text').map(node => node.props.children);
    expect(bookText[bookText.indexOf(title) + 1]).toBe(`Apple Books · 소설 분야 ${label} 3위`);
    act(() => { pressable(tree, 'assistant.viewBook').props.onPress(); });
    expect(mockNavigate).toHaveBeenCalledWith({
      pathname: '/(tabs)/library',
      params: { recommendedBookTitle: title, recommendedBookAuthor: 'Author', recommendedAppleBook: url },
    });
    expect(openWebLink).not.toHaveBeenCalled();
    act(() => tree.unmount());
  },
);

it('looks up the real Romance chart position when a saved Apple Books pick has no rank', async () => {
  const url = 'https://books.apple.com/us/book/hard-to-fake/id6463030270';
  mockLocale = 'en';
  jest.mocked(loadAppleBookCharts).mockResolvedValueOnce([{
    title: 'Hard to Fake', author: 'Piper Lawson', url,
    bookChartPosition: { field: 'Romance', rank: 1, appleChart: 'free' },
  }]);
  localStorageClient.setJson('pokit:diary-assistant:location-consent', false);
  saveCachedDailyRecommendation(getLocalDateKey(), [
    { category: 'season_book', name: 'Hard to Fake', author: 'Piper Lawson', reason: 'Recommended', url },
  ], '', 'en', currentRecommendationCacheVersion);
  let tree!: ReactTestRenderer;
  try {
    await act(async () => { tree = create(<AssistantRecommendationSheet onClose={jest.fn()} />); });
    await act(async () => { pressable(tree, 'assistant.sectionReading').props.onPress(); });
    const bookText = tree.root.findAll(node => String(node.type) === 'Text').map(node => node.props.children);
    expect(bookText[bookText.indexOf('Hard to Fake') + 1]).toBe('Apple Books · #1 in Romance (Free)');
    expect(requestDailyRecommendation).not.toHaveBeenCalled();
  } finally {
    act(() => tree?.unmount());
    mockLocale = 'ko';
  }
});

it('saves the selected recommendation and original URL only after confirming a date', async () => {
  const day = getLocalDateKey();
  const gift = { category: 'birthday' as const, event: { date: day, title: '생일' }, name: '차 세트',
    reason: '생일 선물', url: 'https://example.com/tea' };
  localStorageClient.setJson('pokit:diary-assistant:location-consent', false);
  localStorageClient.setJson('pokit:canvas-events:' + day, [{ id: 'birthday', title: '생일' }]);
  seedGift(day, gift.event.title, gift.name, gift.reason, gift.url);
  saveCachedDailyRecommendation(day, [gift], '', 'ko', currentRecommendationCacheVersion);
  let target = '';
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<AssistantRecommendationSheet onClose={jest.fn()} />); });
  act(() => pressable(tree, 'assistant.sectionPlans').props.onPress());
  for (let attempt = 0; attempt < 2; attempt++) {
    act(() => pressable(tree, 'assistant.saveToCalendar').props.onPress());
    act(() => tree.root.findAllByProps({ testID: 'polaroid-date-next' })[0].props.onPress());
    const cell = tree.root.findAllByProps({ testID: 'polaroid-date-day-14' })[0];
    target = 'pokit:canvas-events:' + cell.props.accessibilityLabel.replace(/\.\s*/g, '-');
    act(() => cell.props.onPress());
    expect(tree.root.findAllByProps({ testID: 'polaroid-date-day-14' })[0].props.accessibilityState.selected).toBe(true);
    if (attempt === 0) expect(localStorageClient.getJson(target)).toBeNull();
    act(() => tree.root.findAllByProps({ testID: 'confirm-recommendation-date' })[0].props.onPress());
    expect(tree.root.findAllByProps({ testID: 'recommendation-saved' }).length).toBeGreaterThan(0);
    expect(tree.root.findAllByProps({ testID: 'polaroid-date-day-14' })[0].props.accessibilityState.selected).toBe(true);
    act(() => pressable(tree, 'common.confirm').props.onPress());
  }
  clearCachedDailyRecommendation();
  expect(localStorageClient.getJson(target)).toEqual([expect.objectContaining({
    title: gift.name, recommendation: { name: gift.name, description: gift.reason, url: gift.url, linkLabel: 'assistant.viewProduct' },
  })]);
  act(() => tree.unmount());
  localStorageClient.removeItem(target);
});

it('keeps the exhibition city when only neighborhood food is refreshed', async () => {
  const regionKey = 'pokit:diary-assistant:exhibition-region';
  const detectedKey = 'pokit:diary-assistant:detected-exhibition-region';
  localStorageClient.removeItem(detectedKey);
  localStorageClient.setJson(regionKey, '부산');
  localStorageClient.setJson('pokit:diary-assistant:location-consent', true);
  localStorageClient.setJson('pokit:diary-assistant:recommendation-neighborhood:ko', { area: '서울특별시 성동구', picks: [] });
  jest.mocked(readNearbyArea).mockResolvedValue('인천광역시 연수구');
  jest.mocked(requestNeighborhoodFood).mockResolvedValue([]);
  const poster = 'https://example.com/exhibition.jpg';
  const load = jest.spyOn(exhibitionClient, 'loadExhibitions').mockImplementation(async (city, day = kstDayKey()) => ({
    city, day, exhibitions: [{ title: city + ' 전시', venue: '갤러리', area: city, start: day, end: day, admission: '', url: null, source: 'culture', imageUrl: poster }],
  }));
  const prefetch = jest.spyOn(exhibitionClient, 'prefetchExhibitions').mockImplementation(() => undefined);
  let tree!: ReactTestRenderer;
  try {
    await act(async () => { tree = create(<AssistantRecommendationSheet onClose={jest.fn()} />); });
    expect(load).toHaveBeenLastCalledWith('서울', kstDayKey());
    expect(readNearbyArea).not.toHaveBeenCalled();
  act(() => { pressable(tree, 'assistant.sectionOuting').props.onPress(); });
    await act(async () => { pressable(tree, 'assistant.useCurrentLocation').props.onPress(); });
    expect(load).toHaveBeenLastCalledWith('서울', kstDayKey());
    expect(localStorageClient.getJson(detectedKey)).toBeNull();
    const recommendationSheet = tree.root.findByProps({ testID: 'assistant-recommendation-sheet' });
    const listStyle = recommendationSheet.props.style;
    act(() => pressable(tree, 'assistant.exhibitionHeading').props.onPress());
    expect(recommendationSheet.props.style).toEqual(listStyle);
    expect(recommendationSheet.props.pointerEvents).toBe('none');
    expect(tree.root.findByProps({ testID: 'assistant-recommendation-gallery' }).props.accessibilityViewIsModal).toBe(true);
    expect(tree.root.findAllByProps({ children: '서울 전시' }).length).toBeGreaterThan(0);
    expect(tree.root.findAllByProps({ testID: 'exhibition-poster-skeleton' }).length).toBeGreaterThan(0);
    const image = tree.root.findAll(node => node.props.source?.uri === poster && typeof node.props.onLoad === 'function')[0];
    act(() => image.props.onLoad());
    expect(tree.root.findAllByProps({ testID: 'exhibition-poster-skeleton' })).toHaveLength(0);
  } finally {
    if (tree) act(() => tree.unmount());
    load.mockRestore();
    prefetch.mockRestore();
    localStorageClient.removeItem(regionKey);
    localStorageClient.removeItem(detectedKey);
  }
});

it('shows the book cover before the description and keeps its placeholder until it loads', async () => {
  const day = getLocalDateKey();
  const cover = 'https://image.yes24.com/sample.jpg';
  localStorageClient.setJson('pokit:diary-assistant:location-consent', false);
  saveCachedDailyRecommendation(day, [
    { category: 'season_book', name: '겨울 산책', author: '작가', reason: '산책에 어울려요.',
      url: 'https://www.yes24.com/product/goods/8', imageUrl: cover },
  ], '', 'ko', currentRecommendationCacheVersion);
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<AssistantRecommendationSheet onClose={jest.fn()} />); });
  try {
    act(() => pressable(tree, 'assistant.sectionReading').props.onPress());
    expect(tree.root.findAllByProps({ testID: 'recommendation-cover-skeleton' }).length).toBeGreaterThan(0);
    const image = tree.root.findByType(Image);
    expect(image.props.source.uri).toBe(cover);
    const cardContent = tree.root.findAll(node =>
      node.type === Image || (String(node.type) === 'Text' && ['겨울 산책', '산책에 어울려요.'].includes(node.props.children))
    );
    expect(cardContent.map(node => node.type === Image ? 'cover' : node.props.children))
      .toEqual(['겨울 산책', 'cover', '산책에 어울려요.']);
    act(() => image.props.onLoad());
    expect(tree.root.findAllByProps({ testID: 'recommendation-cover-skeleton' })).toHaveLength(0);
  } finally {
    act(() => tree.unmount());
  }
});

it('replaces the visible recommendation when the next revision arrives with the sheet open', async () => {
  const day = getLocalDateKey();
  localStorageClient.setJson('pokit:diary-assistant:location-consent', false);
  const prompt = { category: 'daily_prompt' as const, name: '기존 글감', reason: '오늘의 기록', url: null };
  saveCachedDailyRecommendation(day, [prompt], '', 'ko', currentRecommendationCacheVersion, '', 1);
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<AssistantRecommendationSheet onClose={jest.fn()} />); });
  try {
    act(() => pressable(tree, 'assistant.sectionWriting').props.onPress());
    expect(tree.root.findAllByProps({ children: prompt.name }).length).toBeGreaterThan(0);
    act(() => { saveCachedDailyRecommendation(day, [{ ...prompt, name: '새로운 글감' }], '', 'ko', currentRecommendationCacheVersion, '', 2); });
    expect(tree.root.findAllByProps({ children: prompt.name })).toHaveLength(0);
    expect(tree.root.findAllByProps({ children: '새로운 글감' }).length).toBeGreaterThan(0);
    expect(tree.root.findAllByProps({ children: 'assistant.preparingDailyRecommendations' })).toHaveLength(0);
  } finally {
    act(() => tree.unmount());
  }
});

it('opens cached Korean meal listings in Naver Search and keeps direct film links', async () => {
  const day = getLocalDateKey();
  const title = '영화 보고 저녁';
  localStorageClient.setJson('pokit:canvas-events:' + day, [{ id: 'movie', title, time: '19:30' }]);
  localStorageClient.setJson('pokit:assistant:plan-cards:v2:4:ko', { movie: {
    date: day, signature: JSON.stringify([day, title, '19:30', '', '']), card: { question: '', items: [
      { field: 'film', name: '선택한 영화', detail: '', url: 'https://cinema.example.com/movie/1' },
      { field: 'screening', missing: true, name: '', detail: '', url: null },
      { field: 'meal', name: '근처 식당', detail: '', url: 'https://place.map.kakao.com/123', source: {name:'별도 출처',url:'https://example.com/source'} },
    ] },
  } });
  let tree!: ReactTestRenderer;
  try {
    await act(async () => { tree = create(<AssistantRecommendationSheet onClose={jest.fn()} />); });
    const cards = tree.root.findAllByProps({ testID: 'plan-card' });
    const card = cards.at(-1)!;
    expect(card.findAllByProps({ children: 'assistant.planFieldUnavailable' })).toHaveLength(0);
    expect(card.findAllByProps({ children:'별도 출처' })).toHaveLength(0);
    await act(async () => { saveCanvasEvents(day, [{ id: 'movie', title, time: '21:15' }]); });
    expect(card.findAll(node => typeof node.props.children === 'string' && node.props.children.includes('21:15')).length).toBeGreaterThan(0);
    expect(mockPlanInvoke).not.toHaveBeenCalled();
    for (const field of ['film', 'meal']) act(() => card.findAllByProps({ testID: 'plan-link-' + field })[0].props.onPress());
    expect(openWebLink).toHaveBeenCalledWith('https://m.search.naver.com/search.naver?query=' + encodeURIComponent('근처 식당'));
    expect(openWebLink).toHaveBeenCalledWith('https://cinema.example.com/movie/1');
    expect(tree.root.findAllByProps({ testID: 'qa-event_prep' })).toHaveLength(0);
  } finally { act(() => tree?.unmount()); }
});

it.each([
  ['https://map.naver.com/p/search/%EC%84%9C%EC%9A%B8', '서울 광진구 능동로13길 39', '밍글 건대화양점', 'https://m.search.naver.com/search.naver?query='],
  ['https://www.diningcode.com/profile.php?rid=abc123', '', '커피 & 빵 성수점', 'https://m.search.naver.com/search.naver?query='],
  ['https://www.yelp.com/biz/example', 'London', 'Bread & Coffee', 'https://www.google.com/search?q='],
])('opens and saves a cached listing by venue name for %s', async (url, detail, name, search) => {
  const day = getLocalDateKey();
  const title = '화양동 카페에서 작업';
  localStorageClient.setJson('pokit:canvas-events:' + day, [{ id: 'cafe', title, time: '19:30' }]);
  localStorageClient.setJson('pokit:assistant:plan-cards:v2:4:ko', { cafe: {
    date: day, signature: planSignature(day, title), card: { question: '', items: [
      { field: 'workspace', name, detail, url },
    ] },
  } });
  let tree!: ReactTestRenderer;
  try {
    await act(async () => { tree = create(<AssistantRecommendationSheet onClose={jest.fn()} />); });
    act(() => tree.root.findAllByProps({ testID: 'plan-link-workspace' })[0].props.onPress());
    const expected = search + encodeURIComponent(name);
    expect(openWebLink).toHaveBeenCalledWith(expected);
    act(() => pressable(tree, 'assistant.saveToCalendar').props.onPress());
    act(() => tree.root.findAllByProps({ testID: 'confirm-recommendation-date' })[0].props.onPress());
    expect(localStorageClient.getJson('pokit:canvas-events:' + day)).toContainEqual(
      expect.objectContaining({ recommendation: expect.objectContaining({ url: expected, name }) }));
  } finally { act(() => tree?.unmount()); }
});

it('shows the reading row before recommendations arrive and loads the book in the opened section', async () => {
  localStorageClient.setJson('pokit:diary-assistant:location-consent', false);
  let receive!: (value: Awaited<ReturnType<typeof requestDailyRecommendation>>) => void;
  jest.mocked(requestDailyRecommendation).mockImplementationOnce(() => new Promise(done => { receive = done; }));
  let tree!: ReactTestRenderer;
  try {
    await act(async () => { tree = create(<AssistantRecommendationSheet onClose={jest.fn()} />); });
    const reading = () => pressable(tree, 'assistant.sectionReading');
    expect(reading().props.accessibilityState.expanded).toBe(false);
    expect(requestDailyRecommendation).not.toHaveBeenCalled();
    await act(async () => { tree.root.find(node => typeof node.props.onShow === 'function').props.onShow(); });
    act(() => { reading().props.onPress(); });
    expect(reading().props.accessibilityState.expanded).toBe(true);
    const book = { category: 'season_book' as const, name: '새 책', author: '작가', reason: '도서 추천', url: 'https://www.yes24.com/product/goods/8' };
    await act(async () => { receive({ day: getLocalDateKey(), recommendation: book, recommendations: [book] }); });
    expect(reading().props.accessibilityState.expanded).toBe(true);
    expect(tree.root.findAllByProps({ children: book.name }).length).toBeGreaterThan(0);
    expect(requestDailyRecommendation).toHaveBeenCalledTimes(1);
  } finally {
    if (tree) act(() => tree.unmount());
  }
});

it('refreshes the added birthday on sheet entry with an existing daily cache and opens both links', async () => {
  const today = getLocalDateKey();
  const event = { date: today, title: '어머니 생신' };
  const key = 'pokit:assistant:event-preparations:ko';
  localStorageClient.setJson(key, { mom: {
    signature: planSignature(today, event.title), searchQueryVersion: 1,
    name: '준비', reason: '미리 준비하세요.', searchQuery: null,
  } });
  localStorageClient.setJson('pokit:diary-assistant:location-consent', false);
  saveCachedDailyRecommendation(today, [
    { category: 'daily_prompt', name: '오늘의 기록', reason: '기록하세요.', url: null },
  ], '', 'ko', currentRecommendationCacheVersion);
  appendCanvasEvent(today, { title: event.title }, 'mom');
  const gift = 'https://gift.kakao.com/product/123';
  const meal = 'https://app.catchtable.co.kr/ct/shop/example';
  mockPlanToken.mockResolvedValue('test');
  let finish!: () => void;
  const waiting = new Promise<void>(resolve => { finish = resolve; });
  mockPlanInvoke.mockImplementation(async () => {
    await waiting;
    return { data: { plans: [{
    question: '', items: [
      { field: 'gift', name: '찻잔', detail: '선물', url: gift },
      { field: 'meal', name: '가족 식당', detail: '식사', url: meal },
    ],
  }] } };
  });
  let tree!: ReactTestRenderer;
  try {
    await act(async () => { tree = create(<AssistantRecommendationSheet onClose={jest.fn()} />); });
    await act(async () => { tree.root.find(node => typeof node.props.onShow === 'function').props.onShow(); });
    expect(tree.root.findAllByProps({ children: 'assistant.plansUpdating' }).length).toBeGreaterThan(0);
    await act(async () => finish());
    expect(tree.root.findAllByProps({ children: 'assistant.plansUpdating' })).toHaveLength(0);
    expect(mockPlanInvoke).toHaveBeenCalledWith('daily-recommendation', expect.objectContaining({
      body: expect.objectContaining({ mode: 'plan_cards', nearbyArea: '', events: [{ ...event, time: '' }] }),
    }));
    expect(useDeviceEvents).not.toHaveBeenCalled();
    expect(requestDailyRecommendation).not.toHaveBeenCalled();
    act(() => pressable(tree, 'assistant.sectionPlans').props.onPress());
    for (const category of ['gift', 'meal']) {
      await act(async () => tree.root.findAllByProps({ testID: 'plan-link-' + category })[0].props.onPress());
    }
    expect(openWebLink).toHaveBeenCalledWith(gift);
    expect(openWebLink).toHaveBeenCalledWith('https://m.search.naver.com/search.naver?query=' + encodeURIComponent('가족 식당'));
  } finally {
    act(() => tree?.unmount());
    localStorageClient.removeItem(key);
  }
});

it('shows updating only on the sections served by an active recommendation request', async () => {
  const today = getLocalDateKey();
  localStorageClient.setJson('pokit:diary-assistant:location-consent', false);
  let tree!: ReactTestRenderer;
  const busySections = () => [...new Set(tree.root.findAll(node => node.props.accessibilityRole === 'button' &&
    node.props.accessibilityState?.busy && typeof node.props.accessibilityLabel === 'string')
    .map(node => node.props.accessibilityLabel))];
  let finish = () => {};
  try {
    await act(async () => { tree = create(<AssistantRecommendationSheet onClose={jest.fn()} />); });
    expect(busySections()).toHaveLength(0);
    act(() => { finish = startRecommendationActivity(recommendationActivityKey('daily', 'ko', today)); });
    expect(busySections()).toEqual([
      expect.stringContaining('assistant.sectionOuting'),
      expect.stringContaining('assistant.sectionWriting'),
      expect.stringContaining('assistant.sectionReading'),
    ]);
    act(() => { finish(); finish = () => {}; });
    expect(busySections()).toHaveLength(0);
  } finally {
    act(() => { finish(); tree?.unmount(); });
  }
});

it('shows Netflix updating before expansion, reuses this week and saves the official title link', async () => {
  const picks = Array.from({ length: 14 }, (_, i) => i + 1).map(rank => ({title:'Film '+rank, rank, category:'Films (English)',
    reason:{ko:'추천 이유'}, url:'https://www.netflix.com/title/'+rank}));
  mockPlanToken.mockResolvedValue('test');
  const now = new Date();
  const week = chartWeek(now);
  const secondPick = picks[netflixDayIndex(now, week) * 2 + 1];
  const response = { data: { week, picks } };
  let finishRequest!: (value: typeof response) => void;
  mockPlanInvoke.mockReturnValue(new Promise<typeof response>(resolve => { finishRequest = resolve; }));
  let tree!: ReactTestRenderer;
  try {
    await act(async () => { tree = create(<AssistantRecommendationSheet onClose={jest.fn()} />); });
    await act(async () => { tree.root.find(node => typeof node.props.onShow === 'function').props.onShow(); });
    expect(mockPlanInvoke).toHaveBeenCalledWith('daily-recommendation', expect.objectContaining({
      body: expect.objectContaining({ mode: 'netflix_weekly' }),
    }));
    const netflixHeader = () => pressable(tree, 'assistant.netflixSection');
    expect(netflixHeader().props.accessibilityState).toEqual({ expanded: false, busy: true });
    expect(netflixHeader().findAllByProps({ children: 'assistant.plansUpdating' }).length).toBeGreaterThan(0);
    for (let i = 0; i < 2; i++) await act(async () => pressable(tree,'assistant.netflixSection').props.onPress());
    expect(pressable(tree, 'assistant.netflixSection').props.accessibilityState).toEqual({ expanded: false, busy: true });
    expect(tree.root.findAllByProps({ children: 'assistant.plansUpdating' }).length).toBeGreaterThan(0);
    await act(async () => finishRequest(response));
    expect(pressable(tree, 'assistant.netflixSection').props.accessibilityState).toEqual({ expanded: false, busy: false });
    expect(netflixHeader().findAllByProps({ children: 'assistant.plansUpdating' })).toHaveLength(0);
    await act(async () => pressable(tree, 'assistant.netflixSection').props.onPress());
    expect(mockPlanInvoke.mock.calls.filter(([, options]) => options.body.mode === 'netflix_weekly')).toHaveLength(1);
    await act(async () => pressable(tree,'assistant.netflixOpen').props.onPress());
    expect(openWebLink).toHaveBeenCalledWith(secondPick.url, { preferInstalledApp: true });
    act(() => pressable(tree,'assistant.saveToCalendar').props.onPress());
    act(() => tree.root.findAllByProps({testID:'confirm-recommendation-date'})[0].props.onPress());
    expect(localStorageClient.getJson('pokit:canvas-events:'+getLocalDateKey())).toEqual([
      expect.objectContaining({title:secondPick.title,recommendation:expect.objectContaining({url:secondPick.url})}),
    ]);
  } finally {
    act(() => tree?.unmount());
    localStorageClient.removeItem('pokit:netflix-weekly:v1');
    localStorageClient.removeItem('pokit:canvas-events:'+getLocalDateKey());
  }
});

it('opens an exact YouTube link and refreshes music on reopening across midnight without closing the assistant', async () => {
  const cacheKey = 'pokit:music-recommendations:v2:ko';
  localStorageClient.removeItem(cacheKey);
  const picks = [
    { id: 'mockVideo01', title: 'First song', channel: 'First artist', thumbnail: 'https://i.ytimg.com/vi/mockVideo01/hqdefault.jpg' },
    { id: 'mockVideo02', title: 'Second song with an extra long name that does not fit on a single line', channel: 'Second artist with a long channel name', thumbnail: 'https://i.ytimg.com/vi/mockVideo02/hqdefault.jpg' },
    ...[3, 4, 5, 6, 7].map(i => ({
      id: `mockVideo0${i}`, title: `Song ${i}`, channel: `Artist ${i}`,
      thumbnail: `https://i.ytimg.com/vi/mockVideo0${i}/hqdefault.jpg`,
    })),
  ];
  mockPlanToken.mockResolvedValue('test');
  jest.useFakeTimers({ now: new Date('2026-12-06T14:59:59Z') });
  const fetchedAt = new Date().toISOString();
  localStorageClient.setJson(cacheKey, {
    fetchedAt: new Date(Date.now() - 86_400_000).toISOString(), policyVersion: 7, picks,
  });
  mockPlanInvoke.mockResolvedValue({ data: { fetchedAt, policyVersion: 7, picks } });
  const openUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  const closeAssistant = jest.fn();
  let tree!: ReactTestRenderer;
  try {
    await act(async () => { tree = create(<AssistantRecommendationSheet onClose={closeAssistant} />); });
    await act(async () => tree.root.findAll(node => typeof node.props.onShow === 'function')[0].props.onShow());
    expect(pressable(tree, 'assistant.musicHeading').props.accessibilityValue).toEqual({ text: '07' });
    await act(async () => pressable(tree, 'assistant.musicHeading').props.onPress());
    expect(mockPlanInvoke).toHaveBeenCalledWith('music-recommendations', expect.objectContaining({ body: { locale: 'ko', count: 7 } }));
    expect(tree.root.findAllByProps({ children: 'First song' }).length).toBeGreaterThan(0);
    const thumbnails = picks.map(pick =>
      tree.root.findAllByType(Image).find(node => node.props.source?.uri === pick.thumbnail)!,
    );
    const skeletons = (index: number) => {
      const pick = picks[index];
      return pressable(tree, `${pick.title}, ${pick.channel}, assistant.musicYouTubeOpen`)
        .findAllByProps({ testID: 'music-thumbnail-skeleton' }).length;
    };
    expect(skeletons(0)).toBeGreaterThan(0);
    expect(skeletons(1)).toBeGreaterThan(0);
    act(() => thumbnails[0].props.onDisplay());
    expect(skeletons(0)).toBe(0);
    expect(skeletons(1)).toBeGreaterThan(0);
    act(() => thumbnails[1].props.onError());
    expect(skeletons(1)).toBe(0);
    for (const [text, lines] of [[picks[1].title, 3], [picks[1].channel, 1]] as const) {
      expect(tree.root.findAllByProps({ children: text }).some(node =>
        node.props.numberOfLines === lines && node.props.ellipsizeMode === 'tail' && node.props.accessibilityLabel === text,
      )).toBe(true);
    }
    await act(async () => pressable(tree, `${picks[1].title}, ${picks[1].channel}, assistant.musicYouTubeOpen`).props.onPress());
    expect(openUrl).toHaveBeenCalledWith('https://www.youtube.com/watch?v=mockVideo02');
    const gallery = tree.root.findByProps({ testID: 'assistant-recommendation-gallery' });
    const closeGallery = gallery.findAll(node => node.props.accessibilityLabel === 'common.close' && typeof node.props.onPress === 'function')[0];
    act(() => closeGallery.props.onPress());
    expect(tree.root.findAllByProps({ testID: 'assistant-recommendation-gallery' })).toHaveLength(0);
    expect(tree.root.findByProps({ testID: 'assistant-recommendation-sheet' }).props.pointerEvents).toBe('auto');
    const musicRequestCount = () => mockPlanInvoke.mock.calls.filter(([name]) => name === 'music-recommendations').length;
    expect(musicRequestCount()).toBe(1);

    const nextPicks = picks.map(pick => ({ ...pick, title: 'New day · ' + pick.title }));
    jest.setSystemTime(new Date('2026-12-06T15:00:01Z'));
    mockPlanInvoke.mockResolvedValue({ data: { fetchedAt: new Date().toISOString(), policyVersion: 7, picks: nextPicks } });
    await act(async () => pressable(tree, 'assistant.musicHeading').props.onPress());
    expect(closeAssistant).not.toHaveBeenCalled();
    expect(musicRequestCount()).toBe(2);
    expect(tree.root.findAllByProps({ children: picks[0].title })).toHaveLength(0);
    for (const pick of nextPicks) {
      expect(tree.root.findAllByProps({ children: pick.title }).length).toBeGreaterThan(0);
    }
  } finally {
    act(() => tree?.unmount());
    openUrl.mockRestore();
    localStorageClient.removeItem(cacheKey);
    jest.useRealTimers();
  }
});

it('preserves the three Seoul districts and replaces both food lists on a neighborhood refresh', async () => {
  const keys = 'pokit:diary-assistant:';
  localStorageClient.setJson(keys + 'location-consent', true);
  localStorageClient.setJson(keys + 'general-place-region', '서울');
  const food = (category: 'restaurant' | 'cafe', name: string) => ({
    category, name, reason: '추천', nearbyArea: '서울 종로구', url: 'https://example.com/' + name,
  });
  localStorageClient.setJson(keys + 'recommendation-neighborhood:ko', {
    area: '서울 종로구', picks: [food('restaurant', '이전 식당'), food('cafe', '이전 카페')],
  });
  jest.mocked(readNearbyArea).mockResolvedValue('서울 성동구');
  jest.mocked(requestNeighborhoodFood).mockResolvedValue([
    food('restaurant', '새 식당'), food('restaurant', '두 번째 식당'), food('cafe', '새 카페'),
  ]);
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<AssistantRecommendationSheet onClose={jest.fn()} />); });
  const titles = () => tree.root.findAll(node => String(node.type) === 'Text' &&
    typeof node.props.children === 'string' && / · [가-힣]+구$/.test(node.props.children)).map(node => node.props.children as string);
  act(() => { pressable(tree, 'assistant.sectionOuting').props.onPress(); });
  const seoulLabel = tree.root.findByProps({ children: 'assistant.seoulBasis' });
  const archIcons = tree.root.findAllByType(Image).filter(node => node.props.source === require('./outing-arch.webp'));
  expect(archIcons).toHaveLength(1);
  expect(seoulLabel.parent?.children).toEqual([seoulLabel, archIcons[0]]);
  const before = titles();
  expect(new Set(before.map(value => value.split(' · ')[1])).size).toBe(3);
  expect(before).toHaveLength(3);
  await act(async () => { pressable(tree, 'assistant.useCurrentLocation').props.onPress(); });
  expect(titles()).toEqual(before);
  for (const name of ['새 식당', '새 카페']) expect(tree.root.findAllByProps({ children: name }).length).toBeGreaterThan(0);
  for (const name of ['이전 식당', '이전 카페']) expect(tree.root.findAllByProps({ children: name })).toHaveLength(0);
  act(() => tree.unmount());
});

it('publishes work advice and its venue together and never shows the old preparation search', async () => {
  const day = getLocalDateKey();
  const event = { date: day, title: '광주 동명동에서 작업' };
  const key = 'pokit:assistant:event-preparations:ko';
  const old = { name: '노트북 작업 집중력 높이는 방법', reason: '작업 준비물', searchQuery: '노트북 준비물' };
  localStorageClient.setJson(key, { studio: { ...old, signature: planSignature(day, event.title), workPlaceChecked: true } });
  localStorageClient.setJson('pokit:diary-assistant:location-consent', false);
  appendCanvasEvent(day, { title: event.title }, 'studio');
  saveCachedDailyRecommendation(day, [{ category: 'event_prep', event, ...old, url: null }], '', 'ko', currentRecommendationCacheVersion);
  const venue = { category: 'work_place', event, name: '동명 작업 카페', nearbyArea: '광주 동명동', reason: '개인 작업석이 있어요.', url: 'https://place.map.kakao.com/1234' };
  const advice = '방문 전 노트북 이용 시간을 확인해요.';
  mockPlanToken.mockResolvedValue('test');
  let finish!: () => void;
  const waiting = new Promise<void>(resolve => { finish = resolve; });
  mockPlanInvoke.mockImplementation(async () => {
    await waiting;
    return { data: { plans: [{ question: '', items: [{ field: 'workspace', name: venue.name, detail: advice, url: venue.url }] }] } };
  });
  let tree!: ReactTestRenderer;
  try {
    await act(async () => { tree = create(<AssistantRecommendationSheet onClose={jest.fn()} />); });
    await act(async () => { tree.root.find(node => typeof node.props.onShow === 'function').props.onShow(); });
    const session = pressable(tree, 'assistant.sectionPlans');
    if (!session.props.accessibilityState.expanded) act(() => session.props.onPress());
    expect(tree.root.findAllByProps({ children: old.name })).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'qa-event_prep' })).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'plan-link-workspace' })).toHaveLength(0);
    await act(async () => { finish(); });
    expect(mockPlanInvoke.mock.calls.filter(([, options]) => options.body.mode === 'plan_cards')).toHaveLength(1);
    expect(mockPlanInvoke.mock.calls.some(([, options]) => options.body.mode === 'recommendation_photo' && options.body.name === venue.name)).toBe(false);
    expect(requestDailyRecommendation).not.toHaveBeenCalled();
    expect(tree.root.findAllByProps({ children: venue.name }).length).toBeGreaterThan(0);
    expect(tree.root.findAll(node => typeof node.props.children === 'string' && node.props.children.includes(advice)).length).toBeGreaterThan(0);
    expect(tree.root.findAllByProps({ testID: 'qa-event_prep' })).toHaveLength(0);
    await act(async () => tree.root.findAllByProps({ testID: 'plan-link-workspace' })[0].props.onPress());
    expect(openWebLink).toHaveBeenCalledWith('https://m.search.naver.com/search.naver?query=' + encodeURIComponent(venue.name));
  } finally {
    act(() => tree?.unmount());
    localStorageClient.removeItem(key);
  }
});

it('refreshes both Sunday application events from advice-only cards to linked workspaces and meals', async () => {
  jest.useFakeTimers().setSystemTime(new Date(2026, 11, 20, 11));
  const day = '2026-12-20';
  const events = [
    { id:'postings', title:'공고 확인 및\n이력서 제출' },
    { id:'resume', title:'이력서 준비 할 수 있는데 까지 다하고 제출' },
  ];
  const oldKey = 'pokit:assistant:plan-cards:v2:3:ko';
  saveCachedDailyRecommendation(day, [], '', 'ko', currentRecommendationCacheVersion);
  localStorageClient.setJson('pokit:diary-assistant:location-consent', true);
  localStorageClient.setJson('pokit:canvas-events:' + day, events);
  localStorageClient.setJson('pokit:assistant:plan-card-policy:v2', 3);
  localStorageClient.setJson(oldKey, Object.fromEntries(events.map(({id,title}) => [id,{
    date:day, signature:planSignature(day,title),
    card:{question:'',items:[{field:'next_step',name:'이전 조언',detail:'',url:null}]},
  }])));
  jest.mocked(readNearbyArea).mockResolvedValueOnce('서울 성동구 성수동');
  mockPlanToken.mockResolvedValue('test');
  const search = (name: string) => 'https://m.search.naver.com/search.naver?query=' + encodeURIComponent(name);
  mockPlanInvoke.mockResolvedValue({data:{plans:[{question:'',items:[
    {field:'workspace',name:'동네 서재',detail:'',url:search('동네 서재')},
    {field:'meal',name:'동네 식당',detail:'',url:search('동네 식당')},
    {field:'next_step',name:'새 조언',detail:'',url:null},
  ]}]}});
  let tree!: ReactTestRenderer;
  try {
    await act(async () => { tree = create(<AssistantRecommendationSheet onClose={jest.fn()} />); });
    await act(async () => { tree.root.find(node => typeof node.props.onShow === 'function').props.onShow(); });
    const section = pressable(tree, 'assistant.sectionPlans');
    if (!section.props.accessibilityState.expanded) act(() => section.props.onPress());
    const requests = mockPlanInvoke.mock.calls.filter(([,opts]) => opts.body.mode === 'plan_cards');
    expect(requests.map(([,opts]) => opts.body.events[0].title).sort()).toEqual(events.map(e=>e.title).sort());
    for (const [,opts] of requests) {
      expect(opts.body).toMatchObject({day,mode:'plan_cards',nearbyArea:'서울 성동구 성수동'});
    }
    for (const field of ['workspace','meal']) {
      const links = tree.root.findAllByProps({testID:'plan-link-'+field});
      expect(links.length).toBeGreaterThanOrEqual(2);
      await act(async () => links[0].props.onPress());
      expect(openWebLink).toHaveBeenCalledWith(search(field === 'workspace' ? '동네 서재' : '동네 식당'));
    }
    expect(tree.root.findAllByProps({children:'이전 조언'})).toHaveLength(0);
  } finally {
    act(() => tree?.unmount());
    localStorageClient.removeItem('pokit:canvas-events:' + day);
    localStorageClient.removeItem(oldKey);
    mockPlanInvoke.mockReset();
    jest.useRealTimers();
  }
});

it('can retry a cached regional search and replace it with the verified workspace', async () => {
  const day = getLocalDateKey();
  const title = '면접 준비';
  const area = '서울 성동구 성수동';
  const search = 'https://m.search.naver.com/search.naver?query=';
  const name = '성수 작업실';
  localStorageClient.setJson('pokit:diary-assistant:location-consent', true);
  localStorageClient.setJson('pokit:canvas-events:' + day, [{ id:'prep', title }]);
  localStorageClient.setJson('pokit:assistant:plan-cards:v2:4:ko', {prep:{
    date:day, signature:planSignature(day, title), card:{ question:'', workspaceFallback:true, items:[
      {field:'workspace', name:area+' 카페 검색', detail:'매장을 확인하지 못했어요.',url:search+encodeURIComponent(area+' 카페 검색')},
    ] },
  }});
  jest.mocked(readNearbyArea).mockResolvedValueOnce(area);
  mockPlanToken.mockResolvedValueOnce('test');
  mockPlanInvoke.mockResolvedValueOnce({data:{plans:[{question:'',items:[
    {field:'workspace',name,detail:'',url:search+encodeURIComponent(name)},
  ]}]}});
  let tree!: ReactTestRenderer;
  try {
    await act(async () => { tree = create(<AssistantRecommendationSheet onClose={jest.fn()} />); });
    const section = pressable(tree, 'assistant.sectionPlans');
    if (!section.props.accessibilityState.expanded) act(() => section.props.onPress());
    await act(async () => pressable(tree, 'assistant.planRetryAction').props.onPress());
    expect(mockPlanInvoke).toHaveBeenCalledWith('daily-recommendation',expect.objectContaining({
      body:expect.objectContaining({mode:'plan_cards',nearbyArea:area}),
    }));
    expect(tree.root.findAllByProps({children:name}).length).toBeGreaterThan(0);
    expect(tree.root.findAllByProps({children:'assistant.planRetryAction'})).toHaveLength(0);
  } finally { act(() => tree?.unmount()); }
});
