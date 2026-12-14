import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Animated, StyleSheet, Text, TextInput, View } from 'react-native';

import { LibraryReviewPaper, ReviewPaperButton } from './LibraryReviewPaper';

let mockFont = 'corncorn';
let mockScale = 1;
jest.mock('@shared/lib/ui-font', () => ({
  useEffectiveAppFontId: () => mockFont,
  useAppFontSizeScale: () => mockScale,
}));
jest.mock('@shared/lib/i18n', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('@shared/ui/themed-text', () => ({ ThemedText: jest.requireActual('react-native').Text }));
jest.mock('@shared/ui/themed-text-input', () => ({ ThemedTextInput: jest.requireActual('react-native').TextInput }));

it.each([
  ['corncorn', 1.064, 0.09],
  ['cafe24ShiningStar', 1.232, 0],
  ['hiMelody', 1.48, 0.25],
] as const)('matches the iOS writing lines to %s including leading and scroll offset', (font, scale, leading) => {
  mockFont = font;
  mockScale = scale;
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<LibraryReviewPaper value="첫 줄\n다음 줄" onChangeText={jest.fn()}
      onLayout={jest.fn()} onFocus={jest.fn()} onBlur={jest.fn()} />);
  });
  const input = tree.root.findByType(TextInput);
  expect(tree.root.findByType(Text).props.children).toBe('Review');
  expect(input.props.placeholder).toBe('library.reviewPlaceholder');
  const { fontSize, lineHeight } = StyleSheet.flatten(input.props.style);
  const track = tree.root.findByType(Animated.View);
  const rules = track.findAllByType(View).filter(node => StyleSheet.flatten(node.props.style)?.borderBottomWidth);
  const spacing = StyleSheet.flatten(rules[0].props.style).height;
  expect(rules.length).toBeGreaterThanOrEqual(3);
  expect(lineHeight + fontSize * leading).toBeCloseTo(spacing);
  expect(input.props.allowFontScaling).toBe(false);
  expect(input.props.typographyScale).toBe(1);
  expect(input.props.maxLength).toBe(240);
  const offset = StyleSheet.flatten(track.props.style).transform[0].translateY;
  act(() => input.props.onScroll({ nativeEvent: { contentOffset: { y: spacing * 3 + 7 } } }));
  expect(offset.__getValue()).toBe(-7);
  act(() => tree.unmount());
});

it.each(['cancel', 'save', 'history'] as const)('preserves the %s button label, action and tap area', variant => {
  const onPress = jest.fn();
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<ReviewPaperButton variant={variant} label={variant} onPress={onPress} />);
  });
  const button = tree.root.findAllByProps({ accessibilityRole: 'button' })[0];
  expect(button.props.accessibilityLabel).toBe(variant);
  expect(StyleSheet.flatten(button.props.style({ pressed: false })).minHeight).toBeGreaterThanOrEqual(44);
  act(() => { button.props.onPress(); });
  expect(onPress).toHaveBeenCalledTimes(1);
  act(() => tree.unmount());
});
