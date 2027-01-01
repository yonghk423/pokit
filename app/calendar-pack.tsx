import { StorePrice } from '../src/pages/day-plan/ui/StorePrice';
import { ownsItem, unlockItem } from '@features/subscriptions/lib/itemPurchase';
import { CALENDAR_ARTWORK_LAYOUTS } from '../src/pages/day-plan/lib/illustrationCalendarLayouts';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, View, useWindowDimensions } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { IllustrationThemeCard, type CityTheme } from '../src/pages/day-plan/ui/IllustrationThemeCard';
import { calendarPackThemes, calendarPackTitle, isCityCalendarPackReady, isProCalendarPack } from '../src/pages/day-plan/lib/cityCalendarPack';
import { EVERYDAY_CINEMA_GEOMETRY } from '../src/pages/day-plan/lib/everydayCinemaLayouts';
import { loadIllustrationCalendarAssets } from '../src/pages/day-plan/lib/illustrationCalendarAssets';
import { applyHeroCalendarDesign, useHeroCalendarDesign } from '../src/pages/day-plan/model/heroCalendarDesign';
import { useColorScheme } from '@shared/lib/hooks/use-color-scheme';
import { tapHaptic } from '@shared/lib/haptics/tapHaptic';
import { HanddrawnControl } from '@shared/ui/icon-symbol/handdrawnControls';
import { ThemedText } from '@shared/ui/themed-text';
import { useTranslation } from '@shared/lib/i18n';
import { useSubscriptionStore } from '@features/subscriptions';

export default function CalendarPackPage() {
  const router = useRouter();
  const { t } = useTranslation();
  const { pack: value } = useLocalSearchParams<{ pack?: string }>();
  const pack = value === 'poster-collection' ? value : value === 'season-spring' ? 'season-spring' : value === 'season-summer' ? 'season-summer' : value === 'season-autumn' ? 'season-autumn' : value === 'season-winter' ? 'season-winter' : value === 'city' ? 'city' : value === 'warm-sepia' ? 'warm-sepia' : value === 'citypop-retro' ? 'citypop-retro' : value === 'textured-watercolor' ? 'textured-watercolor' : 'everyday';
  const themes = calendarPackThemes(pack);
  const title = calendarPackTitle(pack);
  const [ready, setReady] = useState(false);
  useFocusEffect(useCallback(() => {
    let active = true;
    setReady(false);
    void isCityCalendarPackReady(pack).catch(() => false).then(complete => {
      if (!active) return;
      if (complete) setReady(true);
      else router.replace({ pathname: '/(tabs)/calendar', params: { view: 'illustrationDiary' } });
    });
    return () => { active = false; };
  }, [pack, router]));
  const proPack = isProCalendarPack(pack);
  const isPro = useSubscriptionStore(state => ownsItem(state, 'pack-' + pack));

  const selected = useHeroCalendarDesign();
  const dark = useColorScheme() === 'dark';
  const ink = dark ? '#E8E5DF' : '#242321';
  const { width } = useWindowDimensions();
  const { left, right } = useSafeAreaInsets();
  const columns = 3;
  const gap = 8;
  const inset = 12;
  const cardWidth = Math.max(1, Math.floor((width - left - right - 2 * inset - (columns - 1) * gap) / columns));
  const [artWidth, artHeight] = EVERYDAY_CINEMA_GEOMETRY.size;
  const cardHeight = cardWidth * (pack === 'city' ? 1640 / 959 : artHeight / artWidth);
  const [error, setError] = useState<string | null>(null);
  const apply = useCallback(async (theme: CityTheme) => {
    tapHaptic('select');
    if (proPack && !isPro) {
      const result = await unlockItem('pack-' + pack);
      if (!result) return;
      if (!ownsItem(useSubscriptionStore.getState(), 'pack-' + pack)) return;
    }
    void loadIllustrationCalendarAssets(theme.themeId).then(() => {
      setError(null); applyHeroCalendarDesign(theme.design);
    }).catch(() => setError(theme.themeId));
  }, [isPro, pack, proPack]);
  return <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={{ flex: 1, backgroundColor: dark ? '#242321' : '#F7F6F4' }}>
    <Stack.Screen options={{ headerShown: false }} />
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, gap: 8 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={() => { tapHaptic('select'); router.back(); }} style={{ width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
        <HanddrawnControl name="chevron.left" size={24} color={ink} />
      </Pressable>
      <ThemedText accessibilityRole="header" style={{ flex: 1, color: ink, fontSize: 18, lineHeight: 26, textAlign: 'center' }}>{title}</ThemedText>
      <View style={{ width: 44 }} />
    </View>
    {proPack && !isPro && <View style={{ alignItems: 'center' }}><StorePrice id={'pack-' + pack} ink={ink} /></View>}
    <FlatList data={ready ? themes as readonly CityTheme[] : []} numColumns={columns} keyExtractor={theme => theme.design}
      contentContainerStyle={{ padding: inset }} columnWrapperStyle={{ gap }}
      ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
      renderItem={({ item }) => <IllustrationThemeCard theme={item} pro={proPack && !isPro} width={cardWidth} height={CALENDAR_ARTWORK_LAYOUTS[item.themeId] ? cardWidth * CALENDAR_ARTWORK_LAYOUTS[item.themeId].size[1] / CALENDAR_ARTWORK_LAYOUTS[item.themeId].size[0] : cardHeight} dark={dark} selected={selected === item.design} error={error === item.themeId} onApply={apply} />}
    />

  </SafeAreaView>;
}
