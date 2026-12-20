import { resolvePlanLinks } from '../../../supabase/functions/daily-recommendation/venueSearch';
import { type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from '@shared/lib/i18n';
import Svg, { Path } from 'react-native-svg';
import { PlanFieldIcon } from './PlanFieldIcon';
import { EditorPaperFrame, editorPaper } from '@shared/ui/editor-paper';
import { ThemedText } from '@shared/ui/themed-text';
import { isPublicRecommendationUrl } from '../../../supabase/functions/daily-recommendation/publicRecommendationUrl';
import type { PlanCard, PlanItem } from '../../../supabase/functions/daily-recommendation/planCardTypes';

export function PlanCardBody({ card, location, failed, busy, ink, muted, rule, open, save, request }: {
  card?: PlanCard; location?: string; failed: boolean; busy: boolean; ink: string; muted: string; rule: string;
  open: (url: string) => void; save: (item: PlanItem, name: string) => ReactNode; request: (answer?: string) => void;
}) {
  const { t } = useTranslation();
  return <View style={styles.body}>
    {resolvePlanLinks(card?.items ?? [], location).filter(item => !item.missing && (item.name || item.detail || item.url)).map((item, index, visible) => {
      const label = t(`assistant.planField.${item.field}`);
      const url = isPublicRecommendationUrl(item.url) ? item.url : null;
      const newGroup = index > 0 && visible[index - 1].field !== item.field;
      return <View key={index} style={[styles.item, newGroup && styles.groupStart, newGroup && { borderTopColor: rule }]}>
        <View style={styles.label}><PlanFieldIcon field={item.field} color={muted} />
          <ThemedText style={{ color: muted, fontSize: 12 }}>{label}</ThemedText>
        </View>
        {!!item.name && <ThemedText style={{ color: ink, fontWeight: '600' }}>{item.name}</ThemedText>}
        {!!item.detail && <ThemedText style={{ color: muted }}>{item.detail}</ThemedText>}
        {url && <View style={styles.actions}>
          <Pressable accessibilityRole="link" accessibilityLabel={t('assistant.details') + ' · ' + (item.name || label)}
            testID={'plan-link-' + item.field} style={styles.detail} onPress={() => open(url)}>
            <Svg accessible={false} width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={ink} strokeWidth={1.6}>
              <Path strokeLinecap="round" strokeLinejoin="round" d="M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0Z M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
            </Svg>
            <ThemedText style={{ color: ink, fontSize: 13, textAlign: 'center' }}>{t('assistant.details')}</ThemedText>
          </Pressable>
          <View accessible={false} style={[styles.actionDivider, { backgroundColor: rule }]} />
          {save(item, item.name || label)}
        </View>}
      </View>;
    })}
    {(card?.workspaceFallback || card?.mealFallback) && !failed && !busy && <Pressable accessibilityRole="button" style={styles.planRetryButton}
      onPress={() => request()} accessibilityLabel={t('assistant.planRetryAction')}>
      <ThemedText style={{color: ink, paddingVertical:12, textDecorationLine:'underline'}}>{t('assistant.planRetryAction')}</ThemedText>
    </Pressable>}
    {failed && !busy && <PlanRetry color={muted} onPress={() => request()} />}
  </View>;
}

export function PlanRetry({ color, onPress }: { color: string; onPress: () => void }) {
  const { t } = useTranslation();
  const label = t('assistant.planRetryAction');
  return <View style={styles.planRetry}>
    <ThemedText accessibilityLiveRegion="polite" style={{ color, fontSize: 14, lineHeight: 22 }}>
      {t('assistant.planRetryPrompt')}
    </ThemedText>
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [editorPaper.footerButton, styles.planRetryButton, pressed && styles.pressed]}>
      <EditorPaperFrame ink="#29483E" paper="#D2EDDF" />
      <ThemedText style={[editorPaper.footerLabel, editorPaper.saveLabel]}>{label}</ThemedText>
    </Pressable>
  </View>;
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.58, transform: [{ scale: 0.97 }] },
  planRetry: { gap: 10, paddingVertical: 8 },
  planRetryButton: { alignSelf: 'flex-start' },
  body: { gap: 12 }, item: { gap: 3 }, label: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  groupStart: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12 },
  actionDivider: { width: StyleSheet.hairlineWidth, height: 16 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  detail: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 5, paddingVertical: 6 },
});
