import { Text, View } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import Svg, { Path } from 'react-native-svg';
import { PokitStoryWebViewProgressLoader } from './PokitStoryWebViewProgressLoader';

let mockReducedMotion = false;
const mockCancel = jest.fn();
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => mockReducedMotion,
  cancelAnimation: (value: unknown) => mockCancel(value),
}));
jest.mock('@shared/lib/i18n', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

let tree: ReactTestRenderer;
function open(progress: number) {
  act(() => { tree = create(<PokitStoryWebViewProgressLoader progress={progress} />); });
}

afterEach(() => {
  act(() => tree.unmount());
  mockReducedMotion = false;
  mockCancel.mockClear();
});

test('one page-turning book and a thin ink meter stay mounted as progress changes', () => {
  open(12);
  const meter = () => tree.root.findAllByType(View).filter(v => v.props.accessibilityRole === 'progressbar');
  const [book, track] = tree.root.findAllByType(Svg);
  expect(meter()).toHaveLength(1);
  expect(meter()[0].props.accessibilityValue.now).toBe(12);
  expect(book.props).toMatchObject({ width: 96, stroke: '#15120e' });
  expect(track.props.height).toBe(6);
  expect(track.findByType(Path).props).toMatchObject({ stroke: '#15120e', strokeWidth: 0.65 });
  act(() => tree.update(<PokitStoryWebViewProgressLoader progress={96} />));
  expect(tree.root.findAllByType(Svg)[0]).toBe(book);
  expect(tree.root.findAllByType(Text).map(node => node.props.children.join(''))).toEqual(['96%']);
  expect(meter()[0].props.accessibilityValue.now).toBe(96);
  act(() => tree.update(<View />));
  expect(mockCancel).toHaveBeenCalled();
});

test('reduced motion keeps the open book and progress without starting a page loop', () => {
  mockReducedMotion = true;
  open(110);
  expect(tree.root.findAllByType(Svg)).toHaveLength(2);
  expect(tree.root.findByType(Text).props.children.join('')).toBe('100%');
  act(() => tree.update(<View />));
  expect(mockCancel).not.toHaveBeenCalled();
});
