import { DriveStorageMeter } from './DriveStorageMeter';
import { useTranslation } from '@shared/lib/i18n';
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { Pressable, ScrollView, View, StyleSheet } from 'react-native';
import { AppAlert as Alert } from '@shared/lib/app-alert';
import { ThemedText } from '@shared/ui/themed-text';
import { restartAppSession } from '@shared/lib/app-session';
import { openWebLink } from '@shared/lib/url/openWebLink';
import { buildSettingsPalette, SettingsAccordionBody, SettingsRowIcon, SettingsSection, settingsChromeStyles as chrome } from '../../pages/settings/lib/settingsChrome';
import { loadHeroOriginalPhotoLibrary } from '../../pages/day-plan/lib/heroOriginalPhoto';
import { dateOf, localDates } from './dateData';
import { backupDate, connectDrive, disconnectDrive, driveEmail, restoreDriveConnection, listBackups, getDriveStorageQuota, restoreDate, deleteDateBackup, type DriveBackup, type DriveStorageQuota } from './drive';
function BackupButton({ label, onPress, disabled, p }: { label: string; onPress: () => void; disabled: boolean; p: ReturnType<typeof buildSettingsPalette> }) {
  return <Pressable disabled={disabled} accessibilityRole="button" onPress={onPress} style={[styles.button, { borderColor: p.border, opacity: disabled ? 0.5 : 1 }]}><ThemedText style={{ color: p.title }}>{label}</ThemedText></Pressable>;
}
export function DriveBackupSection({ isDark }: { isDark: boolean }) {
  const p = buildSettingsPalette(isDark);
  const { t, locale } = useTranslation();
  const [galleryDates, setGalleryDates] = useState<string[]>([]);
  useEffect(() => { let active = true; void loadHeroOriginalPhotoLibrary().then(images => { if (active) setGalleryDates(images.map(image => dateOf(image.createdAt))); }).catch(() => undefined); return () => { active = false; }; }, []);
  const [email, setEmail] = useState(driveEmail);
  const [storageQuota, setStorageQuota] = useState<DriveStorageQuota | null>(null);
  const [quotaLoading, setQuotaLoading] = useState(!!email);
  const [quotaError, setQuotaError] = useState(false);
  const [open, setOpen] = useState(false);
  const running = useRef(false);
  const [busy, setBusy] = useState(t('drive.backup.checkingConnection'));
  const [listError, setListError] = useState(false);
  const [backups, setBackups] = useState<DriveBackup[]>([]);
  const [loaded, setLoaded] = useState(false);
  const showStatusCheck = useEffectEvent(() => setBusy(t('drive.backup.checkingStatus')));
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const account = await restoreDriveConnection();
        if (!active) return;
        setEmail(account);
        if (account) {
          setQuotaLoading(true);
          showStatusCheck();
          const [rows, quota] = await Promise.allSettled([listBackups(), getDriveStorageQuota()]);
          if (active && rows.status === 'fulfilled') { setBackups(rows.value); setLoaded(true); setListError(false); }
          else if (active) setListError(true);
          if (active && quota.status === 'fulfilled') { setStorageQuota(quota.value); setQuotaError(false); }
          else if (active) setQuotaError(true);
        }
      } catch { if (active) { setLoaded(false); setListError(true); } }
      finally { if (active) { setBusy(''); setQuotaLoading(false); } }
    })();
    return () => { active = false; };
  }, []);
  const [period, setPeriod] = useState('');
  const [expandedDate, setExpandedDate] = useState<string | null>(null);
  const dates = [...new Set([...localDates(), ...galleryDates, ...backups.map(b => b.appProperties.date)])].sort().reverse();
  const periods = [...new Set(dates.map(d => d.slice(0, 7)))];
  const selected = period || periods[0];
  const run = useCallback(async (label: string, task: () => Promise<void>) => {
    if (running.current) return;
    running.current = true;
    setBusy(label);
    try { await task(); } catch (e) { Alert.alert(t('drive.backup.title'), e instanceof Error ? e.message : t('drive.backup.failed')); }
    finally { running.current = false; setBusy(''); }
  }, [t]);
  async function refresh() {
    setLoaded(false);
    setListError(false);
    setQuotaLoading(true);
    setQuotaError(false);
    try {
      const [rows, quota] = await Promise.allSettled([listBackups(), getDriveStorageQuota()]);
      if (rows.status === 'rejected') throw rows.reason;
      setBackups(rows.value);
      setLoaded(true);
      if (quota.status === 'fulfilled') setStorageQuota(quota.value);
      else setQuotaError(true);
    }
    catch (error) { setListError(true); throw error; }
    finally { setQuotaLoading(false); }
  }
  return <SettingsSection border={p.border} surface={p.surface} isDark={isDark}>
    <View>
      <Pressable style={chrome.item} accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(value => !value)}>
        <View style={chrome.itemLeft}>
          <SettingsRowIcon name="cloud.backup" color={p.icon} boxBg={p.iconBoxBg} border={p.iconBorder} shadow={p.shadow} />
          <View style={chrome.itemTextWrap}>
            <ThemedText style={[chrome.itemTitle, { color: p.title }]}>{t('drive.backup.title')}</ThemedText>
            <ThemedText style={[chrome.itemDesc, { color: p.desc }]}>{email ?? t('drive.backup.summary')}</ThemedText>
          </View>
        </View>
        <ThemedText style={{ color: p.desc }}>{open ? '−' : '+'}</ThemedText>
      </Pressable>
      <SettingsAccordionBody open={open}>
        <View style={styles.content}>
          <ThemedText style={[chrome.itemDesc, { color: p.desc }]}>{t('drive.backup.description')}</ThemedText>
          {!email ? <BackupButton label={t('drive.backup.connect')} onPress={() => void run(t('drive.backup.connecting'), async () => { setEmail(await connectDrive()); await refresh(); })} disabled={!!busy} p={p} /> : <>
            <View style={[styles.quota, { borderColor: p.border, backgroundColor: p.surface }]}>
              <ThemedText style={{ color: p.title }}>{t('drive.storage.title')}</ThemedText>
              {storageQuota ? <DriveStorageMeter quota={storageQuota} ink={p.title} muted={p.desc} dark={isDark} /> : <ThemedText style={{ color: p.desc, fontSize: 13 }}>{quotaLoading ? t('drive.backup.checkingSpace') : quotaError ? t('drive.backup.spaceError') : t('drive.backup.noSpaceInfo')}</ThemedText>}
              <ThemedText style={{ color: p.desc, fontSize: 12, lineHeight: 18 }}>{t('drive.storage.description')}</ThemedText>
              <BackupButton label={t('drive.backup.manageSpace')} onPress={() => { void openWebLink('https://one.google.com/about/plans').then(opened => { if (!opened) Alert.alert('Google One', t('drive.backup.openError')); }); }} disabled={!!busy} p={p} />
              <ThemedText style={{ color: p.desc, fontSize: 12, lineHeight: 18 }}>{t('drive.backup.afterChange')}</ThemedText>
            </View>
            {<BackupButton label={t('drive.backup.refresh')} onPress={() => void run(t('drive.backup.loading'), refresh)} disabled={!!busy} p={p} />}
            {<BackupButton label={t('drive.backup.disconnectDrive')} onPress={() => Alert.alert(t('drive.backup.disconnect'), t('drive.backup.disconnectHint'), [{ text: t('common.cancel'), style: 'cancel' }, { text: t('drive.backup.disconnect'), onPress: () => void run(t('drive.backup.disconnecting'), async () => { await disconnectDrive(); setEmail(null); setBackups([]); setLoaded(false); }) }])} disabled={!!busy} p={p} />}
            {!loaded && <ThemedText style={{ color: p.desc }}>{listError ? t('drive.backup.listError') : t('drive.backup.checkingDrive')}</ThemedText>}
            <ScrollView style={styles.periods} contentContainerStyle={styles.periodsContent} nestedScrollEnabled showsVerticalScrollIndicator persistentScrollbar>
              {periods.map(month => <Pressable key={month} disabled={!!busy} accessibilityRole="button" accessibilityState={{ selected: month === selected }} onPress={() => { setPeriod(month); setExpandedDate(null); }} style={[styles.button, { borderColor: p.border, backgroundColor: month === selected ? p.bg : p.surface }]}><ThemedText style={{ color: p.title }}>{new Date(month + '-01T12:00:00').toLocaleDateString(locale, { year: 'numeric', month: 'long' })}</ThemedText></Pressable>)}
            </ScrollView>
            <ThemedText style={{ color: p.desc }}>{t('drive.backup.chooseDate')}</ThemedText>
            <ScrollView style={styles.dateList} nestedScrollEnabled showsVerticalScrollIndicator persistentScrollbar contentContainerStyle={styles.dateListContent}>
            {dates.filter(d => d.startsWith(selected ?? '')).map(date => <View key={date} style={[styles.day, { borderColor: p.border }]}>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: expandedDate === date }} onPress={() => setExpandedDate(expandedDate === date ? null : date)} style={styles.dateHeader}>
                <View style={{ flex: 1, gap: 4 }}>
                  <ThemedText style={[chrome.itemTitle, { color: p.title }]}>{date}</ThemedText>
                  <ThemedText style={{ color: p.desc, fontSize: 13 }}>{!loaded ? (listError ? t('drive.backup.statusUnknown') : t('drive.backup.checkingStatus')) : backups.some(b => b.appProperties.date === date) ? t('drive.backup.backedUp') : t('drive.backup.noBackup')}</ThemedText>
                </View>
                <ThemedText style={{ color: p.desc }}>{expandedDate === date ? '−' : '+'}</ThemedText>
              </Pressable>
              {expandedDate === date && <View style={styles.dateActions}>
              {loaded && !backups.some(b => b.appProperties.date === date) && <ThemedText style={{ color: p.desc, fontSize: 13, lineHeight: 20 }}>{t('drive.backup.localOnly')}</ThemedText>}
              {[...localDates(), ...galleryDates].includes(date) && <BackupButton label={t('drive.backup.backupDay')} onPress={() => void run(t('drive.backup.preparing'), async () => { await backupDate(date, setBusy); await refresh(); Alert.alert(t('drive.backup.backupDone'), t('drive.backup.backupMessage', { date })); })} disabled={!!busy} p={p} />}
              {backups.filter(b => b.appProperties.date === date).map(b => <View key={b.id} style={[styles.backupRow, { borderColor: p.border, backgroundColor: p.surface }]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('drive.backup.restoreLabel', { date, time: new Date(b.createdTime).toLocaleString(locale) })}
                  disabled={!!busy}
                  onPress={() => Alert.alert(t('drive.backup.restoreDate', { date }), t('drive.backup.restoreHint'), [{ text: t('common.cancel'), style: 'cancel' }, { text: t('drive.backup.restore'), style: 'destructive', onPress: () => void run(t('drive.backup.checkingBackup'), async () => { await restoreDate(b, setBusy); Alert.alert(t('drive.backup.restoreDone'), t('drive.backup.restored', { date }), [{ text: t('common.ok'), onPress: restartAppSession }]); }) }])}
                  style={styles.restoreRow}>
                  <ThemedText numberOfLines={1} style={{ color: p.title, flexShrink: 1 }}>{t('drive.backup.restore')} · {new Date(b.createdTime).toLocaleString(locale)}</ThemedText>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('drive.backup.deleteLabel', { date })}
                  disabled={!!busy}
                  onPress={() => Alert.alert(t('drive.backup.deleteTitle'), t('drive.backup.deleteHint', { date }), [{ text: t('common.cancel'), style: 'cancel' }, { text: t('drive.backup.delete'), style: 'destructive', onPress: () => void run(t('drive.backup.deleting'), async () => { await deleteDateBackup(b, setBusy); await refresh(); Alert.alert(t('drive.backup.deleted'), t('drive.backup.deletedDate', { date })); }) }])}
                  style={[styles.deleteRow, { borderColor: p.border, opacity: busy ? 0.5 : 1 }]}>
                  <ThemedText style={{ color: p.desc, fontSize: 14 }}>{t('common.delete')}</ThemedText>
                </Pressable>
              </View>)}
              </View>}
            </View>)}
            </ScrollView>
            {dates.length === 0 && <ThemedText style={{ color: p.desc }}>{t('drive.backup.empty')}</ThemedText>}
          </>}
          {!!busy && <ThemedText accessibilityLiveRegion="polite" style={{ color: p.title }}>{busy}</ThemedText>}
        </View>
      </SettingsAccordionBody>
    </View>
  </SettingsSection>;
}
const styles = StyleSheet.create({ content: { paddingHorizontal: 14, paddingTop: 4, paddingBottom: 16, gap: 12 }, quota: { padding: 12, gap: 6, borderWidth: StyleSheet.hairlineWidth, borderRadius: 12 }, button: { paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderRadius: 12 }, periods: { maxHeight: 168, borderRadius: 12 }, periodsContent: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, dateList: { maxHeight: 320, borderRadius: 12 }, dateListContent: { paddingRight: 10 }, dateHeader: { flexDirection: 'row', alignItems: 'center', minHeight: 64, paddingVertical: 10, gap: 12 }, dateActions: { gap: 8, paddingBottom: 12 }, backupRow: { minHeight: 50, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 12 }, restoreRow: { flex: 1, minWidth: 0, minHeight: 48, justifyContent: 'center', paddingHorizontal: 14 }, deleteRow: { minWidth: 60, paddingHorizontal: 10, height: 48, alignItems: 'center', justifyContent: 'center', borderLeftWidth: StyleSheet.hairlineWidth }, day: { borderTopWidth: StyleSheet.hairlineWidth, gap: 8 } });
