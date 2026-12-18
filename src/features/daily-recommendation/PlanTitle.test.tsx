import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import Svg, { Path } from 'react-native-svg';
import { PlanTitle } from './PlanTitle';

jest.mock('@shared/ui/themed-text', () => ({ ThemedText: 'Text' }));

it('fits the same pastel to each visible line and updates when the title reflows', () => {
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<PlanTitle id="movie" title="영화 보고 저녁" style={{}} dark={false} />); });
  const layout = (...widths: number[]) => act(() => {
    tree.root.findByProps({ children: '영화 보고 저녁' }).props.onTextLayout({
      nativeEvent: { lines: widths.map((width, i) => ({ x: 0, y: 24 * i, width, height: 24 })) },
    });
  });
  const markers = () => tree.root.findAllByType(Svg);
  const color = (index: number) => markers()[index].findAllByType(Path)[0].props.fill;
  layout(90, 42, 0);
  expect(markers().map(marker => marker.props.width)).toEqual([96, 48]);
  const first = color(0);
  expect(first).toMatch(/^#[0-9A-F]{8}$/);
  expect(color(1)).toBe(first);
  layout(140);
  expect(markers()).toHaveLength(1);
  expect(color(0)).toBe(first);
  act(() => tree.unmount());
});
