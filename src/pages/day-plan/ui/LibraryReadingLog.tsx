import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useFocusEffect } from 'expo-router';
import type { Book } from '@entities/day-plan/lib/libraryBooks';
import { currentBookPage, precedingPage, readingTotals, type ReadingPeriod } from '@entities/day-plan/lib/libraryReadingLog';
import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';
import { pagesToReadFromLog } from '@entities/day-plan/lib/readingPageLog';
import { useTranslation } from '@shared/lib/i18n';
import { useTodayDate } from '@shared/lib/time/useTodayDate';
import { PaperGrain } from '@shared/ui/paper-grain';
import { ThemedText } from '@shared/ui/themed-text';
import { calendarPaperDays } from '../lib/heroCalendar';
import { LibraryReadingEditor, type UpdateLibraryBook } from './LibraryReadingEditor';
import { logInk, LogProgress, ProLabel, ReadingIcon } from './LibraryReadingSummary';

function initialDay(book: Book, month: Date, today: string) {
  const prefix = getLocalDateKey(month).slice(0, 7);
  if (today.startsWith(prefix)) return today;
  return Object.keys(book.reading?.days ?? {}).filter(date => date.startsWith(prefix)).sort().at(-1) ?? prefix + '-01';
}

function Action({ name, label, onPress }: { name: 'more' | 'previous' | 'next'; label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} style={s.action} onPress={onPress}><ReadingIcon name={name} size={18} /></Pressable>;
}

export function LibraryReadingLog({ book, initialMonth, initialPeriod, titleFor, cover, onUpdate, onBack, onReview }: {
  book: Book; initialMonth: Date; initialPeriod: ReadingPeriod; titleFor: (book: Book) => string;
  cover: ReactNode; onUpdate: UpdateLibraryBook; onBack: () => void; onReview: () => void;
}) {
  const { t, locale } = useTranslation();
  const today = getLocalDateKey(useTodayDate());
  const { width } = useWindowDimensions();
  const [cursor, setCursor] = useState(initialMonth);
  const [period, setPeriod] = useState(initialPeriod);
  const [selected, setSelected] = useState(() => initialDay(book, cursor, today));
  const [menu, setMenu] = useState(false);
  const [editor, setEditor] = useState<'day' | 'book' | null>(null);
  const yearly = period === 'Yearly';
  const year = cursor.getFullYear();
  const datePrefix = getLocalDateKey(cursor).slice(0, yearly ? 4 : 7);
  const totals = readingTotals([book], datePrefix);
  const dates = useMemo(() => calendarPaperDays(cursor), [cursor]);
  const currentPage = currentBookPage(book);
  const logs = book.reading?.days ?? {};
  const day = logs[selected];
  const start = day?.startPage ?? precedingPage(book, selected);
  const localeDate = (date: Date, options: Intl.DateTimeFormatOptions) => date.toLocaleDateString(locale, options);
  const labelDate = localeDate(new Date(selected + 'T12:00:00'), { month: 'long', day: 'numeric' });
  const rowHeight = Math.max(40, Math.min(49, width * 0.103));

  function goMonth(next: Date) {
    setCursor(next);
    setSelected(initialDay(book, next, today));
  }
  function step(delta: number) {
    goMonth(new Date(year, cursor.getMonth() + delta * (yearly ? 12 : 1), 1, 12));
  }

  useFocusEffect(useCallback(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (menu) setMenu(false);
      else onBack();
      return true;
    });
    return () => sub.remove();
  }, [menu, onBack]));

  return <View style={s.page}>
    <PaperGrain opacity={0.42} />
    <View style={s.header}>
      <Action name="previous" label={t('common.back')} onPress={onBack} />
      <View style={s.heading}><ThemedText allowFontScaling={false} style={s.headerTitle}>{t('library.log.title')}</ThemedText><ProLabel /></View>
      <Action name="more" label={t('library.log.options')} onPress={() => setMenu(open => !open)} />
    </View>
    {menu && <View style={s.menu}>{(['library.log.options', 'library.shortReview'] as const).map((key, index) =>
      <Pressable accessibilityRole="button" key={key} style={s.menuAction} onPress={() => {
        setMenu(false);
        if (index === 0) setEditor('book');
        else onReview();
      }}><ThemedText allowFontScaling={false} style={s.text}>{t(key)}</ThemedText></Pressable>)}</View>}
    <ScrollView style={s.scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <View style={[s.panel, s.bookRow]}>
        <View style={s.cover}>{cover}</View>
        <View style={s.bookText}>
          <ThemedText allowFontScaling={false} numberOfLines={2} style={s.bookTitle}>{titleFor(book)}</ThemedText>
          {!!book.author && <ThemedText allowFontScaling={false} numberOfLines={1} style={s.author}>{book.author}</ThemedText>}
          <ThemedText allowFontScaling={false} style={s.position}>{t('goalDetail.reading.pagesRead', { pages: book.totalPages ? currentPage + ' / ' + book.totalPages : currentPage })}</ThemedText>
          <LogProgress fraction={book.totalPages ? currentPage / book.totalPages : 0} />
        </View>
      </View>
      <View style={s.periods}>
        {(['Monthly','Yearly'] as const).map(mode => <Pressable accessibilityRole="tab" key={mode} accessibilityState={{ selected: mode === period }}
          style={[s.tab, mode === period && s.activeTab]} onPress={() => setPeriod(mode)}>
          <ThemedText allowFontScaling={false} style={s.text}>{t(mode === 'Monthly' ? 'history.period.month' : 'library.log.yearly')}</ThemedText>
        </Pressable>)}
        <View style={s.spacer} />
        <Action name="previous" label={t(yearly ? 'comicDiary.previousYear' : 'history.nav.prevMonth')} onPress={() => step(-1)} />
        <ThemedText allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={s.monthLabel}>{yearly ? year : localeDate(cursor, { month: 'long', year: 'numeric' })}</ThemedText>
        <Action name="next" label={t(yearly ? 'comicDiary.nextYear' : 'history.nav.nextMonth')} onPress={() => step(1)} />
      </View>
      <View style={[s.panel, s.stats]}>
        {([
          ['books', t('goalDetail.reading.pagesRead', { pages: totals.pages })],
          ['calendar', t('library.log.days', { days: totals.days })],
          ['book', t('library.log.average', { pages: totals.average })],
        ] as const).map(([icon, label], index) => <View key={icon} style={[s.stat, index > 0 && s.statBorder]}>
          <ReadingIcon name={icon} size={18} color={logInk} /><ThemedText allowFontScaling={false} numberOfLines={2} adjustsFontSizeToFit style={s.statText}>{label}</ThemedText>
        </View>)}
      </View>
      {yearly ? <View style={[s.panel, s.yearGrid]}>{Array.from({ length: 12 }, (_, month) => {
        const date = new Date(year, month, 1, 12);
        const sum = readingTotals([book], getLocalDateKey(date).slice(0, 7));
        return <Pressable key={month} accessibilityRole="button" style={s.yearCell} onPress={() => { goMonth(date); setPeriod('Monthly'); }}>
          <ThemedText allowFontScaling={false} style={s.text}>{localeDate(date, { month: 'short' })}</ThemedText><ThemedText allowFontScaling={false} style={s.pages}>{sum.pages}p</ThemedText>
        </Pressable>;
      })}</View> : <>
        <View style={[s.panel, s.grid]}>
          <View style={s.weekHeader}>{(['mon','tue','wed','thu','fri','sat','sun'] as const).map(w =>
            <ThemedText allowFontScaling={false} key={w} style={s.weekday}>{t(`goalDetail.weekday.${w}`).toLocaleUpperCase(locale)}</ThemedText>)}</View>
          {Array.from({ length: dates.length / 7 }, (_, week) => <View key={week} style={s.week}>
            {dates.slice(week * 7, week * 7 + 7).map((date, column) => {
              const key = getLocalDateKey(date);
              const dim = date.getMonth() !== cursor.getMonth() || key > today;
              const log = logs[key];
              return <Pressable key={key} accessibilityRole="button" disabled={dim}
                accessibilityLabel={key + (log ? ', ' + t('goalDetail.reading.pagesRead', { pages: pagesToReadFromLog(log) }) : '')}
                accessibilityState={{ disabled: dim, selected: key === selected && !dim }} onPress={() => setSelected(key)}
                style={[s.cell, { minHeight: rowHeight }, column > 0 && s.cellBorder]}>
                <View style={[s.dateCircle, key === selected && !dim && s.selected]}><ThemedText allowFontScaling={false} style={[s.day, dim && s.dim]}>{date.getDate()}</ThemedText></View>
                {log && !dim && <ThemedText allowFontScaling={false} style={s.pages}>{pagesToReadFromLog(log)}p</ThemedText>}
              </Pressable>;
            })}
          </View>)}
        </View>
        {selected <= today && <Pressable accessibilityRole="button" accessibilityHint={t(day ? 'library.log.editDay' : 'library.log.add')} onPress={() => setEditor('day')} style={[s.panel, s.dayCard]}>
          <View style={s.recordRow}>
            <ReadingIcon name="book" size={25} color={logInk} />
            <View style={s.recordBody}>
              <ThemedText allowFontScaling={false} style={s.recordTitle}>{t('library.log.dayHeading', { date: labelDate }).toLocaleUpperCase(locale)}</ThemedText>
              <View style={s.chips}>{([
                [t('goalDetail.reading.start'), start],
                [t('library.log.read'), day ? pagesToReadFromLog(day) : 0],
                [t('library.log.end'), day?.targetPage ?? start],
              ] as const).map(([label, value]) => <View key={label} style={s.chip}>
                <ThemedText allowFontScaling={false} style={s.chipText} numberOfLines={1} adjustsFontSizeToFit>{label}  {value}P</ThemedText>
              </View>)}</View>
            </View>
          </View>
          <View style={s.memoLine}><ReadingIcon name="pencil" size={15} /><ThemedText allowFontScaling={false} numberOfLines={3} style={s.memo}>{day ? day.memo || t('library.log.note') : t('library.log.add')}</ThemedText></View>
        </Pressable>}
      </>}
    </ScrollView>
    {editor && <LibraryReadingEditor book={book} date={selected} mode={editor} onUpdate={onUpdate} onClose={() => setEditor(null)} />}
  </View>;
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#F7F6F1' }, scroll: { flex: 1 },
  header: { minHeight: 47, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 7 },
  action: { minWidth: 36, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 8 }, headerTitle: { color: logInk, fontSize: 19, lineHeight: 24, letterSpacing: 1 },
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 13, paddingTop: 3, paddingBottom: 14, gap: 10 },
  panel: { borderColor: logInk, borderWidth: 1, borderRadius: 9, backgroundColor: 'rgba(235,229,221,0.20)' },
  bookRow: { flexDirection: 'row', gap: 12, minHeight: 87, alignItems: 'center', padding: 8 },
  cover: { width: 61, aspectRatio: 0.71, justifyContent: 'center', alignItems: 'center' },
  bookText: { flex: 1, minWidth: 0, paddingLeft: 12, paddingRight: 6, borderLeftWidth: 1, borderColor: logInk, gap: 3 },
  bookTitle: { color: logInk, fontSize: 18, lineHeight: 23 }, author: { color: '#676159', fontSize: 14, lineHeight: 18 },
  position: { color: logInk, fontSize: 14, lineHeight: 18, marginTop: 3 },
  periods: { flexDirection: 'row', alignItems: 'center' }, spacer: { flex: 1 },
  tab: { minHeight: 40, paddingHorizontal: 5, marginRight: 5, justifyContent: 'center', borderBottomWidth: 1, borderColor: 'transparent' },
  activeTab: { borderColor: logInk }, monthLabel: { flexShrink: 1, textAlign: 'center', fontSize: 19, color: logInk },
  text: { color: logInk, fontSize: 16, lineHeight: 21 },
  stats: { minHeight: 44, flexDirection: 'row', alignItems: 'center', paddingVertical: 6, paddingHorizontal: 2 },
  stat: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3, gap: 4 },
  statBorder: { borderLeftWidth: 1, borderColor: logInk }, statText: { flexShrink: 1, color: logInk, fontSize: 14, lineHeight: 18 },
  grid: { overflow: 'hidden' }, weekHeader: { flexDirection: 'row', backgroundColor: 'rgba(36,32,29,0.12)', paddingVertical: 4 },
  weekday: { flex: 1, textAlign: 'center', fontSize: 13, lineHeight: 16, color: logInk, letterSpacing: 0.7 },
  week: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(36,32,29,0.24)' },
  cell: { flex: 1, alignItems: 'center', justifyContent: 'flex-start', paddingTop: 2, paddingBottom: 2 },
  cellBorder: { borderLeftWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(36,32,29,0.24)' },
  dateCircle: { minWidth: 22, minHeight: 21, justifyContent: 'center', alignItems: 'center', borderRadius: 12 }, selected: { backgroundColor: '#D2C9BF' },
  day: { color: logInk, fontSize: 17, lineHeight: 21 }, dim: { color: '#A7A59D' },
  pages: { overflow: 'hidden', backgroundColor: '#E1DBD3', borderRadius: 6, color: logInk, fontSize: 13, lineHeight: 15, paddingHorizontal: 5, textAlign: 'center' },
  dayCard: { padding: 10, gap: 8 }, recordRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  recordBody: { flex: 1, borderLeftWidth: 1, borderColor: logInk, paddingLeft: 9, gap: 6 }, recordTitle: { color: logInk, letterSpacing: 0.7, fontSize: 16, lineHeight: 20 },
  chips: { flexDirection: 'row', gap: 5 }, chip: { flex: 1, paddingVertical: 4, backgroundColor: '#E1DBD3', borderRadius: 6 },
  chipText: { textAlign: 'center', color: logInk, fontSize: 14, lineHeight: 18 },
  memoLine: { paddingTop: 7, borderTopWidth: StyleSheet.hairlineWidth, borderColor: logInk, flexDirection: 'row', gap: 8, alignItems: 'center' },
  memo: { flex: 1, color: logInk, fontSize: 16, lineHeight: 21 },
  yearGrid: { flexDirection: 'row', flexWrap: 'wrap', overflow: 'hidden' }, yearCell: { width: '33.33%', minHeight: 60, gap: 4, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: logInk },
  menu: { alignSelf: 'flex-end', flexDirection: 'row', paddingHorizontal: 12 }, menuAction: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
});
