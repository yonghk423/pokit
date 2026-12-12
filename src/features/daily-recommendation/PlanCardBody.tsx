import { googleVenueSearch } from '../../../supabase/functions/daily-recommendation/googleVenueSearch';
import { isTabelogRestaurantUrl } from '../../../supabase/functions/daily-recommendation/japanFoodUrl';
import { type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from '@shared/lib/i18n';
import Svg, { Path } from 'react-native-svg';
import { PlanFieldIcon } from './PlanFieldIcon';
import { ThemedText } from '@shared/ui/themed-text';
import { isPublicRecommendationUrl } from '../../../supabase/functions/daily-recommendation/publicRecommendationUrl';
import { replaceNaverMapSearch } from '../../../supabase/functions/daily-recommendation/naverPlaceLink';
import { planVenueFields, type PlanCard, type PlanItem } from '../../../supabase/functions/daily-recommendation/planCardTypes';

function cachedVenueLink(original: string, name: string) {
  const url = new URL(original);
  if (name.trim() && (isTabelogRestaurantUrl(original) ||
      (['google.com', 'www.google.com', 'maps.google.com'].includes(url.hostname) && url.pathname.startsWith('/maps')))) {
    return googleVenueSearch(name);
  }
  return replaceNaverMapSearch(original, name);
}

export function PlanCardBody({ card, failed, busy, ink, muted, open, save, request }: {
  card?: PlanCard; failed: boolean; busy: boolean; ink: string; muted: string;
  open: (url: string) => void; save: (item: PlanItem, name: string) => ReactNode; request: (answer?: string) => void;
}) {
  const { t } = useTranslation();
  return <View style={styles.body}>
    {card?.items.filter(item => !item.missing).map((item, index) => {
      const label = t(`assistant.planField.${item.field}`);
      const originalUrl = isPublicRecommendationUrl(item.url) ? item.url : null;
      const url = originalUrl && planVenueFields.has(item.field) ? cachedVenueLink(originalUrl, item.name) : originalUrl;
      return <View key={index} style={styles.item}>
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
          {save(url === item.url ? item : { ...item, url }, item.name || label)}
        </View>}
      </View>;
    })}
    {failed && !busy && <View style={styles.item}>
      <ThemedText style={{ color: muted }}>{t('assistant.planRetryPrompt')}</ThemedText>
      <Pressable accessibilityRole="button" onPress={() => request()}>
        <ThemedText style={{ color: ink }}>{t('assistant.planRetryAction')}</ThemedText>
      </Pressable>
    </View>}
  </View>;
}

const styles = StyleSheet.create({
  body: { gap: 12 }, item: { gap: 3 }, label: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  detail: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 5, paddingVertical: 6 },
});
