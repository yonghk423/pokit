import { CalendarPencilCheckbox } from '@shared/ui/calendar-pencil-checkbox/CalendarPencilCheckbox';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppAlert } from '@shared/lib/app-alert';
import { useColorScheme } from '@shared/lib/hooks/use-color-scheme';
import { useTranslation } from '@shared/lib/i18n';
import { ThemedText } from '@shared/ui/themed-text';
import { ThemedView } from '@shared/ui/themed-view';
import { ILLUSTRATION_CALENDAR_CATEGORIES } from '../../day-plan/model/illustrationCalendarCategories';
import { deleteStorageSelection } from '../lib/removeStorageItems';
import { buildSettingsPalette, settingsChromeStyles as chrome } from '../lib/settingsChrome';
import { SettingsPenIcon } from '../lib/settingsPen';
import { readStorageItems, type StorageCategory, type StorageItem } from '../lib/storageItems';
import { formatStorageBytes } from '../lib/storageUsage';

export function StorageItemsPage({ category }: { category: StorageCategory }) {
  const { t, locale } = useTranslation();
  const p = buildSettingsPalette(useColorScheme() === 'dark');
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<StorageItem[] | null>(null);
  const [selection, setSelection] = useState(new Set<string>());
  const [error, setError] = useState<'loadFailed' | 'deleteFailed' | null>(null);
  const [deleting, setDeleting] = useState(false);
  const busy = useRef(false);
  const request = useRef(0);

  const refresh = useCallback(async () => {
    const ticket = ++request.current;
    try {
      const next = await readStorageItems(category);
      if (ticket !== request.current) return;
      setItems(next);
      setSelection(previous => new Set(next.filter(item => previous.has(item.id)).map(item => item.id)));
    } catch {
      if (ticket === request.current) { setItems(null); setError('loadFailed'); }
    }
  }, [category]);
  useFocusEffect(useCallback(() => {
    setError(null);
    void refresh();
    return () => { request.current++; };
  }, [refresh]));

  function toggle(id: string) {
    if (busy.current) return;
    setSelection(previous => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  async function remove(ids: Set<string>) {
    if (busy.current) return;
    busy.current = true;
    setDeleting(true);
    setError(null);
    try { await deleteStorageSelection(category, ids); }
    catch { setError('deleteFailed'); }
    finally {
      await refresh();
      busy.current = false;
      setDeleting(false);
    }
  }
  function confirm(ids: Set<string>, title: string) {
    if (!ids.size || busy.current) return;
    const warning = {
      photos: 'photoWarning',
      calendars: 'calendarWarning',
      illustrationCalendars: 'illustrationCalendarWarning',
      diary: 'propWarning',
    } as const;
    AppAlert.alert(title, t(`settings.storage.${warning[category]}`), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.delete'), style: 'destructive', onPress: () => { void remove(ids); } },
    ]);
  }
  const all = !!items?.length && selection.size === items.length;
  const bytes = items?.reduce((sum, item) => sum + (selection.has(item.id) ? item.bytes : 0), 0) ?? 0;
  const textStyle = [chrome.itemTitle, { color: p.title }];
  function seriesRow(item: StorageItem) {
    const label = t('settings.storage.deleteSeriesLabel', { title: item.title });
    return <View key={item.id} style={[styles.bundleRow, { borderColor: p.border }]}>
      <View style={styles.flex}>
        <ThemedText style={textStyle}>{item.title}</ThemedText>
        <ThemedText testID={`illustration-size-${item.name}`} style={[chrome.itemDesc, { color: p.desc }]}>{formatStorageBytes(item.bytes, locale)}</ThemedText>
      </View>
      <Pressable testID={`delete-illustration-${item.name}`} accessibilityRole="button" accessibilityLabel={label}
        disabled={deleting} accessibilityState={{ disabled: deleting }} style={styles.button}
        onPress={() => confirm(new Set([item.id]), t('settings.storage.confirmIllustrationSeries', { title: item.title }))}>
        <ThemedText style={[chrome.itemTitle, { color: p.dangerTitle }]}>{t('common.delete')}</ThemedText>
      </Pressable>
    </View>;
  }
  return <ThemedView style={[styles.screen, { backgroundColor: p.bg, paddingTop: insets.top, paddingBottom: insets.bottom }]}>
    <View style={chrome.header}>
      <Pressable testID="storage-back" accessibilityRole="button" accessibilityLabel={t('common.back')} style={chrome.headerBtn}
        onPress={() => router.canGoBack() ? router.back() : router.replace('/storage-settings')}>
        <SettingsPenIcon name="chevron.left" size={20} color={p.icon} />
      </Pressable>
      <ThemedText style={[chrome.headerTitle, { color: p.title }]}>{t(`settings.storage.${category}`)}</ThemedText>
      <View style={chrome.headerBtn} />
    </View>
    {error && <View style={styles.notice}>
      <ThemedText accessibilityRole="alert" style={[chrome.itemTitle, { color: p.dangerTitle }]}>{t(`settings.storage.${error}`)}</ThemedText>
      {error === 'loadFailed' && <Pressable accessibilityRole="button" style={styles.button}
        onPress={() => { setError(null); void refresh(); }}><ThemedText style={textStyle}>{t('common.retry')}</ThemedText></Pressable>}
    </View>}
    {items === null ? !error && <ActivityIndicator style={styles.notice} color={p.icon} /> :
      items.length === 0 ? <ThemedText testID="storage-empty" style={[styles.notice, chrome.itemDesc, { color: p.desc }]}>{t('settings.storage.empty')}</ThemedText> :
      category === 'illustrationCalendars' ?
        <ScrollView contentContainerStyle={styles.list}>
          {ILLUSTRATION_CALENDAR_CATEGORIES.map(group => {
            const downloaded = group.packs.flatMap(pack => items.filter(item => item.pack === pack));
            if (!downloaded.length) return null;
            const label = t(group.labelKey);
            return <View key={group.id}>
              {label !== downloaded[0].title && <ThemedText accessibilityRole="header" style={[styles.groupTitle, chrome.itemDesc, { color: p.desc }]}>{label}</ThemedText>}
              {downloaded.map(seriesRow)}
            </View>;
          })}
          {items.filter(item => !item.pack).map(seriesRow)}
        </ScrollView> :
      <>
        <View style={[styles.toolbar, { borderColor: p.border }]}>
          <ThemedText style={[styles.flex, chrome.itemDesc, { color: p.desc }]}>{t('comicDiary.selectedCount', { count: selection.size })} · {formatStorageBytes(bytes, locale)}</ThemedText>
          <Pressable testID="storage-select-all" accessibilityRole="button" disabled={deleting} style={styles.button}
            onPress={() => setSelection(all ? new Set() : new Set(items.map(item => item.id)))}>
            <ThemedText style={textStyle}>{t(all ? 'comicDay.clearSelection' : 'comicDay.selectAll')}</ThemedText>
          </Pressable>
        </View>
        <FlatList data={items} extraData={selection} keyExtractor={item => item.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => {
            const checked = selection.has(item.id);
            return <Pressable testID={`storage-item-${item.id}`} accessibilityRole="checkbox"
              accessibilityLabel={item.title} accessibilityState={{ checked, disabled: deleting }}
              disabled={deleting} onPress={() => toggle(item.id)} style={[styles.row, { borderColor: p.border }]}>
              <View style={[styles.preview, { borderColor: p.border }]}>
                {item.preview ? <Image source={typeof item.preview === 'number' ? item.preview : { uri: item.preview }}
                  recyclingKey={item.id} cachePolicy="none" contentFit="contain" style={StyleSheet.absoluteFill} /> :
                  <ThemedText style={{ color: p.desc }}>{item.type === 'media' ? item.name.split('.').pop()?.slice(0, 4).toUpperCase() : item.title.slice(0, 2)}</ThemedText>}
              </View>
              <View style={styles.flex}>
                <ThemedText numberOfLines={2} style={textStyle}>{item.title}</ThemedText>
                <ThemedText style={[chrome.itemDesc, { color: p.desc }]}>{formatStorageBytes(item.bytes, locale)}</ThemedText>
              </View>
              <CalendarPencilCheckbox checked={checked} ink={p.icon} size={23} />
            </Pressable>;
          }} />
        <Pressable testID="storage-delete-selection" accessibilityRole="button" disabled={!selection.size || deleting}
          accessibilityState={{ disabled: !selection.size || deleting, busy: deleting }} onPress={() => confirm(selection, t('settings.storage.confirmSelection', { count: selection.size }))}
          style={[styles.delete, { borderColor: p.border, opacity: selection.size ? 1 : 0.45 }]}>
          {deleting ? <ActivityIndicator color={p.dangerTitle} /> :
            <ThemedText style={[chrome.itemTitle, { color: p.dangerTitle }]}>{t('comicDay.deleteSelected', { count: selection.size })}</ThemedText>}
        </Pressable>
      </>}
  </ThemedView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  toolbar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, borderBottomWidth: StyleSheet.hairlineWidth },
  list: { paddingHorizontal: 18 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 75, gap: 14, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  groupTitle: { marginTop: 16 },
  bundleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  preview: { width: 54, height: 56, borderWidth: StyleSheet.hairlineWidth, borderRadius: 4, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  button: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  delete: { minHeight: 52, alignItems: 'center', justifyContent: 'center', borderTopWidth: StyleSheet.hairlineWidth },
  notice: { paddingHorizontal: 20, paddingVertical: 24 },
});
