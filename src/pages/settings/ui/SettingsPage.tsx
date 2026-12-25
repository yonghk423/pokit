import { VILLAGE_ENABLED } from '@pages/pokit-story/config/pokitStoryUrl';
import { accountCopy, deleteMyDaylightAccount, useVillageAccount } from '@pages/pokit-story/config/villageAccount';
import { Image } from 'expo-image';
import { translateUiText } from '@shared/lib/i18n/lib/translateUiText';
import { AssistantReminderSection } from './AssistantReminderSection';
import { SettingsChatSheet } from './SettingsChatSheet';
import { CalendarConnectionsSection } from '@features/apple-calendar/CalendarConnectionsSection';
import { selectGoogleCalendar } from '@features/apple-calendar/googleCalendar';
import { DriveBackupSection } from '@features/drive-backup/DriveBackupSection';
import { resetServiceTutorialSession } from '../../welcome-intro/model/serviceTutorial';
import { FEATURE_FLAGS } from '@shared/config/featureFlags';
import { PRIVACY_POLICY_URL } from '@shared/config/privacyPolicy';
import { AppAlert as Alert } from '@shared/lib/app-alert';
import { restartAppSession } from '@shared/lib/app-session';
import * as Haptics from 'expo-haptics';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { useAppleCalendar } from '@features/apple-calendar/appleCalendar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useShallow } from 'zustand/react/shallow';

import {
  defaultPriorityWindowFromNow,
  formatHhmmClockKo,
  getLocalDateKey,
  seedPokitWeekTourIntoTodayIfNeeded,
  syncTodayTabWithFixedRoutineApply,
  useDayPlanDraftStore,
  useDayPlanLayoutModeVisibilityStore,
  useDayPlanChromeSettingsStore,
  useDayPlanRuntimeStore,
  useDayPlanStore,
  useFixedFlowSetsStore,
} from '@entities/day-plan';
import { useHasUnreadAnnouncements } from '@features/announcement-home-nudge';
import { useHistoryStore } from '@entities/history';
import { useHorizonCompletionStore } from '@entities/horizon-completion';
import { registerOtherCategoryResolverFromStorage } from '@features/other-category-resolve';
import {
  restorePurchases,
  selectIsPro,
  useSubscriptionStore,
} from '@features/subscriptions';
import { useAppearanceStore } from '@shared/lib/appearance/appearanceStore';
import { useColorScheme } from '@shared/lib/hooks/use-color-scheme';
import { t, useAppLocaleStore, type AppLocale } from '@shared/lib/i18n';
import {
  DEFAULT_DAY_PLAN_CHROME_SETTINGS,
  DEFAULT_DAY_PLAN_LAYOUT_MODE_VISIBILITY,
  ensureDefaultPriorityCatalog,
  loadFixedFlowSetsState,
  resetAppLocalData,
  saveDayPlan,
  saveDayPlanChromeSettings,
  saveDayPlanLayoutModeVisibility,
  saveFixedFlowSetsState,
  saveRoutineCatalogSelectionKeys,
} from '@shared/lib/storage';
import {
  getDisplayedAppVersionLabel,
  openAppStoreWriteReview,
  openSupportMailComposer,
  shareAppWithFriends,
  SUPPORT_EMAIL,
} from '@shared/lib/support';
import { useAppFontStore, type AppFontId } from '@shared/lib/ui-font';
import { openWebLink } from '@shared/lib/url/openWebLink';
import { SettingsPenIcon as IconSymbol } from '../lib/settingsPen';
import { ThemedText } from '@shared/ui/themed-text';
import { ThemedView } from '@shared/ui/themed-view';

import {
  buildSettingsPalette,
  SettingsRowIcon,
  SettingsSection,
  settingsChromeStyles as chrome,
} from '../lib/settingsChrome';

/** 설정 UI 미리보기. 실제 판매 준비 후 목업 모드를 해제한다. */
const SHOW_POKIT_PRO_SETTINGS = FEATURE_FLAGS.proSubscriptions;
const POKIT_PRO_PREVIEW = false;

/** 화면 테마(라이트/다크) 설정 — 출시 전까지 숨김 (`true`로 바꾸면 다시 표시) */
const SHOW_APPEARANCE_SETTINGS = false;

/** 설정 → 카드 표시 방식 및 화면 구성 선택. */

function fontLabelForId(fontId: AppFontId, locale: AppLocale): string {
  if (fontId === 'corncorn') return t('settings.font.corncorn', locale);
  if (fontId === 'cafe24ShiningStar') return t('settings.font.cafe24ShiningStar', locale);
  if (fontId === 'cafe24Syongsyong') return t('settings.font.cafe24Syongsyong', locale);
  return t('settings.font.hiMelody', locale);
}

function fontSizeLabelForId(sizeId: 'sm' | 'smMd' | 'md' | 'mdLg' | 'lg', locale: AppLocale): string {
  if (sizeId === 'sm') return t('settings.font.size.sm', locale);
  if (sizeId === 'smMd') return t('settings.font.size.smMd', locale);
  if (sizeId === 'md') return t('settings.font.size.md', locale);
  if (sizeId === 'mdLg') return t('settings.font.size.mdLg', locale);
  return t('settings.font.size.lg', locale);
}

/** 앱 설정 (로그인·Profile 없음). 문의하기 탭 시 네이티브 메일 작성을 바로 엽니다. */
export function SettingsPage() {
  const router = useRouter();
  const { section } = useLocalSearchParams<{ section?: string }>();
  const openCalendarSettings = section === 'calendar';
  const settingsScroll = useRef<ScrollView>(null);
  const didScrollToCalendar = useRef(false);
  const scrollToCalendar = ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
    const y = Math.max(0, layout.y - 12);
    requestAnimationFrame(() => {
      if (didScrollToCalendar.current || !settingsScroll.current) return;
      settingsScroll.current.scrollTo({ y, animated: false });
      didScrollToCalendar.current = true;
    });
  };
  const insets = useSafeAreaInsets();
  const isDark = useColorScheme() === 'dark';
  const p = buildSettingsPalette(isDark);
  const pageBg = p.bg;
  const appVersionLabel = getDisplayedAppVersionLabel();
  const [isResettingData, setIsResettingData] = useState(false);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [isSubscriptionBusy, setIsSubscriptionBusy] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const locale = useAppLocaleStore((s) => s.locale);
  const hasUnreadAnnouncements = useHasUnreadAnnouncements(locale);
  const account = accountCopy[locale];
  const deletingAccount = useVillageAccount(state => state.status === 'deleting');
  function confirmAccountDeletion() {
    Alert.alert(account.confirm, account.body, [
      { text: t('common.cancel', locale), style: 'cancel' },
      {
        text: account.label,
        style: 'destructive',
        onPress: async () => {
          try {
            const result = await deleteMyDaylightAccount();
            if (result === 'appleManual') {
              Alert.alert(account.deleted, account.appleManual, [
                { text: t('common.cancel', locale), style: 'cancel' },
                {
                  text: account.appleManage,
                  onPress: () => void Linking.openURL('https://account.apple.com/').catch(() =>
                    Alert.alert(account.appleManual)),
                },
              ]);
            } else Alert.alert(account[result]);
          } catch {
            Alert.alert(account.failed);
          }
        },
      },
    ]);
  }
  const appearanceMode = useAppearanceStore((s) => s.mode);
  const appearanceLabel =
    appearanceMode === 'dark' ? t('settings.appearance.dark', locale) : t('settings.appearance.light', locale);
  const appFontId = useAppFontStore((s) => s.fontId);
  const appFontSizeId = useAppFontStore((s) => s.sizeId);
  const fontLabel = `${fontLabelForId(appFontId, locale)} · ${fontSizeLabelForId(appFontSizeId, locale)}`;
  const isPro = useSubscriptionStore(selectIsPro);
  const subscriptionConfigured = useSubscriptionStore((s) => s.isConfigured);
  const { priorityStart, priorityEnd } = useDayPlanDraftStore(
    useShallow((s) => ({
      priorityStart: s.priorityStart,
      priorityEnd: s.priorityEnd,
    })),
  );

  useFocusEffect(
    useCallback(() => {
      if (SHOW_POKIT_PRO_SETTINGS && !POKIT_PRO_PREVIEW) {
        void useSubscriptionStore.getState().refreshCustomerInfo();
      }
    }, []),
  );

  const runPresentPaywall = async () => {
    router.push('/pro-preview');
  };

  const runRestorePurchases = async () => {
    if (POKIT_PRO_PREVIEW) {
      Alert.alert(t('settings.pro.previewTitle', locale), t('settings.pro.previewMessage', locale));
      return;
    }
    if (isSubscriptionBusy) return;
    setIsSubscriptionBusy(true);
    try {
      const result = await restorePurchases();
      if (result.ok) {
        useSubscriptionStore.getState().applyCustomerInfo(result.customerInfo);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        const entitled = selectIsPro(useSubscriptionStore.getState());
        Alert.alert(
          t('alert.restore.title', locale),
          entitled ? t('alert.restore.success', locale) : t('alert.restore.none', locale),
        );
      } else if (result.reason === 'skipped') {
        Alert.alert(t('alert.restore.title', locale), t('alert.restore.unavailable', locale));
      } else {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        Alert.alert(t('alert.restore.failed', locale), result.message ?? t('alert.retry', locale));
      }
    } finally {
      setIsSubscriptionBusy(false);
    }
  };

  const runResetData = async () => {
    if (isResettingData) return;
    setIsResettingData(true);
    try {
      await resetAppLocalData();
      selectGoogleCalendar(null);
      useAppleCalendar.setState({ ids: [], disconnected: false });
      ensureDefaultPriorityCatalog();
      const today = getLocalDateKey();
      const defaultWindow = defaultPriorityWindowFromNow();
      saveRoutineCatalogSelectionKeys([]);
      saveDayPlanLayoutModeVisibility({ ...DEFAULT_DAY_PLAN_LAYOUT_MODE_VISIBILITY });
      saveDayPlanChromeSettings({ ...DEFAULT_DAY_PLAN_CHROME_SETTINGS });
      useDayPlanChromeSettingsStore.getState().hydrate();
      useDayPlanStore.setState({
        dateKey: today,
        blocks: [],
        completedBlockIds: [],
        skippedBlockIds: [],
        liveActivityChecklistFocusBlockId: null,
        quickMemos: [],
        isHydrated: true,
      });
      saveDayPlan({
        dateKey: today,
        blocks: [],
        completedBlockIds: [],
        skippedBlockIds: [],
        quickMemos: [],
        liveActivityChecklistFocusBlockId: null,
      });

      useDayPlanDraftStore.setState({
        planMode: 'priority',
        isFocusStarted: false,
        completedFocusCategoryKeys: [],
        planCompletionDismissedKeys: [],
        priorityPlanDateKey: today,
        priorityPlanDateKeyEnd: today,
        priorityPlanExplicitMultiDay: false,
        priorityOvernightEndAuto: false,
        priorityStart: defaultWindow.startTime,
        priorityEnd: defaultWindow.endTime,
        priorityCategoryOrder: [],
        priorityCategoryImportance: {},
        priorityCategoryFaceColor: {},
        priorityCategoryInkColor: {},
        routineHistoryPendingByDate: {},
        routineHistoryPlannedKeysByDate: {},
        quickMemoDraft: '',
        priorityMealSlotLayoutEnabled: false,
        prioritySpineLayoutEnabled: false,
        priorityMealSlotOverrides: {},
        prioritySectionsMealSlots: {},
        prioritySectionsLinkMode: 'independent',
        prioritySpineLinkMode: 'independent',
        priorityBagLinkMode: 'independent',
        prioritySectionsCategoryOrder: [],
        waterReminderSyncEpoch: 0,
        isHydrated: true,
      });
      registerOtherCategoryResolverFromStorage();

      useDayPlanRuntimeStore.getState().stopTicker();
      useDayPlanRuntimeStore.getState().clearRuntime();

      useDayPlanLayoutModeVisibilityStore.setState({
        visibility: { ...DEFAULT_DAY_PLAN_LAYOUT_MODE_VISIBILITY },
      });

      // 디스크에 기본 고정 루틴을 먼저 저장한 뒤, 메모리(모드별 적용 포함)를 통째로 다시 맞춤
      const defaultFixedSets = loadFixedFlowSetsState();
      saveFixedFlowSetsState(defaultFixedSets);
      useFixedFlowSetsStore.getState().reloadFromStorage();
      syncTodayTabWithFixedRoutineApply();
      seedPokitWeekTourIntoTodayIfNeeded();

      useHistoryStore.getState().reloadFromStorage();
      useHorizonCompletionStore.getState().reloadFromStorage();
      // 스토리지만 비우고 퍼즐 스토어를 안 비우면 sync 시 목업이 다시 저장된다
      resetServiceTutorialSession();
      // Return to the normal home after resetting local data.
      if (router.canDismiss()) router.dismissAll();
      router.replace('/(tabs)');
      restartAppSession();

      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert(t('alert.reset.success.title', locale), t('alert.reset.success.message', locale));
    } catch {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert(t('alert.reset.failed.title', locale), t('alert.reset.failed.message', locale));
    } finally {
      setIsResettingData(false);
    }
  };

  const confirmResetData = () => {
    if (isResettingData) return;
    setConfirmingReset(true);
  };

  const tap = (action: () => void) => () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    action();
  };

  return (
    <ThemedView style={styles.root} lightColor={pageBg} darkColor={pageBg}>
      <View style={styles.foreground}>
        <View
          style={[
            chrome.header,
            {
              paddingTop: insets.top + 8,
            },
          ]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('settings.back', locale)}
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.back();
            }}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            style={chrome.headerBtn}>
            <IconSymbol name="chevron.left" size={20} color={p.title} />
          </Pressable>
          <ThemedText
            style={[chrome.headerTitle, { color: p.title }]}
            lightColor={p.title}
            darkColor={p.title}>
            {t('settings.title', locale)}
          </ThemedText>
          <View style={chrome.headerBtn} pointerEvents="none" />
        </View>

        <ScrollView
          ref={settingsScroll}
          style={styles.scroll}
          contentContainerStyle={[
            chrome.container,
            {
              paddingTop: 12,
              paddingBottom: insets.bottom + 96,
            },
          ]}
          showsVerticalScrollIndicator={false}>
          <SettingsSection border={p.border} surface={p.surface} isDark={isDark}>
            <Pressable
              style={[chrome.item, { borderTopColor: p.border }]}
              onPress={tap(() => router.push('/announcements'))}
              accessibilityRole="button"
              accessibilityLabel={
                hasUnreadAnnouncements
                  ? `${t('settings.a11y.announcements', locale)}, ${t('announcements.unreadHint', locale)}`
                  : t('settings.a11y.announcements', locale)
              }>
              <View style={chrome.itemLeft}>
                <SettingsRowIcon
                  name="megaphone.fill"
                  color={p.icon}
                  boxBg={p.iconBoxBg}
                  border={p.iconBorder}
                  shadow={p.shadow}
                  showBadge={hasUnreadAnnouncements}
                  badgeRingColor={p.surface}
                />
                <View style={chrome.itemTextWrap}>
                  <ThemedText style={[chrome.itemTitle, { color: p.title }]} lightColor={p.title} darkColor={p.title}>
                    {t('settings.announcementsTitle', locale)}
                  </ThemedText>
                  <ThemedText style={[chrome.itemDesc, { color: p.desc }]} lightColor={p.desc} darkColor={p.desc}>
                    {t('settings.announcementsDesc', locale)}
                  </ThemedText>
                </View>
              </View>
              <IconSymbol name="chevron.right" size={14} color={p.chevron} />
            </Pressable>
          </SettingsSection>

          {SHOW_POKIT_PRO_SETTINGS ? (
            <SettingsSection border={p.border} surface={p.surface} isDark={isDark}>
              <Pressable
                style={[chrome.item, { borderTopColor: p.border }, isSubscriptionBusy && styles.disabledItem]}
                onPress={tap(() => {
                  void runPresentPaywall();
                })}
                disabled={isSubscriptionBusy}
                accessibilityRole="button"
                accessibilityLabel={
                  isPro ? t('settings.a11y.pro.manage', locale) : t('settings.a11y.pro.subscribe', locale)
                }>
                <View style={chrome.itemLeft}>
                  <SettingsRowIcon
                    name="pro.crown"
                    color={p.icon}
                    roundBackgroundColor={isPro ? p.proCrownBg : undefined}
                    boxBg={p.iconBoxBg}
                    border={p.iconBorder}
                    shadow={p.shadow}
                  />
                  <View style={chrome.itemTextWrap}>
                    <ThemedText style={[chrome.itemTitle, { color: p.title }]} lightColor={p.title} darkColor={p.title}>
                      {isPro ? t('settings.pro.active', locale) : t('settings.pro.start', locale)}
                    </ThemedText>
                    <ThemedText style={[chrome.itemDesc, { color: p.desc }]} lightColor={p.desc} darkColor={p.desc}>
                      {POKIT_PRO_PREVIEW
                        ? t('settings.pro.previewDesc', locale)
                        : !subscriptionConfigured
                        ? t('settings.pro.moduleMissing', locale)
                        : isPro
                          ? t('settings.pro.manageDesc', locale)
                          : t('proPreview.open', locale)}
                    </ThemedText>
                  </View>
                </View>
                <IconSymbol name="chevron.right" size={14} color={p.chevron} />
              </Pressable>
              <Pressable
                style={[chrome.item, { borderTopColor: p.border }, isSubscriptionBusy && styles.disabledItem]}
                onPress={tap(() => {
                  void runRestorePurchases();
                })}
                disabled={isSubscriptionBusy}
                accessibilityRole="button"
                accessibilityLabel={t('settings.a11y.restore', locale)}>
                <View style={chrome.itemLeft}>
                  <SettingsRowIcon name="arrow.clockwise" color={p.icon} boxBg={p.iconBoxBg} border={p.iconBorder} shadow={p.shadow} />
                  <View style={chrome.itemTextWrap}>
                    <ThemedText style={[chrome.itemTitle, { color: p.title }]} lightColor={p.title} darkColor={p.title}>
                      {t('settings.restore.title', locale)}
                    </ThemedText>
                    <ThemedText style={[chrome.itemDesc, { color: p.desc }]} lightColor={p.desc} darkColor={p.desc}>
                      {t('settings.restore.desc', locale)}
                    </ThemedText>
                  </View>
                </View>
                <IconSymbol name="chevron.right" size={14} color={p.chevron} />
              </Pressable>
            </SettingsSection>
          ) : null}


          {process.env.EXPO_PUBLIC_DOWNLOAD_ENVIRONMENT === 'Sandbox' ? (
            <Pressable onPress={() => router.push('./purchase-sandbox')} accessibilityRole="button" accessibilityLabel="Sandbox 구매 검증">
              <ThemedText style={{ padding: 20 }}>Sandbox 구매 검증</ThemedText>
            </Pressable>
          ) : null}
          {Platform.OS !== 'web' && <AssistantReminderSection isDark={isDark} />}
          {openCalendarSettings ? <View onLayout={scrollToCalendar}>
            <CalendarConnectionsSection isDark={isDark} initialOpen />
          </View> : <CalendarConnectionsSection isDark={isDark} />}
          {FEATURE_FLAGS.driveBackupSettings ? <DriveBackupSection isDark={isDark} /> : null}

          {Platform.OS !== 'web' && <SettingsSection surface={p.surface} isDark={isDark}>
            <Pressable style={chrome.item} accessibilityRole="button" accessibilityLabel={t('settings.storage.title', locale)}
              onPress={tap(() => router.push('/storage-settings'))}>
              <View style={chrome.itemLeft}>
                <SettingsRowIcon name="rectangle.stack" color={p.icon} boxBg={p.iconBoxBg} border={p.iconBorder} shadow={p.shadow} />
                <View style={chrome.itemTextWrap}>
                  <ThemedText style={[chrome.itemTitle, { color: p.title }]}>{t('settings.storage.title', locale)}</ThemedText>
                  <ThemedText style={[chrome.itemDesc, { color: p.desc }]}>{t('settings.storage.description', locale)}</ThemedText>
                </View>
              </View>
              <IconSymbol name="chevron.right" size={14} color={p.chevron} />
            </Pressable>
          </SettingsSection>}

          {FEATURE_FLAGS.dailyRhythmWindow ? (
            <SettingsSection border={p.border} surface={p.surface} isDark={isDark}>
              {FEATURE_FLAGS.dailyRhythmWindow ? (
                <Pressable
                  style={[chrome.item, { borderTopColor: p.border }]}
                  onPress={tap(() => router.push('/daily-mate-settings'))}
                  accessibilityRole="button"
                  accessibilityLabel={t('settings.a11y.dayWindow', locale)}>
                  <View style={chrome.itemLeft}>
                    <SettingsRowIcon name="clock" color={p.icon} boxBg={p.iconBoxBg} border={p.iconBorder} shadow={p.shadow} />
                    <View style={chrome.itemTextWrap}>
                      <ThemedText style={[chrome.itemTitle, { color: p.title }]} lightColor={p.title} darkColor={p.title}>
                        {t('settings.dayPlanWindow', locale)}
                      </ThemedText>
                      <ThemedText style={[chrome.itemDesc, { color: p.desc }]} lightColor={p.desc} darkColor={p.desc}>
                        {formatHhmmClockKo(priorityStart)} – {formatHhmmClockKo(priorityEnd)}
                      </ThemedText>
                    </View>
                  </View>
                  <IconSymbol name="chevron.right" size={14} color={p.chevron} />
                </Pressable>
              ) : null}

            </SettingsSection>
          ) : null}

          {SHOW_APPEARANCE_SETTINGS ? (
            <SettingsSection border={p.border} surface={p.surface} isDark={isDark}>
              <Pressable
                style={[chrome.item, { borderTopColor: p.border }]}
                onPress={tap(() => router.push('/appearance-settings'))}
                accessibilityRole="button"
                accessibilityLabel={t('settings.a11y.appearance', locale)}>
                <View style={chrome.itemLeft}>
                  <SettingsRowIcon name="paintbrush.fill" color={p.icon} boxBg={p.iconBoxBg} border={p.iconBorder} shadow={p.shadow} />
                  <View style={chrome.itemTextWrap}>
                    <ThemedText style={[chrome.itemTitle, { color: p.title }]} lightColor={p.title} darkColor={p.title}>
                      {t('settings.appearanceTitle', locale)}
                    </ThemedText>
                    <ThemedText style={[chrome.itemDesc, { color: p.desc }]} lightColor={p.desc} darkColor={p.desc}>
                      {appearanceLabel}
                    </ThemedText>
                  </View>
                </View>
                <IconSymbol name="chevron.right" size={14} color={p.chevron} />
              </Pressable>
            </SettingsSection>
          ) : null}



          <SettingsSection border={p.border} surface={p.surface} isDark={isDark}>
            <Pressable style={[chrome.item, { borderTopColor: p.border }]} onPress={tap(() => router.push('/layout-settings'))} accessibilityRole="button" accessibilityLabel={translateUiText("레이아웃 설정")}>
              <View style={chrome.itemLeft}>
                <SettingsRowIcon name="square.grid.2x2" color={p.icon} boxBg={p.iconBoxBg} border={p.iconBorder} shadow={p.shadow} />
                <View style={chrome.itemTextWrap}>
                  <ThemedText style={[chrome.itemTitle, { color: p.title }]}>{translateUiText("레이아웃 설정")}</ThemedText>
                  <ThemedText style={[chrome.itemDesc, { color: p.desc }]}>{translateUiText("메인 달력의 사진 표시를 설정해요.")}</ThemedText>
                </View>
              </View>
              <IconSymbol name="chevron.right" size={14} color={p.chevron} />
            </Pressable>
          </SettingsSection>

          <SettingsSection border={p.border} surface={p.surface} isDark={isDark}>
            <Pressable
              style={[chrome.item, { borderTopColor: p.border }]}
              onPress={tap(() => router.push('/font-settings'))}
              accessibilityRole="button"
              accessibilityLabel={t('settings.a11y.font', locale)}>
              <View style={chrome.itemLeft}>
                <SettingsRowIcon name="textformat" color={p.icon} boxBg={p.iconBoxBg} border={p.iconBorder} shadow={p.shadow} />
                <View style={chrome.itemTextWrap}>
                  <ThemedText style={[chrome.itemTitle, { color: p.title }]} lightColor={p.title} darkColor={p.title}>
                    {t('settings.fontTitle', locale)}
                  </ThemedText>
                  <ThemedText style={[chrome.itemDesc, { color: p.desc }]} lightColor={p.desc} darkColor={p.desc}>
                    {fontLabel}
                  </ThemedText>
                </View>
              </View>
              <IconSymbol name="chevron.right" size={14} color={p.chevron} />
            </Pressable>
          </SettingsSection>



          <SettingsSection border={p.border} surface={p.surface} isDark={isDark}>
            <Pressable
              style={[chrome.item, { borderTopColor: p.border }]}
              onPress={tap(() => {
                void openAppStoreWriteReview();
              })}
              accessibilityRole="button"
              accessibilityLabel={t('settings.a11y.praiseApp', locale)}>
              <View style={chrome.itemLeft}>
                <SettingsRowIcon name="star.fill" color={p.icon} boxBg={p.iconBoxBg} border={p.iconBorder} shadow={p.shadow} />
                <View style={chrome.itemTextWrap}>
                  <ThemedText style={[chrome.itemTitle, { color: p.title }]} lightColor={p.title} darkColor={p.title}>
                    {t('settings.praiseApp', locale)}
                  </ThemedText>
                  <ThemedText style={[chrome.itemDesc, { color: p.desc }]} lightColor={p.desc} darkColor={p.desc}>
                    {t('settings.praiseApp.desc', locale)}
                  </ThemedText>
                </View>
              </View>
              <IconSymbol name="chevron.right" size={14} color={p.chevron} />
            </Pressable>
            <Pressable
              style={[chrome.item, { borderTopColor: p.border }]}
              onPress={tap(() => {
                void shareAppWithFriends();
              })}
              accessibilityRole="button"
              accessibilityLabel={t('settings.a11y.shareApp', locale)}>
              <View style={chrome.itemLeft}>
                <SettingsRowIcon name="square.and.arrow.up" color={p.icon} boxBg={p.iconBoxBg} border={p.iconBorder} shadow={p.shadow} />
                <View style={chrome.itemTextWrap}>
                  <ThemedText style={[chrome.itemTitle, { color: p.title }]} lightColor={p.title} darkColor={p.title}>
                    {t('settings.shareApp', locale)}
                  </ThemedText>
                  <ThemedText style={[chrome.itemDesc, { color: p.desc }]} lightColor={p.desc} darkColor={p.desc}>
                    {t('settings.shareApp.desc', locale)}
                  </ThemedText>
                </View>
              </View>
              <IconSymbol name="chevron.right" size={14} color={p.chevron} />
            </Pressable>
          </SettingsSection>

          <SettingsSection border={p.border} surface={p.surface} isDark={isDark}>
            <Pressable
              style={[chrome.item, { borderTopColor: p.border }]}
              onPress={tap(() => {
                void openSupportMailComposer();
              })}
              accessibilityRole="button"
              accessibilityLabel={t('settings.a11y.support', locale)}>
              <View style={chrome.itemLeft}>
                <SettingsRowIcon name="envelope.fill" color={p.icon} boxBg={p.iconBoxBg} border={p.iconBorder} shadow={p.shadow} />
                <View style={chrome.itemTextWrap}>
                  <ThemedText style={[chrome.itemTitle, { color: p.title }]} lightColor={p.title} darkColor={p.title}>
                    {t('settings.supportContact', locale)}
                  </ThemedText>
                  <ThemedText style={[chrome.itemDesc, { color: p.desc }]} lightColor={p.desc} darkColor={p.desc}>
                    {SUPPORT_EMAIL}
                  </ThemedText>
                </View>
              </View>
              <IconSymbol name="chevron.right" size={14} color={p.chevron} />
            </Pressable>
            <Pressable
              style={[chrome.item, { borderTopColor: p.border }]}
              onPress={tap(() => {
                void openWebLink(PRIVACY_POLICY_URL).then((opened) => {
                  if (!opened) {
                    Alert.alert(
                      t('settings.privacyPolicy.openFailedTitle', locale),
                      t('settings.privacyPolicy.openFailedBody', locale),
                    );
                  }
                });
              })}
              accessibilityRole="link"
              accessibilityLabel={t('settings.privacyPolicy.title', locale)}>
              <View style={chrome.itemLeft}>
                <SettingsRowIcon name="book.fill" color={p.icon} boxBg={p.iconBoxBg} border={p.iconBorder} shadow={p.shadow} />
                <View style={chrome.itemTextWrap}>
                  <ThemedText style={[chrome.itemTitle, { color: p.title }]} lightColor={p.title} darkColor={p.title}>
                    {t('settings.privacyPolicy.title', locale)}
                  </ThemedText>
                  <ThemedText style={[chrome.itemDesc, { color: p.desc }]} lightColor={p.desc} darkColor={p.desc}>
                    {t('settings.privacyPolicy.desc', locale)}
                  </ThemedText>
                </View>
              </View>
              <IconSymbol name="chevron.right" size={14} color={p.chevron} />
            </Pressable>
            {VILLAGE_ENABLED && <Pressable accessibilityRole="button" disabled={deletingAccount}
              style={[chrome.item, { borderTopColor: p.border }]} onPress={confirmAccountDeletion}>
              <View style={chrome.itemTextWrap}>
                <ThemedText style={[chrome.itemTitle, { color: isDark ? '#ffb7b1' : '#9c3b39' }]}>
                  {deletingAccount ? account.deleting : account.label}
                </ThemedText>
                <ThemedText style={[chrome.itemDesc, { color: p.desc }]}>{account.desc}</ThemedText>
              </View>
            </Pressable>}
            <Pressable
              style={[chrome.item, styles.infoItem, { borderTopColor: p.border }]}
              onPress={tap(() => router.push('/release-notes'))}
              accessibilityRole="button"
              accessibilityLabel={t('settings.a11y.appVersion', locale)}>
              <View style={chrome.itemLeft}>
                <SettingsRowIcon name="info.circle" color={p.icon} boxBg={p.iconBoxBg} border={p.iconBorder} shadow={p.shadow} />
                <View style={chrome.itemTextWrap}>
                  <ThemedText style={[chrome.itemTitle, { color: p.title }]} lightColor={p.title} darkColor={p.title}>
                    {t('settings.appVersion', locale)}
                  </ThemedText>
                  <ThemedText style={[chrome.itemDesc, { color: p.desc }]} lightColor={p.desc} darkColor={p.desc}>
                    {appVersionLabel}
                  </ThemedText>
                </View>
              </View>
              <IconSymbol name="chevron.right" size={14} color={p.chevron} />
            </Pressable>
          </SettingsSection>

          <SettingsSection border={p.border} surface={p.surface} isDark={isDark}>
            {confirmingReset ? (
              <View style={[chrome.item, { borderTopColor: p.border, backgroundColor: p.dangerBg, alignItems: 'stretch' }]}>
                <View style={{ flex: 1, gap: 10 }}>
                  <ThemedText style={[chrome.itemTitle, { color: p.dangerTitle }]} lightColor={p.dangerTitle} darkColor={p.dangerTitle}>{t('settings.confirmReset.title', locale)}</ThemedText>
                  <ThemedText style={[chrome.itemDesc, { color: p.dangerDesc }]} lightColor={p.dangerDesc} darkColor={p.dangerDesc}>{t('settings.confirmReset.message', locale)}</ThemedText>
                  <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 16 }}>
                    <Pressable accessibilityRole="button" hitSlop={8} disabled={isResettingData} onPress={tap(() => setConfirmingReset(false))}><ThemedText style={{ color: p.title }}>{t('common.cancel', locale)}</ThemedText></Pressable>
                    <Pressable accessibilityRole="button" hitSlop={8} disabled={isResettingData} onPress={tap(() => void runResetData())}><ThemedText style={{ color: p.dangerTitle }}>{isResettingData ? t('settings.resetData.loading', locale) : t('common.reset', locale)}</ThemedText></Pressable>
                  </View>
                </View>
              </View>
            ) : (
              <Pressable
                style={[
                  chrome.item,
                  { borderTopColor: p.border, backgroundColor: p.dangerBg },
                  isResettingData && styles.disabledItem,
                ]}
                onPress={tap(confirmResetData)}
                disabled={isResettingData}
                accessibilityRole="button"
                accessibilityLabel={t('settings.a11y.reset', locale)}>
                <View style={chrome.itemLeft}>
                  <SettingsRowIcon
                    name="trash.outline"
                    color={p.dangerIcon}
                    boxBg={p.dangerIconBoxBg}
                    border={p.iconBorder}
                    shadow={p.dangerShadow}
                  />
                  <View style={chrome.itemTextWrap}>
                    <ThemedText
                      style={[chrome.itemTitle, { color: p.dangerTitle }]}
                      lightColor={p.dangerTitle}
                      darkColor={p.dangerTitle}>
                      {isResettingData ? t('settings.resetData.loading', locale) : t('settings.resetData', locale)}
                    </ThemedText>
                    <ThemedText
                      style={[chrome.itemDesc, { color: p.dangerDesc }]}
                      lightColor={p.dangerDesc}
                      darkColor={p.dangerDesc}>
                      {t('settings.resetData.desc', locale)}
                    </ThemedText>
                  </View>
                </View>
                <IconSymbol name="chevron.right" size={14} color={p.dangerChevron} />
              </Pressable>
            )}
          </SettingsSection>
        </ScrollView>
        <Pressable
          testID="settings-chat"
          accessibilityRole="button"
          accessibilityLabel={t('settings.chatTitle', locale)}
          accessibilityHint={t('settings.chatDesc', locale)}
          onPress={tap(() => setChatOpen(true))}
          style={[styles.chatButton, { bottom: insets.bottom + 16, right: (insets.right ?? 0) + 18 }]}>
          <Image source={require('../../../../assets/tutorial-guide/library-book.webp')}
            contentFit="cover" contentPosition="top" style={styles.chatAvatar} />
          <View style={styles.chatBadge}>
            {[0, 1, 2].map(dot => <View key={dot} style={styles.chatDot} />)}
          </View>
        </Pressable>
      </View>
      {chatOpen && <SettingsChatSheet locale={locale} onClose={() => setChatOpen(false)} />}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  chatButton: {
    position: 'absolute', width: 48, height: 48, borderRadius: 24,
    borderWidth: 3, borderColor: '#fff', backgroundColor: '#DCF1E7',
    shadowColor: '#345D50', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.16,
    shadowRadius: 9, elevation: 5,
  },
  chatAvatar: { width: 42, height: 42, borderRadius: 21 },
  chatBadge: {
    position: 'absolute', right: -4, bottom: -2, width: 28, height: 22,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3,
    backgroundColor: '#FFDC83', borderWidth: 2, borderColor: '#fff',
    borderRadius: 11, borderBottomLeftRadius: 4,
  },
  chatDot: { width: 3, height: 3, borderRadius: 1.5, backgroundColor: '#28231D' },
  root: {
    flex: 1,
  },
  foreground: {
    flex: 1,
    minHeight: 0,
    zIndex: 1,
    backgroundColor: 'transparent',
  },
  scroll: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  infoItem: {
    borderBottomWidth: 0,
  },
  disabledItem: {
    opacity: 0.7,
  },
});
