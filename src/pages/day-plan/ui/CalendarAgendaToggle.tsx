import { createContext, useContext, useEffect, useState } from 'react';
import { claimAgendaGuide } from '@shared/lib/storage/diaryWritingGuideStorage';
import { DiaryWritingGuide } from './DiaryWritingGuide';
import { t } from '@shared/lib/i18n';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

// Store previews and offscreen calendars must never consume the first-use hint.
export const AgendaGuideEnabled = createContext(false);

export type CalendarAgendaControl = {
  collapsed: boolean;
  onToggle: () => void;
};

export function CalendarAgendaToggleButton({ control, color, style }: { control: CalendarAgendaControl; color: string; style?: StyleProp<ViewStyle> }) {
  const enabled = useContext(AgendaGuideEnabled);
  const eligible = enabled && !control.collapsed;
  const [showGuide, setShowGuide] = useState(false);
  useEffect(() => {
    if (!eligible) {
      setShowGuide(false);
      return;
    }
    let hide: ReturnType<typeof setTimeout> | undefined;
    const start = setTimeout(() => {
      if (!claimAgendaGuide()) return;
      setShowGuide(true);
      hide = setTimeout(() => setShowGuide(false), 6000);
    }, 700);
    return () => { clearTimeout(start); clearTimeout(hide); };
  }, [eligible]);
  return <Pressable testID="planner-agenda-toggle" accessibilityRole="button"
    accessibilityLabel={t(control.collapsed ? 'common.expand' : 'common.collapse')}
    accessibilityState={{ expanded: !control.collapsed }} accessibilityHint={showGuide ? t('comicDay.writingGuide.agenda') : undefined}
    onPress={() => {
      if (enabled) claimAgendaGuide();
      setShowGuide(false);
      control.onToggle();
    }}
    style={[styles.button, style, showGuide && { zIndex: 5 }]}>
    <CalendarAgendaToggle expanded={!control.collapsed} color={color} />
    {eligible && showGuide && <DiaryWritingGuide step="agenda" />}
  </Pressable>;
}

function CalendarAgendaToggle({ expanded, color }: { expanded: boolean; color: string }) {
  return <Svg width={26} height={26} viewBox="0 0 48 48">
    <Path d="M7 8 Q7 5 11 5 H37 Q41 5 41 9 V39 Q41 43 37 43 H11 Q7 43 7 39 Z" fill="none" stroke={color} strokeWidth={2} />
    <Path d="M7 17 H41" stroke={color} strokeWidth={2} />
    {expanded ? <>
      <Path d="m20 13 4-4 4 4" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      <Circle cx={13} cy={25} r={1.6} fill={color} /><Path d="M19 25 H35" stroke={color} strokeWidth={2} strokeLinecap="round" />
      <Circle cx={13} cy={34} r={1.6} fill={color} /><Path d="M19 34 H35" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </> : <Path d="m20 10 4 4 4-4" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />}
  </Svg>;
}

const styles = StyleSheet.create({
  button: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
});
