import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import Svg, { Circle, Path } from 'react-native-svg';
import { assistantLocationChoiceKey, readCachedDailyRecommendation } from './cache';
import { readNearbyArea } from './nearbyArea';
import { AssistantMark } from './AssistantMark';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColorScheme } from '@shared/lib/hooks/use-color-scheme';
import { useTranslation } from '@shared/lib/i18n';
import { openWebLink } from '@shared/lib/url/openWebLink';
import { AppModal } from '@shared/ui/app-modal';
import { ThemedText } from '@shared/ui/themed-text';
import { AppAlert } from '@shared/lib/app-alert';
import { requestDailyRecommendation, type AssistantPick } from './requestDailyRecommendation';

const sourceLabels = {
  diary: 'assistant.fromDiary',
  next_book: 'assistant.nextRead',
  daily_prompt: 'assistant.dailyPrompt',
  season_idea: 'assistant.seasonIdea',
  season_book: 'assistant.seasonBook',
  nearby_place: 'assistant.nearbyPlace',
  restaurant: 'assistant.restaurant',
  cafe: 'assistant.cafe',
  performance: 'assistant.performance',
} as const;

export function AssistantRecommendationSheet({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const dark = useColorScheme() === 'dark';
  const ink = dark ? '#FAF5E7' : '#45332E';
  const [locationChoice, setLocationChoice] = useState<boolean | null>(() => localStorageClient.getJson<boolean>(assistantLocationChoiceKey));
  const [initialCache] = useState(() => {
    const cached = readCachedDailyRecommendation();
    const kinds = cached?.recommendations.map((pick) => pick.category) ?? [];
    if (cached && kinds.includes('daily_prompt') && !cached.placesChecked) return null;
    return cached;
  });
  const [state, setState] = useState<'loading' | 'ready' | 'error'>(initialCache ? 'ready' : 'loading');
  const [items, setItems] = useState<AssistantPick[]>(initialCache?.recommendations ?? []);
  const [presented, setPresented] = useState(false);
  const [askingLocation, setAskingLocation] = useState(false);
  const [area, setArea] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const effectiveArea = area ?? initialCache?.area ?? '';
  useEffect(() => {
    if (!presented || locationChoice === null || area === null || initialCache) return;
    const nearby = area;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const deadline = Date.now() + 90000;
    async function load() {
      try {
        const result = await requestDailyRecommendation(undefined, nearby);
        if (!active) return;
        if ('status' in result) {
          if (Date.now() >= deadline) setState('error');
          else timer = setTimeout(load, 2000);
        } else {
          setItems(result.recommendations);
          setState('ready');
        }
      } catch {
        if (active) setState('error');
      }
    }
    void load();
    return () => { active = false; clearTimeout(timer); };
  }, [attempt, presented, locationChoice, area, initialCache]);
  function chooseLocation(allowed: boolean) {
    setAskingLocation(false);
    localStorageClient.setJson(assistantLocationChoiceKey, allowed);
    setLocationChoice(allowed);
    if (allowed) void loadArea(true);
    else setArea('');
  }

  async function loadArea(requestPermission: boolean) {
    setLocating(true);
    setState('loading');
    setArea(null);
    setArea(await readNearbyArea(requestPermission));
    setLocating(false);
  }

  function onShow() {
    setPresented(true);
    if (initialCache) return;
    if (locationChoice === true) void loadArea(false);
    if (locationChoice === false) setArea('');
  }

  function open(pick: AssistantPick) {
    if (pick.category === 'next_book' && pick.source === 'shelf' && pick.bookId) {
      onClose();
      router.navigate({ pathname: '/(tabs)/library', params: { bookId: pick.bookId } });
    } else if (pick.url?.startsWith('https://')) {
      void openWebLink(pick.url).then(ok => { if (!ok) AppAlert.alert(t('assistant.name'), t('alert.retry')); });
    }
  }
  return <AppModal transparent visible nativeAnimation="slide" onShow={onShow} onRequestClose={onClose}>
    <View style={styles.overlay}>
      <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={onClose} />
      <View testID="assistant-recommendation-sheet" accessibilityViewIsModal style={[styles.sheet, { backgroundColor: dark ? '#332A28' : '#FCF9F2', paddingBottom: Math.max(18, insets.bottom) }]}>
        <View style={styles.handle} />
        <View style={styles.header}>
          <AssistantMark badge />
          <View style={styles.headerActions}>
            {locationChoice !== null && !effectiveArea && !locating && !askingLocation && (
              <Pressable testID="assistant-enable-location" accessibilityRole="button" accessibilityLabel={t('assistant.useArea')}
                onPress={() => setAskingLocation(true)} style={styles.close}>
                <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={ink} strokeWidth={1.7}>
                  <Path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z" />
                  <Circle cx={12} cy={10} r={2.5} />
                </Svg>
              </Pressable>
            )}
          <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={onClose} style={styles.close}>
            <ThemedText style={{ color: ink, fontSize: 24 }}>×</ThemedText>
          </Pressable>
          </View>
        </View>
        <ScrollView showsVerticalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 14, paddingBottom: 12 }}>
          {(locationChoice === null || askingLocation) && <View style={styles.item}>
            <ThemedText style={{ color: ink }}>{t('assistant.locationPrompt')}</ThemedText>
            <Pressable accessibilityRole="button" onPress={() => chooseLocation(true)} style={styles.action}><ThemedText style={styles.actionText}>{t('assistant.useArea')}</ThemedText></Pressable>
            <Pressable accessibilityRole="button" onPress={() => chooseLocation(false)} style={styles.action}><ThemedText style={styles.actionText}>{t('assistant.skipArea')}</ThemedText></Pressable>
          </View>}
          {locationChoice !== null && state === 'loading' && <ThemedText accessibilityLiveRegion="polite" style={{ color: ink }}>{t('common.loading')}</ThemedText>}
          {state === 'error' && <>
            <ThemedText style={{ color: ink }}>{t('assistant.loadError')}</ThemedText>
            <Pressable accessibilityRole="button" onPress={() => { setState('loading'); setAttempt(a => a + 1); }} style={styles.action}><ThemedText style={styles.actionText}>{t('common.retry')}</ThemedText></Pressable>
          </>}
          {state === 'ready' && items.length === 0 && <ThemedText style={{ color: ink }}>{t('assistant.empty')}</ThemedText>}
          {state === 'ready' && items.length > 0 && <ThemedText accessibilityRole="header"
            style={[styles.recommendations, { color: dark ? '#D0C3B7' : '#6B5D51' }]}>
            {t('assistant.todayRecommendations', { count: items.length })}
          </ThemedText>}
          {state === 'ready' && items.map((pick, index) => {
            const source = 'event' in pick ? pick.event.title : t(sourceLabels[pick.category]);
            const link = pick.category === 'season_book' ? 'assistant.viewBook'
              : pick.category === 'next_book'
              ? pick.source === 'shelf' ? 'assistant.openShelf' : 'assistant.viewBook'
              : pick.category === 'anniversary' || pick.category === 'friend_meal' || pick.category === 'restaurant' ? 'assistant.viewRestaurant'
              : 'assistant.details';
            return <View key={index} style={styles.recommendation}>
              <ThemedText style={[styles.context, { color: dark ? '#D0C3B7' : '#6B5D51' }]}>{source}</ThemedText>
              <ThemedText style={[styles.pickName, { color: dark ? ink : '#29241F' }]}>{pick.name}</ThemedText>
              <ThemedText style={[styles.reason, { color: dark ? ink : '#443A33' }]}>{pick.reason}</ThemedText>
              {!!pick.url && <Pressable testID={'qa-'+pick.category} accessibilityRole="link" onPress={() => open(pick)} style={styles.detail}>
                <ThemedText style={[styles.detailText, { color: dark ? '#F3D1A9' : '#694A2E' }]}>{t(link)}</ThemedText>
              </Pressable>}
            </View>;
          })}
        </ScrollView>
      </View>
    </View>
  </AppModal>;
}
const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#0006' },
  sheet: { maxHeight: '80%', paddingHorizontal: 22, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  handle: { width: 36, height: 4, borderRadius: 2, alignSelf: 'center', backgroundColor: '#A59F90', marginTop: 10 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10 },
  headerActions: { marginLeft: 'auto', flexDirection: 'row' },
  close: { alignItems: 'center', justifyContent: 'center', width: 44, height: 44 },
  item: { gap: 8, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#AC83774A' },
  recommendations: { fontSize: 13, fontWeight: '600', lineHeight: 19 },
  recommendation: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#AC83774A', paddingTop: 17, paddingBottom: 6, gap: 6 },
  context: { fontSize: 13, lineHeight: 19 },
  pickName: { fontSize: 19, lineHeight: 26, fontWeight: '700' },
  reason: { fontSize: 15, lineHeight: 25 },
  detail: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  detailText: { fontSize: 14, fontWeight: '700' },
  action: { marginTop: 6, backgroundColor: '#E8E2D866', borderColor: '#D8D0C488', borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, padding: 12, alignItems: 'center' },
  actionText: { color: '#554B43', fontWeight: '600' },
});
