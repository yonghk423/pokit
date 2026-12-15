import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { withTiming } from 'react-native-reanimated';
import { HanddrawnToggle } from './index';

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
  Easing: jest.requireActual('react-native').Easing,
  ReduceMotion: { System: 'system' },
  useSharedValue: (value: number) => jest.requireActual('react').useRef({ value }).current,
  useAnimatedStyle: (style: () => object) => style(),
  withTiming: jest.fn((target: number) => target),
}));

it('animates only confirmed changes in either direction and respects reduced motion', () => {
  const onChange = jest.fn();
  const toggle = (checked: boolean) => <HanddrawnToggle animated checked={checked} onChange={onChange} label="Reminders" />;
  let tree!: ReactTestRenderer;
  act(() => { tree = create(toggle(false)); });
  const timing = jest.mocked(withTiming);
  timing.mockClear();
  const control = tree.root.findAll(node => node.props.accessibilityRole === 'switch' && node.props.onPress)[0];
  act(() => control.props.onPress());
  expect(onChange).toHaveBeenCalledWith(true);
  expect(timing).not.toHaveBeenCalled();
  for (const checked of [true, false]) {
    act(() => tree.update(toggle(checked)));
    expect(timing).toHaveBeenLastCalledWith(checked ? 1 : 0, expect.objectContaining({ reduceMotion: 'system' }));
  }
  act(() => tree.unmount());
});

it('exposes and toggles the enabled state as a switch', () => {
  const onChange = jest.fn();
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HanddrawnToggle checked onChange={onChange} label="Routine enabled" />); });
  const control = () => tree.root.findAll((node) => node.props.accessibilityRole === 'switch' && typeof node.props.onPress === 'function')[0];
  expect(control().props.accessibilityState).toEqual({ checked: true });
  act(() => control().props.onPress());
  expect(onChange).toHaveBeenLastCalledWith(false);
  act(() => tree.update(<HanddrawnToggle checked={false} onChange={onChange} label="Routine disabled" />));
  act(() => control().props.onPress());
  expect(onChange).toHaveBeenLastCalledWith(true);
  act(() => tree.unmount());
});

it('prevents changes while disabled', () => {
  const onChange = jest.fn();
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HanddrawnToggle checked disabled onChange={onChange} label="Routine enabled" />); });
  const control = tree.root.findAll((node) => node.props.accessibilityRole === 'switch' && typeof node.props.onPress === 'function')[0];
  expect(control.props.accessibilityState).toEqual({ checked: true, disabled: true });
  expect(control.props.disabled).toBe(true);
  act(() => control.props.onPress());
  expect(onChange).not.toHaveBeenCalled();
  act(() => tree.unmount());
});
