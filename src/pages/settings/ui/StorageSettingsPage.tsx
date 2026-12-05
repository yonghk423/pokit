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
import { clearStorageImageCache, formatStorageBytes, measureStorageUsage, type StorageUsage } from '../lib/storageUsage';

type ClearMessage = 'cleared' | 'clearFailed';

export function StorageSettingsPage() {
  const { t, locale } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const p = buildSettingsPalette(useColorScheme() === 'dark');
  const [usage, setUsage] = useState<StorageUsage | null>(null);
  const [clearing, setClearing] = useState(false);
  const [message, setMessage] = useState<ClearMessage | null>(null);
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

  async function clearImageCache() {
    if (activeClear.current) return;
    activeClear.current = true;
    setClearing(true);
    setMessage(null);
    let result: ClearMessage = 'cleared';
    try {
      await clearStorageImageCache();
    } catch {
      result = 'clearFailed';
    } finally {
      await refresh();
      setMessage(result);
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
              onPress={() => { void clearImageCache(); }}
              style={[styles.clearButton, { opacity: clearDisabled ? 0.5 : 1 }]}>
              {clearing ? <ActivityIndicator color={p.icon} size="small" /> :
                <ThemedText style={[chrome.itemTitle, styles.clearText, { color: p.title }]}>{t('settings.storage.clear')}</ThemedText>}
            </Pressable>
          </View>
          <View style={styles.cacheInfo}>
            <ThemedText style={[chrome.itemDesc, { color: p.desc }]}>{t('settings.storage.cacheDescription')}</ThemedText>
            <ThemedText style={[chrome.itemDesc, { color: p.desc }]}>{t('settings.storage.cacheHint')}</ThemedText>
          </View>
          {message && <ThemedText accessibilityRole="alert" accessibilityLiveRegion="polite"
            style={[chrome.itemDesc, styles.cacheFeedback, { color: message === 'clearFailed' ? p.dangerTitle : p.title }]}>{t(`settings.storage.${message}`)}</ThemedText>}
        </View>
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
