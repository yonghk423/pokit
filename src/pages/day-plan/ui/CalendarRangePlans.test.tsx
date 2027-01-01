import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { CalendarPlansPanel } from './CalendarRangePlans';
import { clearPokitLocalStorage, localStorageClient } from '@shared/lib/storage/localStorageClient';
import { initializeDiaryWritingGuide, markCalendarPanelOpened } from '@shared/lib/storage/diaryWritingGuideStorage';
import { DiaryWritingGuide } from './DiaryWritingGuide';
import { calendarNoteStyle } from '../model/calendarNoteStyle';

const mockPresentPaywall = jest.fn(async () => 'cancelled');
let mockIsPro = true;

jest.mock('./usePremiumPackPaywall', () => ({ usePremiumPackPaywall: () => ({ present: mockPresentPaywall, modal: null }) }));
jest.mock('@features/subscriptions/model/subscriptionStore', () => ({
  selectIsPro: () => mockIsPro,
  useSubscriptionStore: { getState: () => ({}) },
}));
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
  act(() => button('파스텔 색상 더 보기').props.onPress());
});

afterEach(() => act(() => tree.unmount()));
afterEach(clearPokitLocalStorage);

it('guides the whole new-plan label, then the real form and the saved item', () => {
  initializeDiaryWritingGuide();
  const save = jest.fn();
  const complete = jest.fn();
  const screen = (open: boolean) => <CalendarPlansPanel key="tour" theme={calendarNoteStyle('basic-cream')}
    month={new Date(2026, 11, 1)} plans={[]} onSave={save} open={open} maxHeight={380} topInset={12} onTutorialComplete={complete} />;
  const find = (testID: string) => tree.root.findByProps({ testID });
  act(() => tree.update(screen(false)));
  act(() => markCalendarPanelOpened('plans'));
  expect(tree.root.findAllByType(DiaryWritingGuide)).toHaveLength(0);
  act(() => tree.update(screen(true)));
  expect(find('calendar-tutorial-plan')).toBeDefined();
  const label = tree.root.findByType(DiaryWritingGuide);
  expect(label.props.step).toBe('plan');
  expect(label.parent?.props.style.paddingHorizontal).toBeGreaterThan(0);
  expect(save).not.toHaveBeenCalled();
  act(() => button('새 계획').props.onPress());
  expect(find('calendar-tutorial-dates')).toBeDefined();
  expect(tree.root.findAllByType(DiaryWritingGuide)).toHaveLength(0);
  act(() => tree.root.findByProps({ accessibilityLabel: '계획 이름' }).props.onChangeText('산책'));
  const submit = tree.root.findAll(node => node.props.accessibilityState?.disabled === false &&
    node.props.accessibilityRole === 'button' && typeof node.props.onPress === 'function')[0];
  act(() => submit.props.onPress());
  expect(save).toHaveBeenCalledWith([expect.objectContaining({ name: '산책', visibleOnCalendar: true })]);
  expect(find('calendar-tutorial-saved')).toBeDefined();
  expect(localStorageClient.getJson('pokit:calendar-plans-tutorial:v1')).toBe(true);
  expect(complete).not.toHaveBeenCalled();
  act(() => find('calendar-tutorial-next').props.onPress());
  expect(complete).toHaveBeenCalledTimes(1);
  expect(tree.root.findAllByProps({ testID: 'calendar-tutorial-saved' })).toHaveLength(0);
});

it.each([false, true])('offers the empty plan tour on the first visit only (upgrade=%s)', upgrade => {
  if (upgrade) localStorageClient.setItemRaw('pokit:calendar-plans-opened-v1', 'opened');
  initializeDiaryWritingGuide();
  const screen = (open: boolean) => <CalendarPlansPanel key="firstVisit" theme={calendarNoteStyle('basic-cream')}
    month={new Date(2026, 11, 1)} plans={[]} onSave={jest.fn()} open={open} maxHeight={380} topInset={12} />;
  act(() => tree.update(screen(false)));
  act(() => markCalendarPanelOpened('plans'));
  act(() => tree.update(screen(true)));
  expect(button('새 계획')).toBeDefined();
  expect(tree.root.findAllByType(DiaryWritingGuide)).toHaveLength(upgrade ? 0 : 1);
  act(() => tree.update(screen(false)));
  act(() => tree.update(screen(true)));
  expect(tree.root.findAllByType(DiaryWritingGuide)).toHaveLength(0);
});

it.each(['형광펜 색 2', '파스텔 색상 더 보기 1'])('closes the palette and keeps the chosen draft color for %s', async label => {
  expect(tree.root.findAllByProps({ accessibilityLabel: '계획 이름' })).toHaveLength(0);
  await act(async () => button(label).props.onPress());
  expect(button('파스텔 색상 더 보기').props.accessibilityState.expanded).toBe(false);
  expect(tree.root.findAllByProps({ accessibilityLabel: '계획 이름' }).length).toBeGreaterThan(0);
  if (label.startsWith('파스텔')) act(() => button('파스텔 색상 더 보기').props.onPress());
  expect(button(label).props.accessibilityState.checked).toBe(true);
});

it('allows pastel colors without a purchase', async () => {
  mockIsPro = false;
  await act(async () => button('파스텔 색상 더 보기 1').props.onPress());
  expect(mockPresentPaywall).not.toHaveBeenCalled();
  expect(button('파스텔 색상 더 보기').props.accessibilityState.expanded).toBe(false);
  act(() => button('파스텔 색상 더 보기').props.onPress());
  expect(button('파스텔 색상 더 보기 1').props.accessibilityState.checked).toBe(true);
});
