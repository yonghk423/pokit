import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { saveCanvasEvents } from '@pages/day-plan/model/heroCanvasEvents';
import { clearDevClock, setDevClockNow } from '@shared/lib/time/appClock';
import { AssistantMark } from './AssistantMark';

jest.mock('expo-router', () => ({ useFocusEffect: jest.fn() }));

const monday = '2026-12-14';
const sunday = '2026-12-20';
const nextMonday = '2026-12-21';
const plan = { id: 'a', title: '서점에 가기' };

let tree: ReactTestRenderer;
beforeEach(() => {
  setDevClockNow(new Date(2026, 11, 20, 12));
  act(() => { tree = create(<AssistantMark />); });
});
afterEach(() => {
  act(() => tree.unmount());
  for (const day of [monday, sunday, nextMonday]) saveCanvasEvents(day, []);
  clearDevClock();
});

const paths = () => tree.root.findAllByType(Path);
const isLit = () => paths().some(path => path.props.fill === '#FFE394');

it('changes the bulb fill without adding strokes on the first and last plan of this week', () => {
  const size = () => tree.root.findByType(Svg).props.width;
  const initialSize = size();
  const shape = () => paths().map(path => path.props.d);
  const unlitShape = shape();
  expect(isLit()).toBe(false);
  expect(tree.root.findAllByType(Text)).toHaveLength(0);

  act(() => saveCanvasEvents(nextMonday, [plan]));
  act(() => saveCanvasEvents(sunday, [{ id: 'blank', title: '  ' }]));
  expect(isLit()).toBe(false);

  act(() => saveCanvasEvents(monday, [plan]));
  expect(isLit()).toBe(true);
  expect(shape()).toEqual(unlitShape);
  expect(size()).toBe(initialSize);
  act(() => saveCanvasEvents(sunday, [{ ...plan, id: 'b' }]));
  act(() => saveCanvasEvents(monday, []));
  expect(isLit()).toBe(true);
  act(() => saveCanvasEvents(sunday, []));
  expect(isLit()).toBe(false);
  expect(shape()).toEqual(unlitShape);
});

it('follows the local week across midnight and keeps the filament visible on dark calendars', () => {
  act(() => saveCanvasEvents(nextMonday, [plan]));
  act(() => tree.update(<AssistantMark badge color="#FFFFFF" outlineColor="#000000" />));
  expect(isLit()).toBe(false);
  act(() => setDevClockNow(new Date(2026, 11, 21, 0, 1)));
  expect(isLit()).toBe(true);
  expect(paths().some(path => path.props.stroke === '#302417')).toBe(true);
  expect(tree.root.findAllByType(Text)).toHaveLength(0);
  act(() => saveCanvasEvents(nextMonday, []));
  expect(isLit()).toBe(false);
});
