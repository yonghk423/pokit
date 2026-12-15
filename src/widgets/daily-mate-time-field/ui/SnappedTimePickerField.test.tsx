import { withTiming } from 'react-native-reanimated';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { NativeHhmmWheelPicker } from '@shared/ui/native-hhmm-wheel-picker';
import { SnappedTimePickerField } from './SnappedTimePickerField';

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
  Easing: jest.requireActual('react-native').Easing,
  ReduceMotion: { System: 'system' },
  useSharedValue: (value: number) => jest.requireActual('react').useRef({ value }).current,
  useAnimatedStyle: (style: () => object) => style(),
  withTiming: jest.fn((target: number) => target),
}));
jest.mock('@shared/lib/hooks', () => jest.requireActual('@shared/lib/hooks/useMeasuredAccordion'));
jest.mock('@shared/lib/i18n', () => ({
  formatHhmmClock: (value: string) => value,
  useTranslation: () => ({ locale: 'en', t: (key: string) => key }),
}));
jest.mock('@shared/ui/themed-text', () => ({ ThemedText: jest.requireActual('react-native').Text }));
jest.mock('@shared/ui/native-hhmm-wheel-picker', () => ({ NativeHhmmWheelPicker: () => null }));
jest.mock('@shared/ui/brutal-confirm-button', () => ({ BrutalConfirmButton: () => null }));
jest.mock('../lib/snappedPickerMath', () => ({ TIME_SNAP_MINUTES: 5 }));

it('reveals the preloaded iOS wheel once even if its intrinsic height changes mid-transition', () => {
  const field = (expanded: boolean) => (
    <SnappedTimePickerField
      quickOpen
      label="Reminder time"
      valueHhmm="08:00"
      expanded={expanded}
      isDark={false}
      onToggleExpand={jest.fn()}
      onChangeHhmm={jest.fn()}
      palette={{ onSurface: '#111', onVariant: '#555', border: '#333', containerLowest: '#fff' }}
    />
  );
  let tree!: ReactTestRenderer;
  act(() => { tree = create(field(false)); });
  try {
    const wheel = tree.root.findByType(NativeHhmmWheelPicker);
    const measure = (height: number) => {
      act(() => wheel.parent!.props.onLayout({ nativeEvent: { layout: { height } } }));
    };
    measure(251);
    jest.mocked(withTiming).mockClear();
    act(() => tree.update(field(true)));
    expect(withTiming).toHaveBeenCalledWith(1, expect.objectContaining({ duration: 200 }));
    measure(287);
    measure(287.3);
    expect(withTiming).toHaveBeenCalledTimes(1);
    act(() => tree.update(field(false)));
    expect(withTiming).toHaveBeenLastCalledWith(0, expect.objectContaining({ duration: 140 }));
    expect(tree.root.findByType(NativeHhmmWheelPicker)).toBe(wheel);
  } finally {
    act(() => tree.unmount());
  }
});
