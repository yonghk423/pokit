import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useColorScheme } from '@shared/lib/hooks/use-color-scheme';
import { useTranslation } from '@shared/lib/i18n';
import type { CalendarIntroStep } from '@shared/lib/storage/diaryWritingGuideStorage';
import { ThemedText } from '@shared/ui/themed-text';
import { useGuidePresentation } from './useGuidePresentation';

const ink = '#211F1B';
const darkPaper = '#F5EFDF';
const clipArrow = 'M18 50C5 39 7 25 13 6M4 13L13 4L18 16';
const photoArrow = 'M5 4C33 13 47 33 35 60M26 47L35 62L48 52';
const diceRing = 'M46 8C35 1 17 5 9 15C.5 24 3 39 12 46C22 55 39 54 48 45C58 36 58 20 48 13';
const AnimatedPath = Animated.createAnimatedComponent(Path);
const agendaRing = 'M41 7C26 1 7 10 5 26C2 43 17 54 34 52C50 51 59 36 54 21C51 12 43 6 32 5';
const planRing = 'M76 6C51 1 8 5 4 21C1 35 30 42 64 39C87 37 100 30 95 19C92 11 78 6 64 5';
const ringDash = 166;
const pencil = '#000000';
const quickAddArrow = 'M2 12Q10 6 21 9M15 3L22 9L14 14';

export const calendarConnectionHint = Platform.OS === 'ios'
  ? 'comicDay.writingGuide.connectCalendars' : 'comicDay.writingGuide.connectGoogle';

function GuideLabel({ text }: { text: string }) {
  // Native auto-fit can shrink a handwritten line to a few pixels in the inline header.
  const [fontSize, setFontSize] = useState(17);
  return <View style={styles.quickAddPaper}>
    <ThemedText style={[styles.quickAddText, { fontSize }]} useAppFontSize={false} maxFontSizeMultiplier={1.05}
      onTextLayout={({ nativeEvent: { lines } }) => {
        if (lines.length > 2 && fontSize > 11) setFontSize(fontSize - 1);
      }}>{text}</ThemedText>
  </View>;
}

export function CalendarPeriodGuide() {
  const { t } = useTranslation();
  return <View testID="calendar-period-guide" pointerEvents="none" style={styles.period}>
    <GuideLabel text={t('comicDay.writingGuide.period')} />
  </View>;
}

export function CalendarIntroGuide({ step, compact }: { step: Exclude<CalendarIntroStep, 'period'>; compact?: boolean }) {
  const { t } = useTranslation();
  const connect = step === 'connect';
  return <View testID={connect ? 'calendar-connect-guide' : 'calendar-quick-add-guide'} pointerEvents="none"
    accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={[styles.quickAdd, compact && { left: 40 }, connect && (compact ? styles.openList : styles.aboveTabs)]}>
    <GuideLabel text={t(connect ? calendarConnectionHint : 'comicDay.writingGuide.quickAdd')} />
    {(!connect || compact) && <>
      <Svg width={24} height={18} viewBox="0 0 24 18" accessible={false} style={connect && { transform: [{ scaleX: -1 }] }}>
        <Path d={quickAddArrow} fill="none" stroke={darkPaper} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
        <Path d={quickAddArrow} fill="none" stroke={pencil} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
      <View style={{ width: 44, height: 44 }}><DiaryWritingGuide step="ring" /></View>
    </>}
  </View>;
}

export function DiaryWritingGuide({ step }: { step: 'clip' | 'dice' | 'agenda' | 'ring' | 'plan' | 'photo' }) {
  useGuidePresentation(step === 'ring' || step === 'plan' ? undefined : step);
  const { t } = useTranslation();
  const dark = useColorScheme() === 'dark';
  const [motion] = useState(() => new Animated.Value(0));
  useEffect(() => {
    let active = true;
    let preferenceChanged = false;
    const drawRing = step === 'agenda' || step === 'ring' || step === 'plan';
    const pulse = drawRing ? Animated.loop(Animated.sequence([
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
      motion.setValue(reduced && drawRing ? 1 : 0);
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
  if (step === 'agenda' || step === 'ring' || step === 'plan') {
    const wide = step === 'plan';
    const dash = wide ? 238 : ringDash;
    const path = wide ? planRing : agendaRing;
    const offset = motion.interpolate({ inputRange: [0, 1], outputRange: [dash, 0] });
    const ring = (
      <Svg width={wide ? '100%' : 44} height={wide ? '100%' : 44} viewBox={wide ? '0 0 100 44' : '0 0 60 57'}
        preserveAspectRatio={wide ? 'none' : 'xMidYMid meet'} accessible={false}>
        <AnimatedPath d={path} stroke={darkPaper} strokeWidth={step === 'ring' ? 5 : 4} fill="none" strokeLinecap="round"
          strokeDasharray={[dash, dash]} strokeDashoffset={offset} />
        <AnimatedPath d={path} stroke={step === 'agenda' ? ink : pencil} strokeWidth={step === 'ring' ? 2.8 : 2} fill="none" strokeLinecap="round"
          strokeDasharray={[dash, dash]} strokeDashoffset={offset} />
      </Svg>
    );
    if (step !== 'agenda') return <View testID="calendar-guide-ring" pointerEvents="none" style={styles.drawnRing}>{ring}</View>;
    return <View testID="calendar-agenda-guide" pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={{ position: 'absolute', right: 46, top: '50%', transform: [{ translateY: '-50%' }], width: 174 }}>
        <ThemedText style={{ color: '#000', backgroundColor: darkPaper, paddingHorizontal: 6, paddingVertical: 3,
          borderRadius: 8, fontSize: 14, lineHeight: 18, textAlign: 'center' }}>{t('comicDay.writingGuide.agenda')}</ThemedText>
      </View>
      {ring}
    </View>;
  }
  if (step === 'photo') {
    return <View testID="diary-writing-guide-photo" pointerEvents="none" style={styles.photo}
      accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <ThemedText testID="photo-guide-label" style={styles.photoLabel} useAppFontSize={false} maxFontSizeMultiplier={1.05}>
        {t('comicDay.writingGuide.photo')}
      </ThemedText>
      <Animated.View style={{ marginRight: 20, transform: [{ translateY: motion.interpolate({ inputRange: [0, 1], outputRange: [0, 5] }) }] }}>
        <Svg width={52} height={68} viewBox="0 0 52 68" accessible={false}>
          <Path d={photoArrow} fill="none" stroke={darkPaper} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
          <Path d={photoArrow} fill="none" stroke={ink} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </Animated.View>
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
  period: { flexDirection: 'row', justifyContent: 'center', height: 42 },
  drawnRing: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  openList: { flexDirection: 'row-reverse', left: 3, right: 44 },
  aboveTabs: { right: 44, justifyContent: 'center' },
  quickAdd: { ...StyleSheet.absoluteFill, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' },
  quickAddPaper: { flex: 1, maxWidth: 222, height: 42, overflow: 'hidden', backgroundColor: darkPaper, borderRadius: 8, paddingHorizontal: 4 },
  quickAddText: { color: ink, lineHeight: 20, textAlign: 'center' },
  photo: { position: 'absolute', bottom: 0, left: 12, right: 12, alignItems: 'flex-end' },
  photoLabel: {
    width: '100%', maxWidth: 174, color: ink, backgroundColor: darkPaper, borderRadius: 8,
    fontSize: 17, lineHeight: 22, textAlign: 'center', paddingHorizontal: 8, paddingVertical: 4,
  },
  clip: { position: 'absolute', left: 47, bottom: 39, width: 214, flexDirection: 'row', alignItems: 'center', gap: 8 },
  text: { color: ink, fontSize: 16, lineHeight: 22 },
  clipText: { flexShrink: 1, transform: [{ rotate: '-3deg' }] },
  darkLabel: { backgroundColor: darkPaper, paddingHorizontal: 6, borderRadius: 4 },
  ring: { position: 'absolute', left: -4, top: -3 },
  diceText: { position: 'absolute', top: 52, right: 2, width: 168, textAlign: 'right', transform: [{ rotate: '-3deg' }] },
});
