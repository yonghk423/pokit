import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { LibraryPaper, MarkerStroke } from '@pages/day-plan/ui/LibraryPaper';
import { useGuidePresentation } from '@pages/day-plan/ui/useGuidePresentation';
import { useAppPresentationReady } from '@shared/lib/app-presentation';
import { useDraftReset } from '@shared/lib/hooks/useDraftReset';
import { t, type AppLocale } from '@shared/lib/i18n';
import { canStartGuide } from '@shared/lib/storage/firstInstallGuides';
import { HanddrawnFrame } from '@shared/ui/handdrawn-frame';
import { CloseIcon } from '@shared/ui/icon-symbol/CloseIcon';
import { ThemedText } from '@shared/ui/themed-text';

const steps = {
  sample: { number: 1, action: 'readingGuide.openBook' },
  review: { number: 1, action: 'readingGuide.openBook' },
  search: { number: 2, action: 'goalDetail.reading.searchBook' },
  discover: { number: 1, action: 'common.next' },
  recommend: { number: 2, action: 'common.ok' },
} as const;
type Step = keyof typeof steps;

// Keep the same visit through the review sheet. On tab re-entry, consult the
// persisted impression even if the navigator kept the shelf mounted.
export function useLibraryGuide(focused: boolean) {
  const ready = useAppPresentationReady();
  const start = () => focused && canStartGuide('library') ? 'review' as const : null;
  const [step, setStep] = useState<'review' | 'search' | null>(start);
  useDraftReset([focused], () => setStep(start()), { onMount: false });
  return {
    step: ready ? step : null,
    opened: () => setStep(current => current === 'review' ? 'search' : null),
    finish: () => setStep(null),
  };
}

export function VillageGuide({ locale }: { locale: AppLocale }) {
  const ready = useAppPresentationReady();
  const [step, setStep] = useState<'discover' | 'recommend' | null>(() => canStartGuide('village') ? 'discover' : null);
  if (!ready || !step) return null;
  return <ScrollView style={styles.dock} bounces={false}>
    <ReadingGuide locale={locale} step={step} onClose={() => setStep(null)}
      onAction={() => setStep(step === 'discover' ? 'recommend' : null)}
      onBack={step === 'recommend' ? () => setStep('discover') : undefined} />
  </ScrollView>;
}

export function ReadingGuide({ locale, step, onAction, onClose, onBack }: {
  locale: AppLocale;
  step: Step;
  onAction: () => void;
  onClose: () => void;
  onBack?: () => void;
}) {
  const library = step !== 'discover' && step !== 'recommend';
  useGuidePresentation(library ? 'library' : 'village');
  const action = t(steps[step].action, locale);
  return <View testID={`reading-guide-${step}`} style={styles.card}>
    <LibraryPaper />
    <View style={styles.heading}>
      <ThemedText style={styles.count}>{steps[step].number} / 2</ThemedText>
      <View style={styles.caption}>
        <MarkerStroke />
        <ThemedText accessibilityRole="header" style={styles.title}>{t(`readingGuide.${step}.title`, locale)}</ThemedText>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={t('common.close', locale)}
        onPress={onClose} style={styles.close}><CloseIcon size={23} /></Pressable>
    </View>
    <View style={styles.row}>
      <Image accessible={false} contentFit="contain" contentPosition="bottom" style={styles.reader}
        source={library ? require('../../../../assets/tutorial-guide/library-book.webp') : require('../../../../assets/tutorial-guide/library-wave.webp')} />
      <View style={styles.copy}>
        <ThemedText accessibilityLiveRegion="polite" lineBreakStrategyIOS="hangul-word" style={styles.detail}>
          {t(`readingGuide.${step}.detail`, locale)}
        </ThemedText>
        <View style={styles.actions}>
          {onBack && <Pressable accessibilityRole="button" onPress={onBack} style={styles.target}>
            <ThemedText style={styles.back}>{t('common.back', locale)}</ThemedText>
          </Pressable>}
          <Pressable accessibilityRole="button" accessibilityLabel={action} onPress={onAction} style={styles.target}>
            <View style={[styles.button, { backgroundColor: library ? '#F6DB96' : '#BCE6D8' }]}>
              <HanddrawnFrame color="#342F29" />
              <ThemedText style={styles.buttonText}>{action}</ThemedText>
            </View>
          </Pressable>
        </View>
      </View>
    </View>
    <HanddrawnFrame color="#342F29" />
  </View>;
}

const styles = StyleSheet.create({
  dock: { flexGrow: 0, maxHeight: '50%' },
  card: { width: '93%', maxWidth: 440, alignSelf: 'center', marginVertical: 8,
    backgroundColor: '#FFF9EB', isolation: 'isolate', borderRadius: 4, overflow: 'hidden' },
  heading: { flexDirection: 'row', alignItems: 'center', paddingLeft: 15, gap: 10, minHeight: 44 },
  count: { color: '#716553', fontSize: 14 },
  caption: { flexShrink: 1 },
  title: { fontSize: 17, lineHeight: 23, fontWeight: '600', color: '#29261F' },
  close: { marginLeft: 'auto', width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 12 },
  reader: { width: '25%', aspectRatio: 0.88 },
  copy: { flex: 1, paddingBottom: 8 },
  detail: { color: '#453F35', fontSize: 15, lineHeight: 22 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', gap: 8, marginTop: 6 },
  target: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center', flexShrink: 1 },
  back: { fontSize: 15, color: '#544A3C' },
  button: { paddingHorizontal: 16, paddingVertical: 7 },
  buttonText: { fontSize: 15, lineHeight: 21, color: '#29261F', textAlign: 'center', fontWeight: '600' },
});
