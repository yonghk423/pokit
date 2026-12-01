import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { clearCachedDailyRecommendation, currentRecommendationCacheVersion, kstDayKey, saveCachedDailyRecommendation } from './cache';
import { readNearbyArea } from './nearbyArea';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { AssistantRecommendationSheet } from './AssistantRecommendationSheet';
import { requestDailyRecommendation } from './requestDailyRecommendation';
import { openWebLink } from '@shared/lib/url/openWebLink';

const mockNavigate = jest.fn();
jest.mock('./nearbyArea', () => ({ readNearbyArea: jest.fn() }));
jest.mock('@shared/ui/icon-symbol', () => ({ IconSymbol: 'Icon' }));
jest.mock('react-native-reanimated', () => {
  const native = jest.requireActual('react-native');
  const react = jest.requireActual('react');
  return {
    __esModule: true,
    default: { View: native.View },
    Easing: native.Easing,
    ReduceMotion: { System: 'system' },
    runOnJS: (fn: (...args: unknown[]) => unknown) => fn,
    useSharedValue: (value: number) => react.useRef({ value }).current,
    useAnimatedStyle: (style: () => object) => style(),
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
jest.mock('@shared/lib/i18n', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('@shared/ui/app-modal', () => ({ AppModal: 'Modal' }));
jest.mock('@shared/ui/themed-text', () => ({ ThemedText: 'Text' }));
jest.mock('@shared/lib/url/openWebLink', () => ({ openWebLink: jest.fn().mockResolvedValue(true) }));
jest.mock('./requestDailyRecommendation', () => ({
  requestDailyRecommendation: jest.fn(),
  cleanAssistantCopy: (value: string) => value,
}));

function pressable(tree: ReactTestRenderer, label: string) {
  const text = [...tree.root.findAll(node => node.props.children === label)].at(-1);
  let node = text?.parent ?? null;
  while (node && typeof node.props.onPress !== 'function') node = node.parent;
  if (!node) throw new Error(label);
  return node;
}

beforeEach(() => {
  jest.clearAllMocks();
  localStorageClient.removeItem('pokit:diary-assistant:location-consent');
  clearCachedDailyRecommendation();
});

it('retries a failed load and opens the matching detail for each recommendation', async () => {
  const close = jest.fn();
  const date = '2026-11-29';
  const url = 'https://example.com/gifts/tea';
  jest.mocked(requestDailyRecommendation).mockRejectedValueOnce(Error('offline')).mockResolvedValueOnce({
    day: date, recommendation: null, recommendations: [
      { category: 'birthday', event: { date, title: '생신' }, name: '차', reason: '따뜻한 차를 즐기세요.', url },
      { category: 'next_book', source: 'shelf', bookId: '2', finishedId: '1', completedAt: 1, name: '데미안', author: '헤르만 헤세', reason: '이어서 읽어 보세요.', url: 'pokit://library?bookId=2' },
    ],
  });
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<AssistantRecommendationSheet onClose={close} />); });
  expect(requestDailyRecommendation).not.toHaveBeenCalled();
  await act(async () => { tree.root.find(node => typeof node.props.onShow === 'function').props.onShow(); });
  expect(requestDailyRecommendation).not.toHaveBeenCalled();
  await act(async () => { pressable(tree, 'assistant.skipArea').props.onPress(); });
  await act(async () => { pressable(tree, 'common.retry').props.onPress(); });
  expect(tree.root.findAll(node => node.props.children === 'assistant.todayRecommendations').length).toBeGreaterThan(0);
  await act(async () => { pressable(tree, 'assistant.details').props.onPress(); });
  expect(openWebLink).toHaveBeenCalledWith(url);
  expect(tree.root.findAll(node => node.props.children === 'assistant.openShelf')).toHaveLength(0);
  act(() => { pressable(tree, 'assistant.sectionReading').props.onPress(); });
  expect(tree.root.findAll(node => node.props.children === 'assistant.details')).toHaveLength(0);
  act(() => { pressable(tree, 'assistant.openShelf').props.onPress(); });
  expect(close).toHaveBeenCalledTimes(1);
  expect(mockNavigate).toHaveBeenCalledWith({ pathname: '/(tabs)/library', params: { bookId: '2' } });
  act(() => tree.unmount());
});


it('remembers skipping location and lets the header enable it for later visits', async () => {
  jest.mocked(requestDailyRecommendation).mockResolvedValue({ day: '2026-11-29', recommendation: null, recommendations: [] });
  jest.mocked(readNearbyArea).mockResolvedValue('부산 해운대구');
  let tree!: ReactTestRenderer;
  async function show() {
    await act(async () => { tree = create(<AssistantRecommendationSheet onClose={jest.fn()} />); });
    await act(async () => { tree.root.find(node => typeof node.props.onShow === 'function').props.onShow(); });
  }
  const prompt = () => tree.root.findAll(node => node.props.children === 'assistant.locationPrompt');
  await show();
  expect(prompt()).not.toHaveLength(0);
  await act(async () => {
    tree.root.find(node => typeof node.props.onPress === 'function' && node.props.children?.props?.children === 'assistant.skipArea').props.onPress();
  });
  act(() => tree.unmount());

  await show();
  expect(prompt()).toHaveLength(0);
  expect(readNearbyArea).not.toHaveBeenCalled();
  expect(requestDailyRecommendation).toHaveBeenLastCalledWith(undefined, '');
  await act(async () => { tree.root.findAllByProps({ testID: 'assistant-enable-location' })[0].props.onPress(); });
  expect(prompt()).not.toHaveLength(0);
  expect(readNearbyArea).not.toHaveBeenCalled();
  await act(async () => {
    tree.root.find(node => typeof node.props.onPress === 'function' && node.props.children?.props?.children === 'assistant.useArea').props.onPress();
  });
  expect(readNearbyArea).toHaveBeenLastCalledWith(true);
  expect(requestDailyRecommendation).toHaveBeenLastCalledWith(undefined, '부산 해운대구');
  act(() => tree.unmount());

  await show();
  expect(prompt()).toHaveLength(0);
  expect(readNearbyArea).toHaveBeenLastCalledWith(false);
  act(() => tree.unmount());
});

it('renders a cached recommendation immediately without waiting for location or network', async () => {
  const today = kstDayKey();
  localStorageClient.setJson('pokit:diary-assistant:location-consent', true);
  saveCachedDailyRecommendation(today, [
    { category: 'birthday', event: { date: today, title: '엄마 생신' }, name: '배 향 티백 세트', reason: '향이 좋은 차예요.', url: 'https://smartstore.naver.com/tea/products/1' },
  ], '서울 강남구', 'ko', currentRecommendationCacheVersion);
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<AssistantRecommendationSheet onClose={jest.fn()} />); });
  await act(async () => { tree.root.find(node => typeof node.props.onShow === 'function').props.onShow(); });
  expect(readNearbyArea).not.toHaveBeenCalled();
  expect(requestDailyRecommendation).not.toHaveBeenCalled();
  expect(tree.root.findAll(node => node.props.children === '배 향 티백 세트').length).toBeGreaterThan(0);
  expect(tree.root.findAllByProps({ testID: 'assistant-enable-location' })).toHaveLength(0);
  act(() => tree.unmount());
});

it('labels general picks shown when there are no personal records', async () => {
  const today = kstDayKey();
  localStorageClient.setJson('pokit:diary-assistant:location-consent', false);
  const book = 'https://www.yes24.com/product/goods/8';
  saveCachedDailyRecommendation(today, [
    { category: 'daily_prompt', name: '창밖 풍경 찍기', reason: '오늘 하늘을 남겨 보세요.', url: null },
    { category: 'season_idea', name: '군고구마 먹기', reason: '따뜻한 간식이 좋아요.', url: null },
    { category: 'season_book', name: '겨울 책', author: 'B', reason: '긴 밤에 읽기 좋아요.', url: book },
    { category: 'nearby_place', name: '서울숲', reason: '산책하기 좋아요.', url: 'https://example.com/park', nearbyArea: '서울 성동구' },
    { category: 'restaurant', name: '성수 국밥', reason: '국물이 진해요.', url: 'https://example.com/restaurant', nearbyArea: '서울 성동구' },
    { category: 'cafe', name: '성수 커피', reason: '창가가 좋아요.', url: 'https://example.com/cafe', nearbyArea: '서울 성동구' },
    { category: 'performance', name: '겨울 공연', reason: '이번 주에 해요.', url: 'https://tickets.example.com/events/winter-concert', nearbyArea: '서울 성동구' },
  ], '', 'ko', currentRecommendationCacheVersion);
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<AssistantRecommendationSheet onClose={jest.fn()} />); });
  const shown = (text: string) => tree.root.findAll(node => node.props.children === text).length > 0;
  for (const label of ['assistant.nearbyPlace', 'assistant.restaurant', 'assistant.cafe', 'assistant.performance']) {
    expect(shown(label)).toBe(true);
  }
  expect(shown('assistant.sectionPlans')).toBe(false);
  expect(shown('assistant.dailyPrompt')).toBe(false);
  act(() => { pressable(tree, 'assistant.sectionWriting').props.onPress(); });
  for (const label of ['assistant.dailyPrompt', 'assistant.seasonIdea']) {
    expect(shown(label)).toBe(true);
  }
  expect(shown('assistant.seasonBook')).toBe(false);
  act(() => { pressable(tree, 'assistant.sectionReading').props.onPress(); });
  expect(shown('assistant.seasonBook')).toBe(true);
  await act(async () => { pressable(tree, 'assistant.viewBook').props.onPress(); });
  expect(openWebLink).toHaveBeenCalledWith(book);
  act(() => tree.unmount());
});
