import { WinterCafeLight } from './WinterCafeLight';
import { winterCafeColors } from '../model/winterCafe';
import type { ReactNode } from 'react';
import { router } from 'expo-router';
import { Platform, Pressable, StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useAppleCalendar } from '@features/apple-calendar/appleCalendar';
import { useGoogleCalendar } from '@features/apple-calendar/googleCalendar';
import { contrastingForeground } from '@shared/lib/colorMath';
import { tapHaptic } from '@shared/lib/haptics/tapHaptic';
import { useTranslation } from '@shared/lib/i18n';
import { ThemedText } from '@shared/ui/themed-text';
import { finishCalendarIntroStep } from '@shared/lib/storage/diaryWritingGuideStorage';
import { calendarConnectionHint, DiaryWritingGuide } from './DiaryWritingGuide';
import { CalendarLoadingHint } from './HeroContentSkeleton';
import type { PlannerAgendaEntry, PlannerCalendarTab } from '../model/linkedEventStars';

const logos = {
  gmail: 'M12.48 10.92v3.28h7.84c-.24 1.84-.85 3.18-1.78 4.12-1.13 1.13-2.89 2.36-6.06 2.36-4.86 0-8.67-3.92-8.67-8.78s3.81-8.78 8.67-8.78c2.62 0 4.54 1.03 5.95 2.36l2.31-2.31C18.79 1.29 16.17 0 12.48 0 5.8 0 .18 5.44 .18 12s5.62 12 12.3 12c3.6 0 6.31-1.18 8.43-3.39 2.18-2.18 2.86-5.24 2.86-7.71 0-.76-.06-1.47-.18-1.98z',
  ios: 'M17.1 12.6c0-2 1-3.5 2.8-4.6-1-1.5-2.3-2.2-4.1-2.3-1.7-.1-2.8.9-3.8.9s-2.1-.9-3.5-.9C5.6 5.7 3.6 8 3.6 11.7c0 3.4 2.8 9.3 5.4 9.3 1.1 0 1.9-.7 3.3-.7 1.5 0 2.1.7 3.3.7 2.1 0 4.2-3.8 4.8-5.1-2-.8-3.3-2.5-3.3-3.3zM15.5 4.3c.8-.9 1.2-2 1.1-3.2-1.1.1-2.5.7-3.4 1.6-.8.9-1.3 2-1.2 3.1 1.3.1 2.6-.6 3.5-1.5z',
};

const sources = ['main', 'gmail', 'ios'] as const;

function weeklyAgendaLabels(main: string) {
  return { main, gmail: 'Gmail', ios: 'iOS' };
}

export function weeklyAgendaCounts(entries: PlannerAgendaEntry[], t: ReturnType<typeof useTranslation>['t']) {
  const counts: Record<PlannerCalendarTab, number> = { main: 0, gmail: 0, ios: 0 };
  for (const entry of entries) counts[entry.calendarTab ?? 'main']++;
  const labels = weeklyAgendaLabels(t('calendar.range.mainEvents'));
  return sources.filter(source => counts[source] > 0).map(source => {
    const countLabel = t('calendar.range.compactCount', { count: counts[source] });
    return { source, countLabel, label: labels[source] + ' ' + countLabel };
  });
}

function AgendaSourceIcon({ source, ink }: { source: Exclude<PlannerCalendarTab, 'main'>; ink: string }) {
  const size = source === 'gmail' ? 12 : 15;
  // Light calendar ink indicates a dark paper theme.
  const color = contrastingForeground(ink, '#181714', ink);
  return <Svg accessible={false} width={size} height={size} viewBox="0 0 24 24">
    <Path d={logos[source]} fill={color} />
  </Svg>;
}

export function WeeklyAgendaCount({ item, ink, textStyle, textTestID }: {
  item: ReturnType<typeof weeklyAgendaCounts>[number];
  ink: string;
  textStyle: StyleProp<TextStyle>;
  textTestID?: string;
}) {
  const { source, countLabel, label } = item;
  return <View style={styles.sourceCount}>
    {source !== 'main' && <AgendaSourceIcon source={source} ink={ink} />}
    <ThemedText testID={textTestID} style={textStyle}>{source === 'main' ? label : countLabel}</ThemedText>
  </View>;
}

type Props = {
  linkedLoading?: boolean;
  guideConnections?: boolean;
  entries: PlannerAgendaEntry[];
  village?: boolean;
  winterCafe?: boolean;
  tab?: PlannerCalendarTab;
  onTabChange: (tab: PlannerCalendarTab) => void;
  beforeOpenSettings?: () => void;
  ink: string;
  rule: string;
  renderEntry: (entry: PlannerAgendaEntry) => ReactNode;
};

export function WeeklyAgendaTabs({ winterCafe, village, entries, tab = 'main', onTabChange, beforeOpenSettings, ink, rule, renderEntry, guideConnections, linkedLoading }: Props) {
  const { t } = useTranslation();
  const appleConnected = useAppleCalendar(state => !state.disconnected && state.ids.length > 0);
  const googleConnected = useGoogleCalendar(state => !!state.email);
  const needsConnection = tab === 'ios' ? Platform.OS === 'ios' && !appleConnected
    : tab === 'gmail' && (Platform.OS === 'ios' || Platform.OS === 'android') && !googleConnected;
  const visibleEntries = entries.filter(entry => (entry.calendarTab ?? 'main') === tab);
  const labels = weeklyAgendaLabels(t('calendar.range.mainEvents'));

  return <View>
    <View accessibilityRole="tablist" style={[styles.tabs, { borderColor: rule }, winterCafe && { borderBottomWidth: 0 }]}>
      {sources.map(option => {
        const active = option === tab;
        const labelInk = winterCafe && active ? winterCafeColors.lit : ink;
        const label = labels[option];
        const highlight = guideConnections && (option === 'gmail' || (option === 'ios' && Platform.OS === 'ios'));
        return <Pressable key={option} testID={`weekly-agenda-tab-${option}`} accessibilityRole="tab"
          accessibilityLabel={label} accessibilityState={{ selected: active }}
          accessibilityHint={highlight ? t(calendarConnectionHint) : undefined}
          onPress={() => {
            if (highlight) finishCalendarIntroStep('connect');
            tapHaptic('select');
            onTabChange(option);
          }}
          style={styles.tab}>
          <View style={styles.tabFace}>
            {active && winterCafe && <WinterCafeLight kind={option === 'main' ? 'agenda' : 'icon'} />}
            {active && !winterCafe && <Svg accessible={false} pointerEvents="none" width="100%" height="100%"
              viewBox="0 0 108 34" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
              <Path d="M12 2.8C32 1.3 72 2.4 95 2C103 1.8 106 6 105.9 12.6L106 23.5C106.2 29 103 32 96 32C74 31.8 35 33.1 12 31.9C5.9 31.7 2.2 29 2.2 23.4L2.5 12C2.3 6.3 5.8 3.2 12 2.8Z"
                fill="none" stroke={ink} strokeWidth={1.1} strokeLinecap="round" strokeLinejoin="round" />
            </Svg>}
            {village && active && <Svg accessible={false} pointerEvents="none" width="100%" height={10} viewBox="0 0 108 10" preserveAspectRatio="none" style={{ position: 'absolute', bottom: -2 }}>
              <Path d="M95 7l2-6 3 1-2 5z" fill="#DA89A9" stroke={ink} /><Path d="M100 7l1-5 3 1-1 4z" fill="#80D4C9" stroke={ink} />
              <Path d="M2 7h104v2H2z" fill="#DAAD73" stroke={ink} />
            </Svg>}
            {option === 'main'
              ? <ThemedText numberOfLines={1} style={[styles.tabLabel, { color: labelInk }]}>{label}</ThemedText>
              : <AgendaSourceIcon source={option} ink={labelInk} />}
          </View>
          {highlight && <DiaryWritingGuide step="ring" />}
        </Pressable>;
      })}
    </View>
    {visibleEntries.length ? visibleEntries.map(renderEntry) : needsConnection
      ? <Pressable testID="weekly-agenda-open-settings" accessibilityRole="button"
        accessibilityLabel={t('calendar.range.openConnectionSettings')}
        style={({ pressed }) => [styles.settings, { borderColor: ink, opacity: pressed ? 0.65 : 1 }]}
        onPress={() => {
          tapHaptic('select');
          beforeOpenSettings?.();
          router.push({ pathname: '/settings', params: { section: 'calendar' } });
        }}>
        <ThemedText style={[styles.settingsLabel, { color: ink }]}>{t('calendar.range.openConnectionSettings')}</ThemedText>
        <ThemedText accessible={false} style={[styles.settingsArrow, { color: ink }]}>›</ThemedText>
      </Pressable>
      : tab !== 'main' && linkedLoading
        ? <CalendarLoadingHint ink={ink} testID="linked-agenda-loading" />
        : <ThemedText style={[styles.empty, { color: ink }]}>{t('calendar.range.noEvents')}</ThemedText>}
  </View>;
}

const styles = StyleSheet.create({
  sourceCount: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  tabs: { flexDirection: 'row', alignItems: 'stretch', gap: 4, paddingBottom: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  tab: { flex: 1, minWidth: 0, minHeight: 44, justifyContent: 'center' },
  tabFace: { minHeight: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 4, paddingHorizontal: 4 },
  tabLabel: { flexShrink: 1, fontSize: 13 },
  settings: { alignSelf: 'flex-start', maxWidth: '100%', minHeight: 44, marginTop: 8, paddingHorizontal: 12,
    paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 9, borderWidth: 1 },
  settingsLabel: { flexShrink: 1, fontSize: 14 },
  settingsArrow: { fontSize: 18 },
  empty: { fontSize: 13, opacity: 0.75, paddingVertical: 8 },
});
