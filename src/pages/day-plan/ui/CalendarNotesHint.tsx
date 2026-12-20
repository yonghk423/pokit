import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { useTranslation } from '@shared/lib/i18n';
import { HanddrawnFrame } from '@shared/ui/handdrawn-frame';
import { ThemedText } from '@shared/ui/themed-text';
import { useGuidePresentation } from './useGuidePresentation';

export const calendarHintSpace = 88;

function PageSketch({ plans }: { plans: boolean }) {
  return <Svg accessible={false} width={46} height={52} viewBox="0 0 48 54" fill="none"
    stroke="#171610" strokeWidth={1.45} strokeLinecap="round" strokeLinejoin="round">
    {plans ? <>
      <Path d="M4 12L42 9L45 43L7 46Z" fill="#FFFCF4" />
      <Path d="M4 12L42 9L43 18L5 21Z" fill="#F5D584" />
      <Path d="M12 8L13 14M23 7L24 13M34 6L35 12" strokeWidth={2.1} />
      <Path d="M12 28L29 26M20 35L39 33" stroke="#B1DBCE" strokeWidth={5} />
      <Path d="M12 28L38 25M13 35L39 33" strokeDasharray="1 7.5" strokeWidth={2.2} />
    </> : <>
      <Path d="M10 7L43 10L39 50L6 47Z" fill="#A8DCCB" />
      <Path d="M7 5Q22 6 41 8L38 46L4 43Z" fill="#FFFCF4" />
      <Path d="M14 3L13 9M24 4L23 10M34 5L33 11" strokeWidth={2.1} />
      <Path d="M13 16L32 18" stroke="#F5D584" strokeWidth={4.5} />
      <Path d="M11 24L13 27L18 21M22 26L32 27M11 32L16 33L15 38L10 37ZM21 35L30 36" />
    </>}
  </Svg>;
}

export function CalendarNotesHint({ edge = 'bottom', inset, ink, paper, onOpen }: {
  edge?: 'top' | 'bottom'; inset: number; ink: string; paper: string; onOpen: () => void;
}) {
  const { t } = useTranslation();
  const downward = edge === 'top';
  useGuidePresentation(downward ? 'plans' : 'notes');
  const label = t(downward ? 'comicCalendar.swipeDownForPlans' : 'comicCalendar.swipeUpForNotes');
  const detail = t(downward ? 'comicCalendar.plansHint' : 'comicCalendar.notesHint');
  const lift = useSharedValue(0);
  useEffect(() => {
    lift.value = withRepeat(withTiming(downward ? 9 : -9, { duration: 500 }), 6, true, undefined, ReduceMotion.System);
  }, [downward, lift]);
  const motion = useAnimatedStyle(() => ({ transform: [{ translateY: lift.value }] }));
  const arrow = downward ? 'M13 3Q15 18 12 36M3 25L12 37L22 25' : 'M12 37Q10 20 13 4M3 16L13 3L22 16';
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={detail} onPress={onOpen}
    testID={downward ? 'calendar-plans-guide' : 'calendar-notes-guide'}
    style={[styles.card, { [edge]: inset + 4, backgroundColor: paper }]}>
    <HanddrawnFrame color={ink} />
    <PageSketch plans={downward} />
    <View style={styles.copy}>
      <View style={styles.heading}>
        <Svg width="100%" height={10} viewBox="0 0 160 10" preserveAspectRatio="none" style={styles.marker} accessible={false}>
          <Path d="M3 6Q84 1 157 5" stroke={downward ? '#E5BB4B' : '#64C6A9'} strokeOpacity={0.38} strokeWidth={7} strokeLinecap="round" fill="none" />
        </Svg>
        <ThemedText useAppFontSize={false} maxFontSizeMultiplier={1.1} style={[styles.title, { color: ink }]}
          numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{label}</ThemedText>
      </View>
      {detail.split('\n').map(line => <ThemedText key={line} useAppFontSize={false} maxFontSizeMultiplier={1.1}
        numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.detail, { color: ink }]}>{line}</ThemedText>)}
    </View>
    <Animated.View style={motion} pointerEvents="none">
      <Svg accessible={false} width={25} height={40} viewBox="0 0 25 40" fill="none" strokeLinecap="round" strokeLinejoin="round">
        <Path d={arrow} stroke="#FCF7E9" strokeWidth={4.5} />
        <Path d={arrow} stroke="#000000" strokeWidth={2} />
      </Svg>
    </Animated.View>
  </Pressable>;
}

const styles = StyleSheet.create({
  card: { position: 'absolute', alignSelf: 'center', width: '93%', maxWidth: 440, height: calendarHintSpace - 8,
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 10 },
  copy: { flex: 1, minWidth: 0 },
  heading: { alignSelf: 'flex-start', maxWidth: '100%', marginBottom: 2 },
  marker: { position: 'absolute', bottom: 1, left: 0 },
  title: { fontSize: 19, lineHeight: 23, fontWeight: '600' },
  detail: { fontSize: 16, lineHeight: 19 },
});
