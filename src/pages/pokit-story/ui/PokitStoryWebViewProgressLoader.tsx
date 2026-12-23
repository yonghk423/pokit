import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { PaperGrain } from '@shared/ui/paper-grain';
import { RetroFlatColors } from '@shared/config/retroFlat';
import { useColorScheme } from '@shared/lib/hooks/use-color-scheme';
import { useTranslation } from '@shared/lib/i18n';
import { ThemedText } from '@shared/ui/themed-text';

type Props = {
  progress: number;
  library?: boolean;
  pastel?: boolean;
  backgroundColor?: string;
  colorScheme?: 'light' | 'dark';
};

/** 스토리 WebView 첫 로딩 — 민트 진행률 바 + 퍼센트 */
export function PokitStoryWebViewProgressLoader({ progress, library = false, pastel = false, backgroundColor, colorScheme }: Props) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const systemScheme = useColorScheme();
  const isDark = (colorScheme ?? systemScheme) === 'dark';
  const c = isDark ? RetroFlatColors.dark : RetroFlatColors.light;
  const clamped = Math.min(100, Math.max(0, progress));
  const displayPercent = clamped >= 100 ? 100 : clamped;
  const fillW = Math.max(displayPercent, clamped > 0 ? 4 : 0);
  const animatedFill = useAnimatedStyle(() => ({
    transform: [{ scaleX: withTiming(fillW / 100, { duration: 180 }) }],
  }));
  const fillColor = library ? (isDark ? '#A6D4C6' : '#BCE5D8') : (isDark ? c.bgMint : c.primaryContainer);
  const face = isDark ? c.surfaceAlt : '#FFFFFF';

  return (
    <View
      style={[
        styles.shell,
        {
          backgroundColor: backgroundColor ?? (isDark ? c.bg : '#F7F6F4'),
          paddingTop: insets.top + 24,
          paddingBottom: Math.max(insets.bottom, 16) + 16,
        },
      ]}>
      <View style={styles.center}>
        <ThemedText style={[styles.brand, { color: c.text }]}>
          {library ? 'Daylight' : t('settings.shareApp.shareTitle')}
        </ThemedText>
        {!library && <ThemedText
          style={[styles.caption, { color: c.textMuted }]}
          lightColor={c.textMuted}
          darkColor={c.textMuted}>
          {t('storyImport.loadingStory')}
        </ThemedText>}

        <View accessible accessibilityRole="progressbar" accessibilityLabel={library ? "Daylight" : t("storyImport.loadingStory")} accessibilityValue={{ min: 0, max: 100, now: clamped }} style={styles.trackShell}>
          <View style={[styles.trackFace, { backgroundColor: face }]}>
            {pastel ? (
              <Animated.View style={[styles.fill, { backgroundColor: '#F7B7CE', transformOrigin: 'left center' }, animatedFill]}>
                <PaperGrain />
              </Animated.View>
            ) : (
              <View style={[styles.fill, { width: `${fillW}%`, backgroundColor: fillColor }]}><PaperGrain /></View>
            )}
          </View>
          <Svg width="100%" height="100%" viewBox="0 0 280 16" preserveAspectRatio="none" style={StyleSheet.absoluteFill} accessible={false}>
            <Path d="M2 3Q130 1.8 278 3l-.3 10Q135 14.1 2 13Z" stroke={c.textMuted} strokeWidth={1.1} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </Svg>
        </View>

        <ThemedText style={[styles.percent, { color: c.text }]}>{displayPercent}%</ThemedText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    flex: 1,
    paddingHorizontal: 32,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    maxWidth: 280,
    width: '100%',
    alignSelf: 'center',
  },
  brand: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 2.4,
  },
  caption: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: -0.1,
    marginBottom: 8,
  },
  trackShell: {
    width: '100%',
    height: 16,
    position: 'relative',
  },
  trackShadow: {
    ...StyleSheet.absoluteFill,
  },
  trackFace: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
    margin: 3,
  },
  fill: {
    height: '100%',
  },
  percent: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    letterSpacing: 0.2,
    marginTop: 4,
  },
});
