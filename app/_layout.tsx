import '../src/application/prepareAssetCache';
import { CalendarWidgetHost } from '../src/pages/day-plan/ui/HeroCalendarWidgetSync';
import { useSharedNoteLinks } from '@app/useSharedNoteLinks';
import { useHeroAiNotifications } from '@app/useHeroAiNotifications';
import { useDailyReminder } from '@features/daily-recommendation/reminder';
import { useAnnouncementRefreshOnAppOpen } from '@features/announcement-home-nudge';
// import { useDailyRecommendationPrefetch } from '@features/daily-recommendation/prefetch';
import '@app/silenceKnownLogs';
import { TutorialGuideLayer } from '@shared/ui/tutorial-guide-layer';
import { useAppAlertStore } from '@shared/lib/app-alert';
import { useAppSessionStore } from '@shared/lib/app-session';
import { AppPresentationReadyContext } from '@shared/lib/app-presentation';
import { AppAlertRoot } from '@shared/ui/app-alert';
import { prepareIllustrations } from '@shared/ui/icon-symbol/illustrationCache';
import { prepareSurfaceTextures } from '@shared/ui/surface-texture/textureCache';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { PaperGrain } from '@shared/ui/paper-grain';
import { I18nextProvider } from 'react-i18next';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useReducedMotion } from 'react-native-reanimated';
import { LaunchArtwork } from '@app/LaunchArtwork';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AnalyticsScreenTracker } from '@app/AnalyticsScreenTracker';
import { resolveStatusBarStyle } from '@app/AppStatusBar';
import { SPLASH_BACKGROUND_COLOR, useAppBootstrap, useCityPopFonts } from '@app/index';
import { useColorScheme } from '@shared/lib/hooks/use-color-scheme';
import { i18n } from '@shared/lib/i18n';
import { startAppReviewChecks } from '@shared/lib/support';

import { RetroFlatColors } from '@shared/config/retroFlat';

/** day-plan `palette`의 `c.bg`와 동일 — Stack 기본 `card` 배경 */
const APP_SURFACE_LIGHT = RetroFlatColors.light.bg;
const APP_SURFACE_DARK = RetroFlatColors.dark.bg;

/** 네이티브 시작 화면의 최소 표시 시간. */
const MIN_SPLASH_MS = 1000;

export const unstable_settings = {
  anchor: '(tabs)',
};

void SplashScreen.preventAutoHideAsync().catch(() => {
  /* 이미 숨겨진 경우 무시 */
});

export default function RootLayout() {
  const hasPendingAlert = useAppAlertStore((state) => state.queue.length > 0);
  const sessionEpoch = useAppSessionStore((state) => state.epoch);
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const [splashMinimumElapsed, setSplashMinimumElapsed] = useState(false);
  const [appPresented, setAppPresented] = useState(false);
  const reduceMotion = useReducedMotion();
  const animateLaunchArtwork = Platform.OS === 'ios' && !reduceMotion;
  const revealLaunchArtwork = useCallback(() => {
    void SplashScreen.hideAsync().catch(() => {});
  }, []);

  const navigationTheme = isDark
    ? {
        ...DarkTheme,
        colors: {
          ...DarkTheme.colors,
          background: APP_SURFACE_DARK,
          card: APP_SURFACE_DARK,
        },
      }
    : {
        ...DefaultTheme,
        colors: {
          ...DefaultTheme.colors,
          background: APP_SURFACE_LIGHT,
          card: APP_SURFACE_LIGHT,
        },
      };

  const rootBg = isDark ? APP_SURFACE_DARK : APP_SURFACE_LIGHT;

  const appReady = useAppBootstrap();
  useAnnouncementRefreshOnAppOpen(appReady);
  useSharedNoteLinks(appReady, sessionEpoch);
  const fontsReady = useCityPopFonts();
  const [iconsReady, setIconsReady] = useState(false);
  useEffect(() => {
    let active = true;
    // Keep startup bounded even if an asset fails or a development server stalls.
    const timeout = setTimeout(() => { if (active) setIconsReady(true); }, 2000);
    void Promise.allSettled([prepareIllustrations(), prepareSurfaceTextures()]).finally(() => {
      clearTimeout(timeout);
      if (active) setIconsReady(true);
    });
    return () => { active = false; clearTimeout(timeout); };
  }, []);
  const contentReady = appReady && fontsReady && iconsReady;
  const showSplash = !contentReady || (Platform.OS !== 'ios' && !splashMinimumElapsed);
  useHeroAiNotifications(contentReady && !showSplash);
  useDailyReminder(appPresented && !showSplash);
  // AI 추천 일시 중지. 일정 변경 구독과 추천 요청도 시작하지 않는다.
  // useDailyRecommendationPrefetch(appPresented && !showSplash);

  useEffect(() => {
    const timer = setTimeout(() => setSplashMinimumElapsed(true), MIN_SPLASH_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (showSplash) return;
    let active = true;
    let presentedFrame: number | undefined;
    const frame = requestAnimationFrame(() => {
      void SplashScreen.hideAsync().then(() => {
        if (!active) return;
        presentedFrame = requestAnimationFrame(() => {
          if (!active) return;
          setAppPresented(true);
        });
      }).catch(() => {});
    });
    return () => {
      active = false;
      cancelAnimationFrame(frame);
      if (presentedFrame !== undefined) cancelAnimationFrame(presentedFrame);
    };
  }, [showSplash]);

  useEffect(() => {
    if (appPresented) return startAppReviewChecks();
  }, [appPresented]);

  return (
    <I18nextProvider i18n={i18n}>
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: showSplash ? SPLASH_BACKGROUND_COLOR : rootBg }}>
        <SafeAreaProvider>
          <AppPresentationReadyContext.Provider value={appPresented && !showSplash}>
          <AppAlertRoot enabled={contentReady && !showSplash}>
            {contentReady ? (
              <ThemeProvider key={sessionEpoch} value={navigationTheme}><TutorialGuideLayer>
                <Stack
                  screenOptions={{
                    animation: 'none',
                    headerShown: false,
                    contentStyle: { backgroundColor: rootBg },
                    statusBarStyle: resolveStatusBarStyle(isDark),
                    gestureEnabled: !hasPendingAlert,
                  }}>
                  {/* Horizontal drags belong to card decks, never to an interactive pop of the tab host. */}
                  <Stack.Screen name="(tabs)" options={{ headerShown: false, animation: 'none', gestureEnabled: false, fullScreenGestureEnabled: false }} />
                  <Stack.Screen name="day-plan" options={{ headerShown: false, presentation: 'card', gestureEnabled: false }} />
                  <Stack.Screen name="reading-library" options={{ headerShown: false, presentation: 'card' }} />
                  <Stack.Screen name="daylight-library" options={{ headerShown: false, presentation: 'card' }} />
                  <Stack.Screen
                    name="goal-detail-settings"
                    options={{ headerShown: false, presentation: 'card' }}
                  />
                  <Stack.Screen
                    name="routine-template-detail"
                    options={{ headerShown: false, presentation: 'card' }}
                  />
                  <Stack.Screen name="flow-review" options={{ headerShown: false, presentation: 'card' }} />
                  <Stack.Screen
                    name="daily-mate-settings"
                    options={{ headerShown: false, presentation: 'card', gestureEnabled: false }}
                  />
                  <Stack.Screen
                    name="guide-book"
                    options={{ headerShown: false, presentation: 'card' }}
                  />
                  <Stack.Screen
                    name="welcome-intro"
                    options={{ headerShown: false, presentation: 'card' }}
                  />
                  <Stack.Screen
                    name="appearance-settings"
                    options={{ headerShown: false, presentation: 'card' }}
                  />
                  <Stack.Screen
                    name="font-settings"
                    options={{ headerShown: false, presentation: 'card' }}
                  />
                  <Stack.Screen
                    name="day-plan-view-settings"
                    options={{ headerShown: false, presentation: 'card' }}
                  />
                  <Stack.Screen name="settings" options={{ headerShown: false, presentation: 'card' }} />
                  <Stack.Screen
                    name="announcements"
                    options={{ headerShown: false, presentation: 'card' }}
                  />
                  <Stack.Screen
                    name="release-notes"
                    options={{ headerShown: false, presentation: 'card' }}
                  />
                  <Stack.Screen
                    name="activity-session"
                    options={{ headerShown: false, presentation: 'fullScreenModal' }}
                  />
                </Stack>
                <CalendarWidgetHost />
                <AnalyticsScreenTracker />
              </TutorialGuideLayer></ThemeProvider>
            ) : null}
            {contentReady && !showSplash && !isDark ? (
              <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { zIndex: 100, mixBlendMode: 'multiply' }]}>
                <PaperGrain opacity={0.24} />
              </View>
            ) : null}
            {showSplash && animateLaunchArtwork && <LaunchArtwork onReady={revealLaunchArtwork} />}
          </AppAlertRoot>
          </AppPresentationReadyContext.Provider>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </I18nextProvider>
  );
}
