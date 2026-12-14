import type { ReactNode } from 'react';
import { Animated, Platform, Pressable, StyleSheet, View, useAnimatedValue, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import { LibraryPaper, MarkerStroke } from './LibraryPaper';

import { useTranslation } from '@shared/lib/i18n';
import { useAppFontSizeScale, useEffectiveAppFontId, type AppFontId } from '@shared/lib/ui-font';
import { ThemedText } from '@shared/ui/themed-text';
import { ThemedTextInput } from '@shared/ui/themed-text-input';

export function ReviewPaperButton({ variant, label, onPress, icon, badge, disabled }: {
  variant: 'cancel' | 'save' | 'history';
  label: string;
  onPress: () => void;
  disabled?: boolean;
  icon?: ReactNode;
  badge?: ReactNode;
}) {
  const history = variant === 'history';
  const save = variant === 'save';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled}
      style={({ pressed }) => [styles.target, history && styles.historyTarget, pressed && styles.pressed, disabled && styles.disabled]}>
      <View style={[styles.strip, history && styles.historyStrip, save && styles.saveStrip]}>
        <LibraryPaper />
        {history && <View pointerEvents="none" style={styles.margin} />}
        {icon}
        <View style={styles.caption}>
          {save && <MarkerStroke onDark />}
          <ThemedText style={[styles.buttonText, save && styles.saveText]}>{label}</ThemedText>
        </View>
        {badge}
      </View>
    </Pressable>
  );
}

// UITextView adds the font's leading to the paragraph height (hhea.lineGap / unitsPerEm).
const iosLeading: Partial<Record<AppFontId, number>> = {
  corncorn: 0.09,
  hiMelody: 0.25,
  cafe24Syongsyong: 0.145,
  schoolNalgae: 0.05,
  singleDay: 0.25,
};

type ReviewProps = {
  value: string;
  onChangeText: (value: string) => void;
  onLayout: (event: LayoutChangeEvent) => void;
  onFocus: () => void;
  onBlur: () => void;
};

export function LibraryReviewPaper({ value, onChangeText, onLayout, onFocus, onBlur }: ReviewProps) {
  const { t } = useTranslation();
  const fontId = useEffectiveAppFontId();
  const scale = useAppFontSizeScale(fontId) * useWindowDimensions().fontScale;
  // Apply both font scales once so native wrapping and the ruling share the same pitch.
  const fontSize = Math.round(17 * scale);
  const spacing = Math.round(28 * scale);
  const lineHeight = Platform.OS === 'ios' ? spacing - (iosLeading[fontId] ?? 0) * fontSize : spacing;
  const visibleLines = Math.max(2, Math.min(5, Math.floor(200 / spacing)));
  // One extra rule slides into view as each line scrolls out.
  const translateY = useAnimatedValue(0);

  return (
    <View style={styles.paper} onLayout={onLayout} pointerEvents="box-none">
      <LibraryPaper punched />
      <View style={styles.title}>
        <MarkerStroke />
        <ThemedText style={styles.label}>Review</ThemedText>
      </View>
      <View style={[styles.lines, { height: spacing * visibleLines }]}>
        <View pointerEvents="none" style={styles.margin} />
        <Animated.View testID="review-rules" pointerEvents="none" style={[styles.rules, { transform: [{ translateY }] }]}>
          {Array.from({ length: visibleLines + 1 }, (_, i) => (
            <View key={i} style={[styles.rule, { height: spacing }]} />
          ))}
        </Animated.View>
        <ThemedTextInput multiline scrollEnabled maxLength={240} value={value} onChangeText={onChangeText}
          onFocus={onFocus} onBlur={onBlur}
          onScroll={({ nativeEvent }) => translateY.setValue(-((nativeEvent.contentOffset.y % spacing + spacing) % spacing))}
          allowFontScaling={false} typographyScale={1} selectionColor="#23857C"
          accessibilityLabel={t('library.shortReview')} placeholder={t('library.reviewPlaceholder')}
          placeholderTextColor="rgba(36,32,29,0.58)" style={[styles.input, { fontSize, lineHeight }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  target: {
    minHeight: 44, justifyContent: 'center', flexShrink: 1,
    shadowColor: '#69492E', shadowOpacity: 0.2, shadowRadius: 1.5, shadowOffset: { width: 0, height: 1 },
  },
  historyTarget: { minHeight: 48, marginTop: 6 },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.4 },
  strip: {
    minHeight: 36, paddingHorizontal: 20, paddingVertical: 4, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', gap: 6, backgroundColor: '#FFF', borderRadius: 3, overflow: 'hidden', isolation: 'isolate',
    borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(129,92,48,0.22)',
  },
  saveStrip: { backgroundColor: '#393734' },
  saveText: { color: '#FFFBF2' },
  historyStrip: { minHeight: 42, paddingHorizontal: 22, backgroundColor: '#D1F6EF', borderColor: '#AAC6BC' },
  caption: { flexShrink: 1 },
  buttonText: { color: '#2F2923', fontSize: 16, textAlign: 'center' },
  paper: { marginHorizontal: -12, paddingHorizontal: 28, paddingTop: 42, paddingBottom: 22, gap: 8 },
  title: { alignSelf: 'flex-start', marginLeft: 14 },
  label: { color: '#2F2923', fontSize: 18, lineHeight: 24 },
  lines: { overflow: 'hidden' },
  margin: { position: 'absolute', left: 14, top: 0, bottom: 0, width: 0.8, backgroundColor: 'rgba(195,101,87,0.33)' },
  rules: { position: 'absolute', left: 0, right: 0, top: 0 },
  rule: { borderBottomWidth: 0.7, borderBottomColor: 'rgba(85,120,146,0.42)' },
  input: { flex: 1, marginLeft: 26, padding: 0, includeFontPadding: false, textAlignVertical: 'top', color: '#2F2923' },
});
