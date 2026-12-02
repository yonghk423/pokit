import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from '@shared/lib/i18n';
import { AppModal } from '@shared/ui/app-modal';
import { ThemedText } from '@shared/ui/themed-text';
import { useThemeColor } from '@shared/lib/hooks/use-theme-color';
import { WebViewScreen } from '@shared/ui/web-view';
import { parseAppleBookEdition, type AppleBookEdition } from '../config/appleBookEdition';
import type { LibrarySelection } from './LibraryPicker';

export type RecommendedAppleBook = AppleBookEdition & { title: string; author: string };

export function AppleBookPicker({ book, alreadyAdded, onAdd, onClose }: {
  book: RecommendedAppleBook;
  alreadyAdded: boolean;
  onAdd: (selection: LibrarySelection) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const backgroundColor = useThemeColor({}, 'background');
  const [cover, setCover] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const query = new URLSearchParams({ id: String(book.itemId), country: book.country, entity: 'ebook' });
    void fetch('https://itunes.apple.com/lookup?' + query.toString(), { signal: controller.signal })
      .then(async response => {
        if (!response.ok) return;
        const data = await response.json();
        const row = Array.isArray(data.results) && data.results.find((item: { trackId?: number }) => item?.trackId === book.itemId);
        if (!row || typeof row.artworkUrl100 !== 'string') return;
        const artwork = new URL(row.artworkUrl100);
        if (artwork.protocol === 'https:' && artwork.hostname.endsWith('.mzstatic.com') && !controller.signal.aborted) {
          setCover(artwork.href);
        }
      }).catch(() => {}).finally(() => clearTimeout(timer));
    return () => { clearTimeout(timer); controller.abort(); };
  }, [book.country, book.itemId]);

  return <AppModal visible nativeAnimation="slide" presentationStyle="pageSheet" allowSwipeDismissal onRequestClose={onClose}>
    <SafeAreaView style={[styles.sheet, { backgroundColor }]} edges={['bottom']}>
      <View style={styles.header}>
        <ThemedText numberOfLines={2} style={styles.title}>{book.title}</ThemedText>
        <Pressable accessibilityRole="button" onPress={onClose} style={styles.action}>
          <ThemedText>{t('common.close')}</ThemedText>
        </Pressable>
      </View>
      <WebViewScreen uri={book.link} topInset={false} allowedHostSuffixes={['books.apple.com']}
        pullToRefreshEnabled={false} canNavigateWithinHost={url => {
          const target = parseAppleBookEdition(url);
          return target?.itemId === book.itemId && target.country === book.country;
        }} />
      <Pressable testID="add-recommended-apple-book" accessibilityRole="button"
        accessibilityState={{ disabled: alreadyAdded }} disabled={alreadyAdded} style={styles.add}
        onPress={() => onAdd({
          source: 'apple-books',
          book: { itemId: book.itemId, title: book.title, author: book.author, coverUrl: cover, link: book.link },
        })}>
        <ThemedText style={styles.addLabel}>{t(alreadyAdded ? 'library.recommendedBookAdded' : 'library.addRecommendedBook')}</ThemedText>
      </Pressable>
    </SafeAreaView>
  </AppModal>;
}

const styles = StyleSheet.create({
  sheet: { flex: 1 },
  header: { minHeight: 56, paddingLeft: 18, paddingRight: 8, flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { flex: 1, fontWeight: '600' },
  action: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' },
  add: { minHeight: 48, marginHorizontal: 18, marginVertical: 10, borderRadius: 12, backgroundColor: '#DCECE4', alignItems: 'center', justifyContent: 'center' },
  addLabel: { fontWeight: '600', color: '#263C33' },
});
