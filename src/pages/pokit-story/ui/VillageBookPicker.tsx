import { Image } from 'expo-image';
import {
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { LibraryPaper, MarkerStroke } from '@pages/day-plan/ui/LibraryPaper';
import type { AppLocale } from '@shared/lib/i18n';
import { IconSymbol } from '@shared/ui/icon-symbol';
import { PaperGrain } from '@shared/ui/paper-grain';
import { ThemedText } from '@shared/ui/themed-text';
import type { LibrarySelection } from '../config/librarySelection';

const copy = {
  ko: {
    choose: '추천할 책 고르기',
    find: '어떤 책을 추천할까요?',
    close: '닫기',
    search: '책 검색하기',
    empty: '책을 검색해서 서재에 담으면\n바로 추천 글을 쓸 수 있어요.',
    samples:
      '샘플 도서는 추천할 수 없어요.\n검색에서 추천하고 싶은 책을 골라 주세요.',
    other:
      '서재에 추천할 수 있는 책이 없어요.\nYES24나 Apple Books에서 책을 찾아보세요.',
  },
  en: {
    choose: 'Choose a book',
    find: 'Which book would you share?',
    close: 'Close',
    search: 'Find a book',
    empty: 'Add a book to your Library to start writing your recommendation.',
    samples:
      'Sample books can’t be shared.\nSearch for a book you’d like to recommend.',
    other:
      'To recommend a book, add a title from YES24 or Apple Books to your Library.',
  },
  ja: {
    choose: 'おすすめする本を選ぶ',
    find: 'どの本をおすすめしますか？',
    close: '閉じる',
    search: '本を探す',
    empty: '本を探して本棚に追加すると、\nすぐにおすすめを書けます。',
    samples:
      'サンプルの本はおすすめできません。\n紹介したい本を検索してください。',
    other: 'YES24 または Apple Books で本を探して\n本棚に追加してください。',
  },
  'zh-TW': {
    choose: '選擇要推薦的書',
    find: '想推薦哪一本書？',
    close: '關閉',
    search: '搜尋書籍',
    empty: '搜尋書籍並加入書櫃，\n就能開始寫推薦。',
    samples: '無法推薦範例書籍。\n請搜尋想推薦的書。',
    other: '請從 YES24 或 Apple Books\n搜尋書籍並加入書櫃。',
  },
};

type Props = {
  books: LibrarySelection[];
  reason: 'empty' | 'samples' | 'other';
  locale: AppLocale;
  onClose: () => void;
  onSearch: () => void;
  onSelect: (selection: LibrarySelection) => void;
};

export function VillageBookPicker({
  books,
  reason,
  locale,
  onClose,
  onSearch,
  onSelect,
}: Props) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const t = copy[locale];
  const hasBooks = books.length > 0;
  const sheetHeight = !hasBooks ? 336 : books.length <= 3 ? 400 : 660;
  const title = (
    <View style={styles.heading}>
      <MarkerStroke />
      <ThemedText
        accessibilityRole="header"
        fontId="corncorn"
        style={styles.title}
      >
        {hasBooks ? t.choose : t.find}
      </ThemedText>
    </View>
  );
  return (
    <Modal
      transparent
      visible
      presentationStyle="overFullScreen"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable
          accessible={false}
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View
          style={[
            styles.sheet,
            {
              height: sheetHeight + insets.bottom,
              maxHeight: height - insets.top - 12,
              paddingBottom: insets.bottom + 14,
            },
          ]}
          accessibilityViewIsModal
          onAccessibilityEscape={onClose}
        >
          <PaperGrain opacity={0.86} />
          <View style={styles.bar}>
            {hasBooks && title}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.close}
              onPress={onClose}
              style={({ pressed }) => [styles.close, pressed && styles.pressed]}
            >
              <Svg
                width={22}
                height={22}
                viewBox="0 0 24 24"
                accessible={false}
              >
                <Path
                  d="M5 5Q11 12 19 19M19 5Q12 11 5 19"
                  stroke="#423D36"
                  strokeWidth={1.8}
                  strokeLinecap="round"
                  fill="none"
                />
              </Svg>
            </Pressable>
          </View>
          {hasBooks ? (
            <FlatList
              numColumns={3}
              data={books}
              keyExtractor={({ source, book }) => source + ':' + book.itemId}
              style={styles.scroll}
              contentContainerStyle={styles.books}
              renderItem={({ item: selection }) => {
                const { book } = selection;
                return (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={[book.title, book.author]
                      .filter(Boolean)
                      .join(', ')}
                    onPress={() => onSelect(selection)}
                    style={({ pressed }) => [
                      styles.cell,
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={styles.cover}>
                      <ThemedText numberOfLines={4} style={styles.coverText}>
                        {book.title}
                      </ThemedText>
                      {!!book.coverUrl && (
                        <Image
                          source={{ uri: book.coverUrl }}
                          contentFit="cover"
                          cachePolicy="memory-disk"
                          recyclingKey={selection.source + ':' + book.itemId}
                          style={StyleSheet.absoluteFill}
                          accessible={false}
                        />
                      )}
                    </View>
                    <ThemedText numberOfLines={2} style={styles.name}>
                      {book.title}
                    </ThemedText>
                    {!!book.author && (
                      <ThemedText numberOfLines={1} style={styles.author}>
                        {book.author}
                      </ThemedText>
                    )}
                  </Pressable>
                );
              }}
            />
          ) : (
            <ScrollView
              style={styles.scroll}
              bounces={false}
              contentContainerStyle={styles.intro}
            >
              <Image
                accessible={false}
                source={require('../../../../assets/basic-cream-village/book-crate.webp')}
                style={styles.art}
                contentFit="contain"
              />
              {title}
              <ThemedText fontId="corncorn" style={styles.detail}>
                {t[reason]}
              </ThemedText>
            </ScrollView>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.search}
            onPress={onSearch}
            style={({ pressed }) => [styles.search, pressed && styles.pressed]}
          >
            <View style={styles.searchStrip} pointerEvents="none">
              <LibraryPaper />
              <View style={styles.searchMargin} />
              <ThemedText fontId="corncorn" style={styles.searchLabel}>
                {t.search}
              </ThemedText>
              <IconSymbol name="magnifyingglass" size={20} color="#3D3934" />
            </View>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(38, 32, 24, 0.32)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 580,
    backgroundColor: '#F8F7F4',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: 'hidden',
    paddingTop: 5,
  },
  bar: {
    minHeight: 48,
    paddingHorizontal: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  close: {
    position: 'absolute',
    right: 8,
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: { alignSelf: 'center', flexShrink: 1 },
  title: {
    fontSize: 22,
    lineHeight: 30,
    textAlign: 'center',
    color: '#2F2924',
  },
  scroll: { flex: 1 },
  intro: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  art: { width: 108, height: 78, marginBottom: 19 },
  detail: {
    fontSize: 17,
    lineHeight: 24,
    minHeight: 48,
    textAlign: 'center',
    color: '#5D574F',
    marginTop: 11,
    maxWidth: 350,
  },
  search: {
    alignSelf: 'center',
    justifyContent: 'center',
    marginTop: 14,
    minHeight: 48,
    maxWidth: '90%',
    minWidth: '56%',
    shadowColor: '#69492E',
    shadowOpacity: 0.2,
    shadowRadius: 1.5,
    shadowOffset: { width: 0, height: 1 },
  },
  searchStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    minHeight: 42,
    paddingHorizontal: 26,
    paddingVertical: 4,
    borderRadius: 3,
    overflow: 'hidden',
    isolation: 'isolate',
    backgroundColor: '#D1F6EF',
    borderColor: '#AAC6BC',
    borderWidth: StyleSheet.hairlineWidth,
  },
  searchMargin: {
    position: 'absolute',
    left: 14,
    top: 0,
    bottom: 0,
    width: 0.8,
    backgroundColor: 'rgba(195,101,87,0.33)',
  },
  searchLabel: {
    fontSize: 19,
    lineHeight: 26,
    color: '#000',
    textAlign: 'center',
    flexShrink: 1,
  },
  pressed: { opacity: 0.62 },
  books: { paddingHorizontal: 12, paddingTop: 10 },
  cell: { width: '33.333%', paddingHorizontal: 9, paddingVertical: 10 },
  cover: {
    aspectRatio: 2 / 3,
    width: '91%',
    alignSelf: 'center',
    backgroundColor: '#DBE9F0',
    borderRadius: 4,
    justifyContent: 'center',
    overflow: 'hidden',
    marginBottom: 7,
    borderLeftWidth: 3,
    borderColor: '#B8CED8',
  },
  coverText: {
    fontSize: 14,
    lineHeight: 18,
    textAlign: 'center',
    color: '#3D3934',
    margin: 5,
  },
  name: { fontSize: 16, lineHeight: 21, textAlign: 'center', color: '#302A24' },
  author: {
    fontSize: 14,
    lineHeight: 19,
    textAlign: 'center',
    color: '#675E55',
  },
});
