import 'react-native-gesture-handler/jestSetup';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { AppState, Text } from 'react-native';
import { AppPresentationReadyContext } from '@shared/lib/app-presentation';
import { canStartGuide, initializeFirstInstallGuides } from '@shared/lib/storage/firstInstallGuides';
import { clearPokitLocalStorage, localStorageClient } from '@shared/lib/storage/localStorageClient';
import { libraryBooksKey, type Book } from '@entities/day-plan/lib/libraryBooks';
import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';
import { LibraryReviewPaper, ReviewPaperButton } from '@pages/day-plan/ui/LibraryReviewPaper';
import { libraryStarterBook } from '../config/libraryStarterBook';
import { publicBook } from '../config/village';
import Library from '../../../../app/(tabs)/library';
import { LibraryPicker } from './LibraryPicker';
import { ReadingGuide, VillageGuide } from './ReadingGuide';

let mockFocused = true;
jest.mock('expo-router', () => ({
  useRouter: () => ({}), useLocalSearchParams: () => ({}), useFocusEffect: jest.fn(),
  useIsFocused: () => mockFocused,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ left: 0, right: 0, top: 0, bottom: 12 }),
  SafeAreaView: jest.requireActual('react-native').View,
}));
jest.mock('react-native-gesture-handler', () => ({
  Gesture: jest.requireActual('react-native-gesture-handler').Gesture,
  GestureDetector: jest.requireActual('react-native').View,
}));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'), useReducedMotion: () => true,
}));
jest.mock('@features/subscriptions/model/subscriptionStore', () => ({
  useSubscriptionStore: Object.assign(() => false, { subscribe: jest.fn() }),
}));
jest.mock('@features/library-share/LibraryShareSheet', () => ({}));
jest.mock('@pages/day-plan/ui/usePremiumPackPaywall', () => ({ usePremiumPackPaywall: () => ({ modal: null }) }));
jest.mock('@pages/day-plan/ui/LibraryReadingSummary', () => ({
  LibraryReadingSummary: () => null, ReadingIcon: () => null, ProLabel: () => null,
}));
jest.mock('@pages/day-plan/ui/LibraryReadingLog', () => ({}));
jest.mock('@pages/day-plan/ui/LibraryReviewPaper', () => ({ LibraryReviewPaper: () => null, ReviewPaperButton: () => null }));
jest.mock('@shared/ui/app-modal', () => ({ AppModal: jest.requireActual('react-native').View }));
jest.mock('@shared/ui/icon-symbol', () => ({ IconSymbol: () => null }));
jest.mock('@shared/ui/themed-text', () => ({ ThemedText: jest.requireActual('react-native').Text }));
jest.mock('@shared/ui/paper-grain', () => ({ PaperGrain: () => null }));
jest.mock('expo-image', () => ({ Image: jest.requireActual('react-native').Image }));
jest.mock('./LibraryPicker', () => ({ LibraryPicker: () => null }));
jest.mock('./AppleBookPicker', () => ({}));

const previousState = AppState.currentState;
let tree: ReactTestRenderer | undefined;
function render(screen = <Library />, ready = true) {
  const next = <AppPresentationReadyContext.Provider value={ready}>{screen}</AppPresentationReadyContext.Provider>;
  act(() => {
    if (tree) tree.update(next);
    else tree = create(next);
  });
}
const guide = () => tree!.root.findAllByType(ReadingGuide)[0]?.props;
const books = () => localStorageClient.getJson<Book[]>(libraryBooksKey);
function press(label: string) {
  const button = tree!.root.findAllByProps({ accessibilityLabel: label }).find(node => node.props.onPress);
  act(() => button!.props.onPress());
}
beforeEach(() => { AppState.currentState = 'active'; });
afterEach(async () => {
  act(() => tree?.unmount());
  tree = undefined;
  mockFocused = true;
  AppState.currentState = previousState;
  await clearPokitLocalStorage();
});

it('does not prompt an existing installation even if the shelf is empty', () => {
  localStorageClient.setItemRaw('pokit:settings', '{}');
  expect(initializeFirstInstallGuides()).toBe(false);
  render();
  expect(guide()).toBeUndefined();
  expect(books()).toBeNull();
  render(<VillageGuide locale="ko" />);
  expect(guide()).toBeUndefined();
});

it('waits for the visible shelf and keeps the first review when the reader selects the same edition again', () => {
  initializeFirstInstallGuides();
  render(<Library />, false);
  expect(guide()).toBeUndefined();
  mockFocused = false;
  render();
  expect(canStartGuide('library')).toBe(true);
  expect(books()).toBeNull();
  mockFocused = true;
  render();
  expect(guide().step).toBe('sample');
  expect(canStartGuide('library')).toBe(false);
  const starter = libraryStarterBook('ko', getLocalDateKey().slice(0, 7));
  expect(books()).toEqual([starter]);
  expect(starter.title).toBe('어린 왕자');
  expect(starter.reading).toBeUndefined();
  press('책 열기');
  const review = tree!.root.findByType(LibraryReviewPaper);
  expect(review.props.value).toBe('');
  act(() => review.props.onChangeText('장미를 생각했다.'));
  act(() => tree!.root.findAllByType(ReviewPaperButton).find(button => button.props.variant === 'save')!.props.onPress());
  expect(guide().step).toBe('search');
  press('책 검색');
  expect(guide()).toBeUndefined();
  const picker = tree!.root.findByType(LibraryPicker).props;
  expect(picker.section).toBe('search');
  act(() => {
    picker.onSelect(publicBook(starter));
    picker.onClose();
  });
  expect(books()).toEqual([{ ...starter, review: '장미를 생각했다.', updatedAt: expect.any(Number) }]);
  expect(guide()).toBeUndefined();
  expect(canStartGuide('village')).toBe(true);
});

it.each([{ rows: [] }, { rows: [{ id: 'yes24:42', title: 'My book', cover: '', author: '', addedMonth: '2026-01' }] }])(
  'preserves a deliberately cleared or previously populated shelf ($rows)', ({ rows }) => {
    initializeFirstInstallGuides();
    localStorageClient.setJson(libraryBooksKey, rows);
    render();
    expect(books()).toEqual(rows);
  },
);

it.each(['ko', 'en', 'ja', 'zh-TW'] as const)('uses a real %s edition with a cover and no public notes', locale => {
  const book = libraryStarterBook(locale, '2026-12');
  expect(book.cover).toMatch(/^https:\/\//);
  const selection = publicBook({ ...book, review: 'private' });
  expect(selection?.source + ':' + selection?.book.itemId).toBe(book.id);
  expect(selection?.book.coverUrl).toBe(book.cover);
  expect(selection?.book).not.toHaveProperty('review');
});

it('does not repeat a skipped or interrupted tutorial on tab return or relaunch', () => {
  initializeFirstInstallGuides();
  render();
  mockFocused = false;
  render();
  mockFocused = true;
  render();
  expect(guide()).toBeUndefined();
  render(<VillageGuide locale="ko" />);
  press('닫기');
  expect(guide()).toBeUndefined();
  initializeFirstInstallGuides();
  render();
  expect(guide()).toBeUndefined();
  render(<VillageGuide locale="ko" />);
  expect(guide()).toBeUndefined();
});

it('follows the Village language and lets the reader go back or finish without signing in', () => {
  initializeFirstInstallGuides();
  render(<VillageGuide locale="ko" />);
  expect(guide().step).toBe('discover');
  press('다음');
  render(<VillageGuide locale="en" />);
  expect(tree!.root.findAllByType(Text).some(node => node.props.children === 'Share a favorite')).toBe(true);
  act(() => guide().onBack());
  expect(guide().step).toBe('discover');
  press('Next');
  act(() => guide().onAction());
  expect(guide()).toBeUndefined();
  expect(canStartGuide('library')).toBe(true);
});
