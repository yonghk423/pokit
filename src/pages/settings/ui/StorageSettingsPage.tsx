import { assetCleanupPending, scheduleAssetCleanup } from '../lib/assetCacheCleanup';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColorScheme } from '@shared/lib/hooks/use-color-scheme';
import { useTranslation } from '@shared/lib/i18n';
import { ThemedText } from '@shared/ui/themed-text';
import { ThemedView } from '@shared/ui/themed-view';
import { buildSettingsPalette, settingsChromeStyles as chrome } from '../lib/settingsChrome';
import { SettingsPenIcon } from '../lib/settingsPen';
import type { StorageCategory } from '../lib/storageItems';
import { clearTemporaryCache, clearStorageImageCache, formatStorageBytes, measureStorageUsage, type StorageUsage } from '../lib/storageUsage';

type ClearMessage = 'cleared' | 'clearFailed';

export function StorageSettingsPage() {
  const { t, locale } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const p = buildSettingsPalette(useColorScheme() === 'dark');
  const [usage, setUsage] = useState<StorageUsage | null>(null);
  const [clearing, setClearing] = useState(false);
  const [message, setMessage] = useState<{ temporary: boolean; result: ClearMessage } | null>(null);
  const [assetPending, setAssetPending] = useState(assetCleanupPending);
  const [assetFailed, setAssetFailed] = useState(false);
  const request = useRef(0);
  const activeClear = useRef(false);

  const refresh = useCallback(async () => {
    const id = ++request.current;
    const result = await measureStorageUsage();
    if (id === request.current) setUsage(result);
  }, []);

  useFocusEffect(useCallback(() => {
    void refresh();
    return () => { request.current++; };
  }, [refresh]));

  async function clearCache(temporary = false) {
    if (activeClear.current) return;
    activeClear.current = true;
    setClearing(true);
    setMessage(null);
    let result: ClearMessage = 'cleared';
    try {
      await (temporary ? clearTemporaryCache() : clearStorageImageCache());
    } catch {
      result = 'clearFailed';
    } finally {
      await refresh();
      setMessage({ temporary, result });
      activeClear.current = false;
      setClearing(false);
    }
  }

  const sizeLabel = (bytes: number | null | undefined) => {
    if (bytes === undefined) return '…';
    return bytes === null ? t('settings.storage.unavailable') : formatStorageBytes(bytes, locale);
  };

  const cacheLabel = t('settings.storage.imageCache');
  const cacheSize = usage?.imageCache;
  const clearDisabled = clearing || cacheSize == null || cacheSize === 0;

  function feedback(temporary: boolean) {
    if (!message || message.temporary !== temporary) return null;
    return <ThemedText accessibilityRole="alert" accessibilityLiveRegion="polite"
      style={[chrome.itemDesc, styles.cacheFeedback, { color: message.result === 'clearFailed' ? p.dangerTitle : p.title }]}>
      {t(`settings.storage.${message.result}`)}
    </ThemedText>;
  }

  function row(key: StorageCategory) {
    const label = t(`settings.storage.${key}`);
    return <Pressable accessibilityRole="button" accessibilityLabel={label}
      accessibilityValue={{ text: sizeLabel(usage?.[key]) }} testID={`storage-category-${key}`} disabled={clearing}
      onPress={() => router.push({ pathname: '/storage-items', params: { category: key } })}
      style={[styles.row, styles.listItem, { borderBottomColor: p.border }]}>
      <ThemedText style={[chrome.itemTitle, styles.label, { color: p.title }]}>{label}</ThemedText>
      <ThemedText testID={`storage-size-${key}`} style={[chrome.itemTitle, { color: p.title }]}>{sizeLabel(usage?.[key])}</ThemedText>
      <SettingsPenIcon name="chevron.right" size={16} color={p.chevron} />
    </Pressable>;
  }

  return <ThemedView style={[styles.screen, { backgroundColor: p.bg, paddingTop: insets.top }]}>
    <View style={chrome.header}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} style={chrome.headerBtn}
        onPress={() => router.canGoBack() ? router.back() : router.replace('/settings')}>
        <SettingsPenIcon name="chevron.left" size={20} color={p.icon} />
      </Pressable>
      <ThemedText style={[chrome.headerTitle, { color: p.title }]}>{t('settings.storage.title')}</ThemedText>
      <View style={chrome.headerBtn} />
    </View>
    <ScrollView contentContainerStyle={[chrome.container, { paddingBottom: insets.bottom + 20 }]}>
      <View>
        {row('photos')}
        {row('calendars')}
        {row('illustrationCalendars')}
        {row('diary')}
        <View style={[styles.listItem, styles.cacheItem, { borderBottomColor: p.border }]}>
          <View style={styles.row}>
            <ThemedText style={[chrome.itemTitle, styles.label, { color: p.title }]}>{cacheLabel}</ThemedText>
            <ThemedText testID="storage-size-imageCache" style={[chrome.itemTitle, { color: p.title }]}>{sizeLabel(cacheSize)}</ThemedText>
            <Pressable accessibilityRole="button" accessibilityState={{ disabled: clearDisabled, busy: clearing }}
              accessibilityLabel={t('settings.storage.clearNamed', { name: cacheLabel })} disabled={clearDisabled}
              onPress={() => { void clearCache(); }}
              style={[styles.clearButton, { opacity: clearDisabled ? 0.5 : 1 }]}>
              {clearing ? <ActivityIndicator color={p.icon} size="small" /> :
                <ThemedText style={[chrome.itemTitle, styles.clearText, { color: p.title }]}>{t('settings.storage.clear')}</ThemedText>}
            </Pressable>
          </View>
          <View style={styles.cacheInfo}>
            <ThemedText style={[chrome.itemDesc, { color: p.desc }]}>{t('settings.storage.cacheDescription')}</ThemedText>
            <ThemedText style={[chrome.itemDesc, { color: p.desc }]}>{t('settings.storage.cacheHint')}</ThemedText>
          </View>
          {feedback(false)}
        </View>
        {(['temporaryCache', 'assetCache'] as const).map(key => {
          const disabled = clearing || !usage?.[key];
          const label = t(`settings.storage.${key}`);
          return <View key={key} style={[styles.listItem, styles.cacheItem, { borderBottomColor: p.border }]}>
            <View style={styles.row}>
              <ThemedText style={[chrome.itemTitle, styles.label, { color: p.title }]}>{label}</ThemedText>
              <ThemedText style={[chrome.itemTitle, { color: p.title }]}>{sizeLabel(usage?.[key])}</ThemedText>
              {key === 'assetCache' && <Pressable accessibilityRole="button"
                accessibilityLabel={t('settings.storage.scheduleAssetClear')} disabled={disabled || assetPending}
                style={[styles.clearButton, { opacity: disabled || assetPending ? 0.5 : 1 }]}
                onPress={() => {
                  try {
                    scheduleAssetCleanup();
                    setAssetPending(true);
                    setAssetFailed(false);
                  } catch { setAssetFailed(true); }
                }}>
                <ThemedText style={[chrome.itemTitle, styles.clearText, { color: p.title }]}>{t('settings.storage.clear')}</ThemedText>
              </Pressable>}
              {key === 'temporaryCache' && <Pressable accessibilityRole="button" accessibilityLabel={t('settings.storage.clearNamed', { name: label })}
                disabled={disabled} onPress={() => void clearCache(true)} style={[styles.clearButton, { opacity: disabled ? 0.5 : 1 }]}>
                <ThemedText style={[chrome.itemTitle, styles.clearText, { color: p.title }]}>{t('settings.storage.clear')}</ThemedText>
              </Pressable>}
            </View>
            <ThemedText style={[chrome.itemDesc, { color: p.desc }]}>{t(`settings.storage.${key}Hint`)}</ThemedText>
            {key === 'assetCache' && (assetPending || assetFailed) && <ThemedText accessibilityRole="alert"
              style={[chrome.itemDesc, styles.cacheFeedback, { color: assetFailed ? p.dangerTitle : p.title }]}>
              {t(assetFailed ? 'settings.storage.clearFailed' : 'settings.storage.assetClearPending')}
            </ThemedText>}
            {key === 'temporaryCache' && feedback(true)}
          </View>;
        })}

      </View>
    </ScrollView>
  </ThemedView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  row: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 12 },
  listItem: { paddingHorizontal: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  label: { flex: 1 },
  clearButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  clearText: { textDecorationLine: 'underline' },
  cacheItem: { paddingBottom: 14 },
  cacheInfo: { gap: 6 },
  cacheFeedback: { marginTop: 8 },
});
