import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { AppState, Linking, Pressable, View } from 'react-native';
import { SettingsPenIcon } from '../lib/settingsPen';
import { cancelReminder, defaultReminderTime, ensureDefaultReminder, readReminder, scheduleReminder } from '@features/daily-recommendation/reminder';
// import { prefetchDailyRecommendation } from '@features/daily-recommendation/prefetch';
import { AppAlert } from '@shared/lib/app-alert';
import { useTranslation } from '@shared/lib/i18n';
import { ThemedText } from '@shared/ui/themed-text';
import { SnappedTimePickerField } from '@widgets/daily-mate-time-field';
import { HanddrawnToggle } from '@shared/ui/handdrawn-toggle';
import { buildSettingsPalette, SettingsSection, settingsChromeStyles as chrome } from '../lib/settingsChrome';

export function AssistantReminderSection({ isDark }: { isDark: boolean }) {
  const { t } = useTranslation();
  const p = buildSettingsPalette(isDark);
  const [setting, setSetting] = useState({ enabled: false, blocked: false, time: defaultReminderTime });
  const [draft, setDraft] = useState(defaultReminderTime);
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const revision = useRef(0);
  const saving = useRef(false);

  const refresh = useCallback(async () => {
    if (saving.current) return;
    const version = ++revision.current;
    try {
      await ensureDefaultReminder();
      const current = await readReminder();
      if (version !== revision.current) return;
      setSetting(current);
      setFailed(false);
      setReady(true);
    } catch {
      if (version === revision.current) { setFailed(true); setReady(false); }
    }
  }, []);
  useFocusEffect(useCallback(() => {
    void refresh();
    const sub = AppState.addEventListener('change', state => { if (state === 'active') void refresh(); });
    return () => { revision.current++; sub.remove(); };
  }, [refresh]));

  async function save(enabled: boolean, time: string) {
    if (saving.current) return;
    saving.current = true;
    revision.current++;
    setBusy(true);
    try {
      if (enabled) {
        if (!await scheduleReminder(time)) {
          AppAlert.alert(t('assistant.notifications'), t('alert.permission.message'), [
            { text: t('common.cancel'), style: 'cancel' },
            { text: t('assistant.systemSettings'), onPress: () => { void Linking.openSettings(); } },
          ]);
          return;
        }
        // AI 추천 일시 중지. 알림을 켜거나 시간을 바꿔도 추천을 요청하지 않는다.
        // void prefetchDailyRecommendation();
      } else await cancelReminder();
      setSetting({ enabled, time, blocked: false });
      setExpanded(false);
    } catch {
      AppAlert.alert(t('assistant.notifications'), t('assistant.scheduleError'));
    } finally {
      saving.current = false;
      setBusy(false);
      void refresh();
    }
  }
  const reminderToggle = <HanddrawnToggle label={t('assistant.notifications')} checked={setting.enabled} isDark={isDark} animated={ready}
    disabled={!ready || busy} onChange={enabled => { void save(enabled, setting.time); }} />;

  return <SettingsSection border={p.border} surface={p.surface} isDark={isDark}>
    <View>
      <View style={[chrome.item, { flexDirection: 'column', alignItems: 'stretch', gap: 2 }]}>
        <View style={[chrome.itemLeft, { flex: 0, alignItems: 'flex-start' }]}>
          <View style={{ height: 36, alignItems: 'center', justifyContent: 'center' }}>
            <SettingsPenIcon name="bell.fill" size={26} color={p.icon} />
          </View>
          <View style={chrome.itemTextWrap}>
            <ThemedText style={[chrome.itemTitle, { color: p.title }]}>{t('assistant.notifications')}</ThemedText>
            <ThemedText style={[chrome.itemDesc, { color: p.desc }]}>{t('assistant.notificationHint')}</ThemedText>
          </View>
        </View>
        <SnappedTimePickerField
          label={t('assistant.time')}
          valueHhmm={expanded ? draft : setting.time}
          onChangeHhmm={setDraft}
          expanded={expanded}
          disabled={busy}
          isDark={isDark}
          compact
          labelBesideTime
          handdrawnFrame
          quickOpen
          snapStepMinutes={1}
          leadingControl={reminderToggle}
          showTime={setting.enabled}
          onToggleExpand={() => { setDraft(setting.time); setExpanded(value => !value); }}
          onBeforeConfirm={time => { void save(true, time); return false; }}
          palette={{ onSurface: p.title, onVariant: p.desc, border: p.border, containerLowest: p.bg }}
        />
      </View>
      {failed && <Pressable accessibilityRole="button" style={chrome.item} onPress={() => void refresh()}>
        <ThemedText>{t('assistant.scheduleError')} · {t('common.retry')}</ThemedText>
      </Pressable>}
      {setting.blocked && <Pressable accessibilityRole="button" style={chrome.item} onPress={() => void save(true, setting.time)} disabled={busy}>
        <ThemedText>{t('alert.permission.message')} ›</ThemedText>
      </Pressable>}
    </View>
  </SettingsSection>;
}
