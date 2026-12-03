import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { CalendarPlansPanel } from './CalendarRangePlans';
import { calendarNoteStyle } from '../model/calendarNoteStyle';

const mockPresentPaywall = jest.fn(async () => 'cancelled');
let mockIsPro = true;

jest.mock('./usePremiumPackPaywall', () => ({ usePremiumPackPaywall: () => ({ present: mockPresentPaywall, modal: null }) }));
jest.mock('@features/subscriptions/model/subscriptionStore', () => ({
  selectIsPro: () => mockIsPro,
  useSubscriptionStore: { getState: () => ({}) },
}));
jest.mock('@shared/lib/storage/localStorageClient', () => ({ localStorageClient: { getJson: jest.fn(), setJson: jest.fn() } }));
jest.mock('@shared/lib/i18n', () => ({ useTranslation: () => ({ locale: 'ko', t: (key: string) => key }) }));
jest.mock('@shared/ui/themed-text', () => ({ ThemedText: jest.requireActual('react-native').Text }));
jest.mock('@shared/ui/themed-text-input', () => ({ ThemedTextInput: jest.requireActual('react-native').TextInput }));
jest.mock('@shared/ui/paper-grain', () => ({ PaperGrain: () => null }));
jest.mock('react-native-reanimated', () => {
  const transition = { duration: () => transition, withInitialValues: () => transition, reduceMotion: () => transition };
  return { __esModule: true, default: { View: jest.requireActual('react-native').View }, FadeInDown: transition, FadeOutUp: transition, LinearTransition: transition, ReduceMotion: { System: 'system' } };
});

let tree: ReactTestRenderer;

function button(label: string) {
  return tree.root.findAll(node => node.props.accessibilityLabel === label && typeof node.props.onPress === 'function')[0];
}

beforeEach(() => {
  mockIsPro = true;
  mockPresentPaywall.mockClear();
  act(() => {
    tree = create(<CalendarPlansPanel theme={calendarNoteStyle('poster-collection-06')} month={new Date(2026, 11, 1)}
      plans={[]} onSave={jest.fn()} open maxHeight={550} topInset={50} />);
  });
  act(() => button('새 계획').props.onPress());
  act(() => button('파스텔 색상 더 보기 · Pro').props.onPress());
});

afterEach(() => act(() => tree.unmount()));

it.each(['형광펜 색 2', '파스텔 색상 더 보기 1'])('closes the palette and keeps the chosen draft color for %s', async label => {
  expect(tree.root.findAllByProps({ accessibilityLabel: '계획 이름' })).toHaveLength(0);
  await act(async () => button(label).props.onPress());
  expect(button('파스텔 색상 더 보기 · Pro').props.accessibilityState.expanded).toBe(false);
  expect(tree.root.findAllByProps({ accessibilityLabel: '계획 이름' }).length).toBeGreaterThan(0);
  if (label.startsWith('파스텔')) act(() => button('파스텔 색상 더 보기 · Pro').props.onPress());
  expect(button(label).props.accessibilityState.checked).toBe(true);
});

it('keeps the palette open when the user dismisses the Pro paywall', async () => {
  mockIsPro = false;
  await act(async () => button('파스텔 색상 더 보기 1').props.onPress());
  expect(mockPresentPaywall).toHaveBeenCalledTimes(1);
  expect(button('파스텔 색상 더 보기 · Pro').props.accessibilityState.expanded).toBe(true);
  expect(button('파스텔 색상 더 보기 1').props.accessibilityState.checked).toBe(false);
});
