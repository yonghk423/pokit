import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useColorScheme } from '@shared/lib/hooks/use-color-scheme';
import { useTranslation } from '@shared/lib/i18n';
import { ThemedText } from '@shared/ui/themed-text';

const ink = '#211F1B';
const darkPaper = '#F5EFDF';
const clipArrow = 'M18 50C5 39 7 25 13 6M4 13L13 4L18 16';
const diceRing = 'M46 8C35 1 17 5 9 15C.5 24 3 39 12 46C22 55 39 54 48 45C58 36 58 20 48 13';
const AnimatedPath = Animated.createAnimatedComponent(Path);
const agendaRing = 'M41 7C26 1 7 10 5 26C2 43 17 54 34 52C50 51 59 36 54 21C51 12 43 6 32 5';
const ringDash = 166;

export function DiaryWritingGuide({ step }: { step: 'clip' | 'dice' | 'agenda' }) {
  const { t } = useTranslation();
  const dark = useColorScheme() === 'dark';
  const motion = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let active = true;
    let preferenceChanged = false;
    const pulse = step === 'agenda' ? Animated.loop(Animated.sequence([
      Animated.timing(motion, {
        toValue: 1, duration: 950, easing: Easing.inOut(Easing.quad), useNativeDriver: false, isInteraction: false,
      }),
      Animated.delay(700),
    ]), { iterations: 3 }) : Animated.loop(Animated.sequence([
      Animated.delay(200),
      Animated.timing(motion, {
        toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web', isInteraction: false,
      }),
      Animated.timing(motion, {
        toValue: 0, duration: 380, easing: Easing.inOut(Easing.quad), useNativeDriver: Platform.OS !== 'web', isInteraction: false,
      }),
      Animated.delay(260),
    ]), { iterations: 3 });
    const update = (reduced: boolean) => {
      if (!active) return;
      pulse.stop();
      pulse.reset();
      motion.setValue(reduced && step === 'agenda' ? 1 : 0);
      if (!reduced) pulse.start();
    };
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', reduced => {
      preferenceChanged = true;
      update(reduced);
    });
    void AccessibilityInfo.isReduceMotionEnabled().then(reduced => {
      if (!preferenceChanged) update(reduced);
    }, () => { if (!preferenceChanged) update(true); });
    return () => {
      active = false;
      subscription.remove();
      pulse.stop();
    };
  }, [motion, step]);
  if (step === 'agenda') {
    const offset = motion.interpolate({ inputRange: [0, 1], outputRange: [ringDash, 0] });
    return <View testID="calendar-agenda-guide" pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={{ position: 'absolute', right: 46, top: '50%', transform: [{ translateY: '-50%' }], width: 174 }}>
        <ThemedText style={{ color: '#000', backgroundColor: darkPaper, paddingHorizontal: 6, paddingVertical: 3,
          borderRadius: 8, fontSize: 14, lineHeight: 18, textAlign: 'center' }}>{t('comicDay.writingGuide.agenda')}</ThemedText>
      </View>
      <Svg width={44} height={44} viewBox="0 0 60 57" accessible={false}>
        <AnimatedPath d={agendaRing} stroke={darkPaper} strokeWidth={4} fill="none" strokeLinecap="round"
          strokeDasharray={[ringDash, ringDash]} strokeDashoffset={offset} />
        <AnimatedPath d={agendaRing} stroke={ink} strokeWidth={2} fill="none" strokeLinecap="round"
          strokeDasharray={[ringDash, ringDash]} strokeDashoffset={offset} />
      </Svg>
    </View>;
  }
  if (step === 'clip') {
    return <View testID="diary-writing-guide-clip" pointerEvents="none" style={styles.clip} accessible={false}>
      <Animated.View style={{ transform: [{ translateY: motion.interpolate({ inputRange: [0, 1], outputRange: [0, -10] }) }] }}>
        <Svg width={26} height={52} viewBox="0 0 26 52" accessible={false}>
          {dark && <Path d={clipArrow} stroke={darkPaper} strokeWidth={4} fill="none" strokeLinecap="round" strokeLinejoin="round" />}
          <Path d={clipArrow} stroke={ink} strokeWidth={1.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </Animated.View>
      <ThemedText style={[styles.text, styles.clipText, dark && styles.darkLabel]}>{t('comicDay.writingGuide.clip')}</ThemedText>
    </View>;
  }
  return <View testID="diary-writing-guide-dice" pointerEvents="none" style={StyleSheet.absoluteFill} accessible={false}>
    <Animated.View style={[styles.ring, { transform: [
      { rotate: motion.interpolate({ inputRange: [0, 1], outputRange: ['-9deg', '1deg'] }) },
      { scale: motion.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) },
    ] }]}>
      <Svg width={55} height={54} viewBox="0 0 60 57" accessible={false}>
        {dark && <Path d={diceRing} stroke={darkPaper} strokeWidth={4} fill="none" strokeLinecap="round" />}
        <Path d={diceRing} stroke={ink} strokeWidth={1.75} fill="none" strokeLinecap="round" />
      </Svg>
    </Animated.View>
    <ThemedText style={[styles.text, styles.diceText, dark && styles.darkLabel]}>{t('comicDay.writingGuide.dice')}</ThemedText>
  </View>;
}

const styles = StyleSheet.create({
  clip: { position: 'absolute', left: 47, bottom: 39, width: 214, flexDirection: 'row', alignItems: 'center', gap: 8 },
  text: { color: ink, fontSize: 16, lineHeight: 22 },
  clipText: { flexShrink: 1, transform: [{ rotate: '-3deg' }] },
  darkLabel: { backgroundColor: darkPaper, paddingHorizontal: 6, borderRadius: 4 },
  ring: { position: 'absolute', left: -4, top: -3 },
  diceText: { position: 'absolute', top: 52, right: 2, width: 168, textAlign: 'right', transform: [{ rotate: '-3deg' }] },
});
