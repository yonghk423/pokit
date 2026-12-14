import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { TextInput } from 'react-native';
import type { Book } from '@entities/day-plan/lib/libraryBooks';
import { changeReadingDay, currentBookPage } from '@entities/day-plan/lib/libraryReadingLog';
import { useAppAlertStore } from '@shared/lib/app-alert';
import { LibraryReadingEditor } from './LibraryReadingEditor';
import { ReviewPaperButton } from './LibraryReviewPaper';

jest.mock('@shared/ui/app-modal', () => ({ AppModal: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }));
jest.mock('@shared/lib/i18n', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('@shared/ui/themed-text', () => ({ ThemedText: jest.requireActual('react-native').Text }));
jest.mock('@shared/ui/themed-text-input', () => ({ ThemedTextInput: jest.requireActual('react-native').TextInput }));

const first = '2026-12-01';
const last = '2026-12-03';
const book: Book = { id: 'test', title: 'Title', author: '', cover: '', totalPages: 100 };
const started = changeReadingDay(book, first, { startPage: 0, targetPage: 20 });
const continued = changeReadingDay(started, last, { startPage: 20, targetPage: 40, memo: 'Keep' });

function editor(initial: Book, date: string, mode: 'day' | 'book' = 'day') {
  let tree!: ReactTestRenderer;
  let saved = initial;
  const close = jest.fn();
  act(() => {
    tree = create(<LibraryReadingEditor book={initial} date={date} mode={mode} onClose={close}
      onUpdate={change => { saved = change(saved); }} />);
  });
  const button = (variant: string) => tree.root.findAllByType(ReviewPaperButton).find(node => node.props.variant === variant)!;
  return {
    input: (index: number, value: string) => act(() => tree.root.findAllByType(TextInput)[index].props.onChangeText(value)),
    hasText: (key: string) => tree.root.findAllByProps({ children: key }).length > 0,
    disabled: () => button('save').props.disabled,
    save: () => act(() => button('save').props.onPress()),
    cancel: () => act(() => button('cancel').props.onPress()),
    remove: () => act(() => tree.root.findAllByProps({ accessibilityLabel: 'common.delete' })
      .find(node => typeof node.props.onPress === 'function')!.props.onPress()),
    close, saved: () => saved, unmount: () => act(() => tree.unmount()),
  };
}

function respond(title: string, index: number) {
  const { queue, press } = useAppAlertStore.getState();
  expect(queue[0].title).toBe(title);
  act(() => press(queue[0].id, index));
}

it('guards invalid and overflowing edits, then saves a valid correction across linked entries', () => {
  const ui = editor(continued, first);
  for (const [amount, error] of [['-2', 'invalidPage'], ['101', 'pageLimit'], ['81', 'laterLimit']]) {
    ui.input(1, amount);
    expect(ui.disabled()).toBe(true);
    expect(ui.hasText('library.log.' + error)).toBe(true);
    ui.save();
    expect(ui.close).not.toHaveBeenCalled();
  }
  ui.input(1, '80');
  expect(ui.hasText('library.log.shiftHint')).toBe(true);
  ui.save();
  expect(ui.saved().reading?.days[last]).toEqual({ startPage: 80, targetPage: 100, memo: 'Keep' });
  expect(ui.saved().reading?.status).toBe('done');
  ui.unmount();
});

it('does not count a note with no pages as progress and protects the draft on cancel', () => {
  const ui = editor(started, last);
  expect(ui.disabled()).toBe(true);
  ui.input(0, '100');
  ui.input(2, ' A note ');
  ui.cancel();
  respond('library.log.discardPrompt', 0);
  expect(ui.close).not.toHaveBeenCalled();
  expect(ui.hasText('library.log.memoOnly')).toBe(true);
  ui.save();
  expect(currentBookPage(ui.saved())).toBe(20);
  expect(ui.saved().reading?.days[last]).toEqual({ startPage: 20, targetPage: 20, memo: 'A note' });
  ui.unmount();
});

it('requires confirmation to delete, keeps the next note and updates progress', () => {
  const ui = editor(continued, first);
  ui.remove();
  respond('library.log.deleteDay', 0);
  expect(ui.saved()).toBe(continued);
  ui.remove();
  respond('library.log.deleteDay', 1);
  expect(ui.saved().reading?.days[first]).toBeUndefined();
  expect(ui.saved().reading?.days[last]).toEqual({ startPage: 0, targetPage: 20, memo: 'Keep' });
  ui.unmount();
});

it('rejects a book length below progress and allows discarding a change', () => {
  const ui = editor(started, first, 'book');
  ui.input(0, '19');
  expect(ui.disabled()).toBe(true);
  expect(ui.hasText('library.log.minTotal')).toBe(true);
  ui.cancel();
  respond('library.log.discardPrompt', 1);
  expect(ui.close).toHaveBeenCalledTimes(1);
  expect(ui.saved()).toBe(started);
  ui.unmount();
});
