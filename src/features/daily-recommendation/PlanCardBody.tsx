import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useTranslation } from '@shared/lib/i18n';
import { ThemedText } from '@shared/ui/themed-text';
import { isPublicRecommendationUrl } from '../../../supabase/functions/daily-recommendation/publicRecommendationUrl';
import type { PlanCard, PlanItem } from '../../../supabase/functions/daily-recommendation/planCardTypes';

export function PlanCardBody({ card, failed, busy, ink, muted, open, save, request }: {
  card?: PlanCard; failed: boolean; busy: boolean; ink: string; muted: string;
  open: (url: string) => void; save: (item: PlanItem, name: string) => ReactNode; request: (answer?: string) => void;
}) {
  const { t } = useTranslation();
  const [answer, setAnswer] = useState('');
  return <View style={styles.body}>
    {card?.items.map((item, index) => {
      const label = t(`assistant.planField.${item.field}`);
      const url = isPublicRecommendationUrl(item.url) ? item.url : null;
      return <View key={index} style={styles.item}>
        <ThemedText style={{ color: muted, fontSize: 12 }}>{label}</ThemedText>
        {!!item.name && <ThemedText style={{ color: ink, fontWeight: '600' }}>{item.name}</ThemedText>}
        {!!item.detail && <ThemedText style={{ color: muted }}>{item.detail}</ThemedText>}
        {item.missing && <ThemedText style={{ color: muted }}>{t('assistant.planFieldUnavailable')}</ThemedText>}
        {url && <View style={styles.actions}>
          <Pressable accessibilityRole="link" accessibilityLabel={t('assistant.planOpen') + ' · ' + (item.name || label)}
            testID={'plan-link-' + item.field} hitSlop={5} onPress={() => open(url)}>
            <ThemedText style={{ color: ink, textDecorationLine: 'underline' }}>{t('assistant.planOpen')}</ThemedText>
          </Pressable>
          {item.source && isPublicRecommendationUrl(item.source.url) && <Pressable accessibilityRole="link" onPress={() => open(item.source!.url)}>
            <ThemedText style={{ color: muted, textDecorationLine: 'underline' }}>{item.source.name}</ThemedText>
          </Pressable>}
          {save(item, item.name || label)}
        </View>}
      </View>;
    })}
    {!!card?.question && <View style={styles.item}>
      <ThemedText style={{ color: ink }}>{card.question}</ThemedText>
      <TextInput accessibilityLabel={card.question} value={answer} onChangeText={setAnswer} maxLength={180}
        placeholder={t('assistant.planAnswer')} placeholderTextColor={muted} style={[styles.input, { color: ink, borderColor: muted }]} />
      <Pressable accessibilityRole="button" disabled={busy || !answer.trim()} onPress={() => request(answer.trim())}>
        <ThemedText style={{ color: ink, opacity: busy || !answer.trim() ? 0.45 : 1 }}>{t('assistant.planApplyAnswer')}</ThemedText>
      </Pressable>
    </View>}
    {failed && !busy && <View style={styles.item}>
      <ThemedText style={{ color: muted }}>{t('assistant.planRetryPrompt')}</ThemedText>
      <Pressable accessibilityRole="button" onPress={() => request()}>
        <ThemedText style={{ color: ink }}>{t('assistant.planRetryAction')}</ThemedText>
      </Pressable>
    </View>}
  </View>;
}

const styles = StyleSheet.create({
  body: { gap: 12 }, item: { gap: 3 }, actions: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  input: { paddingHorizontal: 8, paddingVertical: 6, borderWidth: StyleSheet.hairlineWidth, borderRadius: 6 },
});
