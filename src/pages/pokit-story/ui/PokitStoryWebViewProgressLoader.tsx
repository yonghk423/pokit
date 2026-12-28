import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { useTranslation } from '@shared/lib/i18n';
import { VILLAGE_PAPER_COLOR } from '../config/villageTheme';
import { TurningBook } from './TurningBook';

const ink = '#15120e';

export function PokitStoryWebViewProgressLoader({ progress }: { progress: number }) {
  const { t } = useTranslation();
  const percent = Math.min(100, Math.max(0, Math.round(progress)));
  const fill = useAnimatedStyle(() => ({
    transform: [{ scaleX: withTiming(percent / 100, { duration: 180 }) }],
  }));

  return (
    <View
      style={styles.shell}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t('common.loading')}
      accessibilityValue={{ min: 0, max: 100, now: percent }}>
      <TurningBook ink={ink} />
      <View style={styles.track}>
        <Animated.View style={[styles.fill, fill]} />
        <Svg width="100%" height={6} viewBox="0 0 280 6" preserveAspectRatio="none" accessible={false}>
          <Path d="M1 1.2Q133 .7 279 1.15l-.2 3.65Q145 5.3 1.2 4.8Z"
            stroke={ink} strokeWidth={0.65} strokeLinejoin="round" fill="none" vectorEffect="non-scaling-stroke" />
        </Svg>
      </View>
      <Text style={styles.percent}>{percent}%</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: VILLAGE_PAPER_COLOR,
  },
  track: {
    width: '80%',
    maxWidth: 206,
    height: 6,
    marginTop: 26,
  },
  fill: {
    position: 'absolute',
    top: 1.1,
    bottom: 1.1,
    left: 1,
    right: 1,
    backgroundColor: ink,
    transformOrigin: 'left center',
  },
  percent: {
    color: ink,
    marginTop: 10,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
    letterSpacing: 0.2,
  },
});
