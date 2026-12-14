import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { LibraryReadingLog } from './LibraryReadingLog';
import { LibraryReadingEditor } from './LibraryReadingEditor';

jest.mock('expo-router', () => ({ useFocusEffect: jest.fn() }));
jest.mock('@shared/lib/time/useTodayDate', () => ({ useTodayDate: () => new Date(2026, 11, 14, 12) }));
jest.mock('@shared/lib/i18n', () => ({
  useTranslation: () => ({ locale: 'en', t: (key: string) => key }),
}));
jest.mock('@shared/ui/themed-text', () => ({ ThemedText: jest.requireActual('react-native').Text }));
jest.mock('@shared/ui/paper-grain', () => ({ PaperGrain: () => null }));
jest.mock('./LibraryReadingEditor', () => ({ LibraryReadingEditor: () => null }));

it('opens the selected reading entry after navigating from the year grid to a six-week month', () => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<LibraryReadingLog book={{ id: '1', title: 'Book', author: '', cover: '' }}
      initialMonth={new Date(2026, 11, 1)} initialPeriod="Monthly" titleFor={book => book.title}
      cover={null} onBack={jest.fn()} onReview={jest.fn()} onUpdate={jest.fn()} />);
  });
  const pressable = (props: Record<string, unknown>) => tree.root.findAllByProps(props)
    .find(node => typeof node.props.onPress === 'function')!;
  expect(pressable({ accessibilityLabel: '2026-12-15' }).props.disabled).toBe(true);
  const yearly = tree.root.findAllByProps({ accessibilityRole: 'tab' }).find(node => node.props.onPress && !node.props.accessibilityState.selected)!;
  act(() => yearly.props.onPress());
  expect(tree.root.findAllByProps({ accessibilityHint: 'library.log.add' })).toHaveLength(0);
  const august = tree.root.findAllByProps({ accessibilityRole: 'button' })
    .find(node => node.props.onPress && node.findAllByProps({ children: 'Aug' }).length)!;
  act(() => august.props.onPress());
  act(() => pressable({ accessibilityLabel: '2026-08-31' }).props.onPress());
  act(() => pressable({ accessibilityHint: 'library.log.add', accessibilityLabel: undefined }).props.onPress());
  expect(tree.root.findByType(LibraryReadingEditor).props.date).toBe('2026-08-31');
  act(() => tree.unmount());
});

it('opens a future shelf at today and allows a second tap on the selected date to edit its note', () => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<LibraryReadingLog book={{ id: '1', title: 'Book', author: '', cover: '',
      reading: { status: 'want', days: { '2026-12-14': { startPage: 0, targetPage: 0, memo: 'Note' } } } }}
      initialMonth={new Date(2027, 0, 1)} initialPeriod="Monthly" titleFor={book => book.title}
      cover={null} onBack={jest.fn()} onReview={jest.fn()} onUpdate={jest.fn()} />);
  });
  const button = (accessibilityLabel: string) => tree.root.findAllByProps({ accessibilityLabel })
    .find(node => typeof node.props.onPress === 'function')!;
  expect(button('history.nav.nextMonth').props.disabled).toBe(true);
  act(() => button('history.nav.prevMonth').props.onPress());
  expect(button('history.nav.nextMonth').props.disabled).toBe(false);
  act(() => button('history.nav.nextMonth').props.onPress());
  const today = button('2026-12-14, goalDetail.reading.memo');
  expect(today.props.accessibilityState.selected).toBe(true);
  act(() => today.props.onPress());
  expect(tree.root.findByType(LibraryReadingEditor).props.date).toBe('2026-12-14');
  act(() => tree.unmount());
});
