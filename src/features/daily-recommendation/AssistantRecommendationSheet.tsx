import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import Svg, { Circle, Path } from 'react-native-svg';
import { assistantLocationChoiceKey, currentRecommendationCacheVersion, readCachedDailyRecommendation } from './cache';
import { readNearbyArea } from './nearbyArea';
import { AssistantMark } from './AssistantMark';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AccordionBody, AccordionToggle } from './AccordionBody';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColorScheme } from '@shared/lib/hooks/use-color-scheme';
import { scaleTypeSize, useAppFontSizeScale } from '@shared/lib/ui-font';
import { useTranslation } from '@shared/lib/i18n';
import { openWebLink } from '@shared/lib/url/openWebLink';
import { AppModal } from '@shared/ui/app-modal';
import { IconSymbol } from '@shared/ui/icon-symbol';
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

const sections = [
  { key: 'plans', title: 'assistant.sectionPlans' },
  { key: 'outing', title: 'assistant.sectionOuting' },
  { key: 'writing', title: 'assistant.sectionWriting' },
  { key: 'reading', title: 'assistant.sectionReading' },
] as const;
type SectionKey = typeof sections[number]['key'];

function sectionOf(pick: AssistantPick): SectionKey {
  if ('event' in pick) return 'plans';
  if (pick.category === 'restaurant' || pick.category === 'cafe' || pick.category === 'nearby_place' || pick.category === 'performance') {
    return 'outing';
  }
  if (pick.category === 'next_book' || pick.category === 'season_book') return 'reading';
  return 'writing';
}

export function AssistantRecommendationSheet({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const dark = useColorScheme() === 'dark';
  const ink = dark ? '#FAF5E7' : '#45332E';
  const heading = dark ? '#FAF5E7' : '#1F1A17';
  const muted = dark ? '#D0C3B7' : '#6B5D51';
  const rule = dark ? '#FAF5E755' : '#1F1A1766';
  const mintMarker = dark ? '#7FCBB088' : '#B9E4CD';
  const toggleSize = scaleTypeSize(18, useAppFontSizeScale());
  const [locationChoice, setLocationChoice] = useState<boolean | null>(() => localStorageClient.getJson<boolean>(assistantLocationChoiceKey));
  const [initialCache] = useState(() => {
    const cached = readCachedDailyRecommendation();
    if (cached && (cached.fallbackVersion ?? 0) < currentRecommendationCacheVersion) return null;
    return cached;
  });
  const [state, setState] = useState<'loading' | 'ready' | 'error'>(initialCache ? 'ready' : 'loading');
  const [items, setItems] = useState<AssistantPick[]>(initialCache?.recommendations ?? []);
  const [presented, setPresented] = useState(false);
  const [askingLocation, setAskingLocation] = useState(false);
  const [area, setArea] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [expanded, setExpanded] = useState<SectionKey | null | undefined>(undefined);
  const grouped = sections
    .map(section => ({ ...section, picks: items.filter(pick => sectionOf(pick) === section.key) }))
    .filter(section => section.picks.length > 0);
  const openSection = expanded === undefined ? grouped[0]?.key ?? null : expanded;
  function toggleSection(key: SectionKey) {
    setExpanded(openSection === key ? null : key);
  }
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
        <ScrollView showsVerticalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: state === 'ready' && items.length > 0 ? 0 : 14, paddingBottom: 12 }}>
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
            style={[styles.recommendations, { color: muted }]}>
            {t('assistant.todayRecommendations', { count: items.length })}
          </ThemedText>}
          {state === 'ready' && grouped.map(section => {
            const isOpen = openSection === section.key;
            const title = t(section.title);
            return <View key={section.key} style={[styles.section, { borderColor: rule }]}>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: isOpen }}
                accessibilityLabel={title + ' ' + section.picks.length}
                onPress={() => toggleSection(section.key)} style={styles.sectionHeader}>
                <View style={styles.sectionTitleRow}>
                  <ThemedText style={[styles.sectionTitle, { color: heading }]}>{title}</ThemedText>
                  <ThemedText style={[styles.sectionCount, { color: heading }]}>{'(+' + section.picks.length + ')'}</ThemedText>
                </View>
                <AccordionToggle open={isOpen} size={toggleSize} color={muted} />
              </Pressable>
              <AccordionBody open={isOpen}><View style={styles.sectionBody}>
                {section.picks.map((pick, index) => {
                  const source = 'event' in pick ? pick.event.title : t(sourceLabels[pick.category]);
                  const link = pick.category === 'season_book' ? 'assistant.viewBook'
                    : pick.category === 'next_book'
                    ? pick.source === 'shelf' ? 'assistant.openShelf' : 'assistant.viewBook'
                    : pick.category === 'anniversary' || pick.category === 'friend_meal' || pick.category === 'restaurant' ? 'assistant.viewRestaurant'
                    : 'assistant.details';
                  const fromEvent = 'event' in pick;
                  const title = fromEvent ? source : pick.name;
                  const subtitle = fromEvent ? pick.name : source;
                  return <View key={index} style={[styles.recommendation, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: rule }]}>
                    <View style={styles.titleWrap}>
                      <View pointerEvents="none" style={[styles.titleMarker, { backgroundColor: mintMarker }]} />
                      <ThemedText style={[fromEvent ? styles.eventTitle : styles.placeName, { color: heading }]}>{title}</ThemedText>
                    </View>
                    <ThemedText style={[fromEvent ? styles.pickName : styles.context, { color: fromEvent ? heading : muted }]}>{subtitle}</ThemedText>
                    <ThemedText style={[styles.reason, { color: dark ? '#E4D9CC' : '#5E534A' }]}>{pick.reason}</ThemedText>
                    {!!pick.url && <Pressable testID={'qa-'+pick.category} accessibilityRole="link" onPress={() => open(pick)} style={styles.detail}>
                      <View style={styles.detailContent}>
                        <ThemedText style={[styles.detailText, { color: dark ? '#F3D1A9' : '#694A2E' }]}>{t(link)}</ThemedText>
                        <IconSymbol name="arrow.up.right.square" size={14} color={dark ? '#F3D1A9' : '#694A2E'} />
                      </View>
                    </Pressable>}
                  </View>;
                })}
              </View></AccordionBody>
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
  recommendations: { fontSize: 13, fontWeight: '600', lineHeight: 19, paddingBottom: 10 },
  section: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, marginTop: -StyleSheet.hairlineWidth },
  sectionHeader: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 14 },
  sectionTitleRow: { flexShrink: 1, flexDirection: 'row', alignItems: 'flex-start' },
  sectionTitle: { fontSize: 20, lineHeight: 28, fontWeight: '700', letterSpacing: -0.3 },
  sectionCount: { fontSize: 12, lineHeight: 16, marginLeft: 4, marginTop: 2 },
  sectionBody: { paddingTop: 2, paddingBottom: 8 },
  recommendation: { gap: 4, paddingTop: 14, paddingBottom: 14 },
  titleWrap: { alignSelf: 'flex-start', marginBottom: 2 },
  titleMarker: {
    position: 'absolute',
    left: -3,
    right: -3,
    bottom: 3,
    height: 8,
    borderRadius: 2,
  },
  eventTitle: { fontSize: 17, lineHeight: 24, fontWeight: '700' },
  context: { fontSize: 13, lineHeight: 19 },
  placeName: { fontSize: 17, lineHeight: 24, fontWeight: '600' },
  pickName: { fontSize: 15, lineHeight: 22, fontWeight: '500' },
  reason: { fontSize: 14, lineHeight: 22 },
  detail: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  detailContent: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  detailText: { fontSize: 14, fontWeight: '700' },
  action: { marginTop: 6, backgroundColor: '#E8E2D866', borderColor: '#D8D0C488', borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, padding: 12, alignItems: 'center' },
  actionText: { color: '#554B43', fontWeight: '600' },
});
