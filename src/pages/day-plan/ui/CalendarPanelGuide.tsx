import { useEffect, useState, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useTranslation } from '@shared/lib/i18n';
import { isCalendarPanelOpened, subscribeDiaryWritingGuide } from '@shared/lib/storage/diaryWritingGuideStorage';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { HanddrawnFrame } from '@shared/ui/handdrawn-frame';
import { CloseIcon } from '@shared/ui/icon-symbol/CloseIcon';
import { ThemedText } from '@shared/ui/themed-text';

const steps = { note: 1, todo: 2, link: 3, plan: 1, dates: 2, saved: 3 } as const;
type Step = keyof typeof steps;

export function useCalendarPanelGuide(panel: 'notes' | 'plans', open: boolean, canShow: boolean) {
  const key = `pokit:calendar-${panel}-tutorial:v1`;
  // Both panels mount offscreen. Only count a real tap or a completed swipe.
  const visited = useSyncExternalStore(subscribeDiaryWritingGuide, () => isCalendarPanelOpened(panel), () => false);
  // Remember the first visit while the keyboard, tabs or plan form change.
  const [visit, setVisit] = useState(() => ({ open, pending: open && !localStorageClient.getJson<boolean>(key) }));
  if (open !== visit.open) {
    setVisit({ open, pending: open && !localStorageClient.getJson<boolean>(key) });
  }
  const visible = visited && open && canShow && visit.pending;
  useEffect(() => {
    if (visible) localStorageClient.setJson(key, true);
  }, [key, visible]);
  return { visible, finish: () => setVisit({ open, pending: false }) };
}

function ExampleRange() {
  return <View style={styles.days} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Svg width="60%" height={26} viewBox="0 0 160 26" preserveAspectRatio="none" style={styles.highlight}>
      <Path d="M5 4Q65 0 159 3L155 23Q84 21 1 25Z" fill="#AFD9CA" />
    </Svg>
    {[11, 12, 13, 14, 15].map(day => (
      <ThemedText key={day} style={[styles.day, (day === 11 || day === 15) && styles.dim]}>{day}</ThemedText>
    ))}
  </View>;
}

export function CalendarPanelGuide({ step, onClose, onNext }: {
  step: Step; onClose: () => void; onNext?: () => void;
}) {
  const { t } = useTranslation();
  const notes = step === 'note' || step === 'todo' || step === 'link';
  const tint = notes ? '#BCE6D8' : '#F5DA94';
  const next = step === 'note' ? 'To-do' : step === 'todo' ? 'Link' : null;
  return <View testID={`calendar-tutorial-${step}`} style={styles.card}>
    <HanddrawnFrame color="#342F29" />
    <View style={styles.heading}>
      <ThemedText style={styles.count} useAppFontSize={false}>{steps[step]} / 3</ThemedText>
      <View style={styles.label}>
        <Svg width="100%" height={11} viewBox="0 0 160 11" preserveAspectRatio="none" style={styles.marker}>
          <Path d="M4 7Q75 3 156 6" stroke={tint} strokeWidth={8} strokeLinecap="round" fill="none" />
        </Svg>
        <ThemedText accessibilityRole="header" style={styles.title} useAppFontSize={false}>
          {t(`comicCalendar.guide.${step}.title`)}
        </ThemedText>
      </View>
      <Pressable testID="calendar-tutorial-close" accessibilityRole="button" accessibilityLabel={t('common.close')}
        onPress={onClose} style={styles.close}><CloseIcon size={23} /></Pressable>
    </View>
    <ThemedText accessibilityLiveRegion="polite" style={styles.detail} useAppFontSize={false}>
      {t(`comicCalendar.guide.${step}.detail`)}
    </ThemedText>
    {step === 'plan' && <ExampleRange />}
    {onNext && <Pressable testID="calendar-tutorial-next" accessibilityRole="button" onPress={onNext}
      style={styles.next}>
      <View style={[styles.button, { backgroundColor: tint }]}>
        <HanddrawnFrame color="#342F29" />
        <ThemedText style={styles.buttonText} useAppFontSize={false}>
          {next ? `${t('common.next')}  ·  ${next}  →` : t('common.complete')}
        </ThemedText>
      </View>
    </Pressable>}
  </View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFF9EB', paddingHorizontal: 16, paddingTop: 2, paddingBottom: 13, marginVertical: 5 },
  heading: { flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: 44 },
  count: { fontSize: 14, color: '#716553' },
  label: { flexShrink: 1, paddingHorizontal: 2 },
  marker: { position: 'absolute', bottom: 0, left: 0 },
  title: { fontSize: 17, lineHeight: 23, color: '#29261F', fontWeight: '600' },
  close: { marginLeft: 'auto', marginRight: -12, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  detail: { fontSize: 15, lineHeight: 22, color: '#453F35' },
  days: { flexDirection: 'row', alignItems: 'center', marginTop: 10, height: 30 },
  highlight: { position: 'absolute', left: '20%' },
  day: { flex: 1, fontSize: 17, textAlign: 'center', color: '#29261F' },
  dim: { opacity: 0.55 },
  next: { alignSelf: 'flex-end', justifyContent: 'center', minHeight: 44, marginTop: 6, marginBottom: -4 },
  button: { paddingHorizontal: 14, paddingVertical: 7 },
  buttonText: { fontSize: 15, lineHeight: 21, color: '#29261F' },
});
