import { VILLAGE_ENABLED } from '@pages/pokit-story/config/pokitStoryUrl';
import { useVillagePreload, VillagePreloadLayer } from '@pages/pokit-story/ui/VillagePreload';
import { WINTER_CAFE, winterCafeColors } from '../../src/pages/day-plan/model/winterCafe';
import { colorCalendar } from '../../src/pages/day-plan/model/colorCalendars';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image, View } from 'react-native';
import { freePhotoCalendar } from '../../src/pages/day-plan/model/freePhotoCalendars';
import { useHeroCalendarDesign, useCalendarBackdropVisible } from '../../src/pages/day-plan/model/heroCalendarDesign';
import { useContext, useMemo } from 'react';
import { useColorScheme } from '@shared/lib/hooks/use-color-scheme';
import { FEATURE_FLAGS } from '@shared/config/featureFlags';
import { HeroCardToolsProvider } from '../../src/pages/day-plan/model/heroCardToolsPortal';
import { HeroCharacterPickerActionContext, HeroCharacterPickerActionProvider } from '../../src/pages/day-plan/model/heroCharacterPickerAction';

import { Stack, Tabs, useSegments } from 'expo-router';
import { resolveStatusBarStyle } from '@app/AppStatusBar';

import { DayPlanCustomTabBar, DayPlanTabBridgeProvider } from '@pages/day-plan';
import { useTranslation } from '@shared/lib/i18n';

export const unstable_settings = { initialRouteName: 'index' };

function TabWallpaper() {
  const insets = useSafeAreaInsets();
  const calendarVisible = useCalendarBackdropVisible();
  const design = useHeroCalendarDesign();
  const photoCalendar = freePhotoCalendar(design);
  const photoActive = useContext(HeroCharacterPickerActionContext)?.photoActive;
  const segments = useSegments();
  const home = segments.every(segment => segment === '(tabs)');
  const showCalendar = home && calendarVisible && !photoActive;
  const colorTheme = colorCalendar(design);
  const isDark = useColorScheme() === 'dark';
  const winterCafe = showCalendar && design === WINTER_CAFE;
  const statusBarStyle = resolveStatusBarStyle(isDark || winterCafe || (showCalendar && !!colorTheme));
  const screenOptions = useMemo(() => ({
    statusBarStyle,
    scrollEdgeEffects: { top: winterCafe ? 'hidden' : 'automatic' } as const,
  }), [statusBarStyle, winterCafe]);
  const backdrop = winterCafe ? winterCafeColors.paper : colorTheme?.paper ?? (
    design === 'basic-cream' ? '#F2EEE3' :
    photoCalendar?.id === 'pink-puppy' ? '#E9C6CD' :
    photoCalendar?.id === 'cream-kitten' ? '#D8CDBB' : '#FAFAF6'
  );

  return <>
    <Stack.Screen options={screenOptions} />
    {showCalendar ? <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: backdrop }}>{photoCalendar && <Image source={photoCalendar.background} resizeMode="cover" style={{ position: 'absolute', width: '100%', height: '100%', left: 0, right: 0, top: (photoCalendar.id === 'cream-kitten' || photoCalendar.id === 'pink-puppy') ? Math.max(0, insets.top - 28) : 0 }} />}</View> : null}
  </>;
}

export default function TabLayout() {
  const { t } = useTranslation();
  const segments = useSegments();
  const preload = useVillagePreload(VILLAGE_ENABLED && segments.every(segment => segment === '(tabs)'));
  const isDark = useColorScheme() === 'dark';
  const tabBackground = isDark ? '#262B28' : '#F7F6F4';

  return (
    <DayPlanTabBridgeProvider><HeroCardToolsProvider><HeroCharacterPickerActionProvider>
      <View style={{ flex: 1, backgroundColor: tabBackground }}>
      <TabWallpaper />
      <VillagePreloadLayer {...preload}>
      <Tabs
        initialRouteName="index"
        detachInactiveScreens
        tabBar={(props) => <DayPlanCustomTabBar {...props} />}
        screenOptions={{
          animation: 'none',
          headerShown: false,
          sceneStyle: { backgroundColor: 'transparent' },
          lazy: true,
          freezeOnBlur: false,
          tabBarStyle: {
            backgroundColor: 'transparent',
            borderTopWidth: 0,
            elevation: 0,
            shadowOpacity: 0,
          },
        }}>
        <Tabs.Screen name="index" options={{ title: t('tabs.comicDay') }} />
        <Tabs.Screen name="calendar" options={{ title: t('tabs.calendar'), lazy: false, animation: 'none' }} />
        <Tabs.Screen name="library" options={{ title: 'Library', sceneStyle: { backgroundColor: tabBackground } }} />
        <Tabs.Screen name="village" options={{ title: 'Village', lazy: !preload.warming, href: VILLAGE_ENABLED ? undefined : null }} />
        <Tabs.Screen name="history" options={{ title: 'Archive', href: FEATURE_FLAGS.archiveTab ? undefined : null }} />
        <Tabs.Screen
          name="fixed-routines"
          options={{ title: t('tabs.routines'), href: FEATURE_FLAGS.routinesManageTab ? undefined : null }}
        />
        <Tabs.Screen name="pokit-story" options={{ title: t('tabs.story'), href: FEATURE_FLAGS.pokitStory ? undefined : null }} />
      </Tabs>
      </VillagePreloadLayer>
      </View>
    </HeroCharacterPickerActionProvider></HeroCardToolsProvider></DayPlanTabBridgeProvider>
  );
}
