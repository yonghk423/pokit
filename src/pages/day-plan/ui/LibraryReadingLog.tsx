import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Path } from 'react-native-svg';
import { useFocusEffect } from 'expo-router';
import type { Book } from '@entities/day-plan/lib/libraryBooks';
import { currentBookPage, precedingPage, readingTotals, type ReadingPeriod } from '@entities/day-plan/lib/libraryReadingLog';
import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';
import { pagesToReadFromLog } from '@entities/day-plan/lib/readingPageLog';
import { useTranslation } from '@shared/lib/i18n';
import { useTodayDate } from '@shared/lib/time/useTodayDate';
import { PaperGrain } from '@shared/ui/paper-grain';
import { ThemedText } from '@shared/ui/themed-text';
import { CalendarSheet, LibraryPaper, MarkerStroke } from './LibraryPaper';
import { calendarPaperDays } from '../lib/heroCalendar';
import { LibraryReadingEditor, type UpdateLibraryBook } from './LibraryReadingEditor';
import { logInk, LogProgress, ReadingIcon } from './LibraryReadingSummary';

function initialDay(book: Book, month: Date, today: string) {
  const prefix = getLocalDateKey(month).slice(0, 7);
  if (today.startsWith(prefix)) return today;
  return Object.keys(book.reading?.days ?? {}).filter(date => date.startsWith(prefix)).sort().at(-1) ?? prefix + '-01';
}

function Action({ name, label, onPress, disabled = false }: { name: 'more' | 'previous' | 'next'; label: string; onPress: () => void; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} accessibilityState={{ disabled }}
    style={[s.action, disabled && s.disabled]} onPress={onPress}><ReadingIcon name={name} size={18} /></Pressable>;
}

export function LibraryReadingLog({ book, initialMonth, initialPeriod, titleFor, cover, onUpdate, onBack, onReview }: {
  book: Book; initialMonth: Date; initialPeriod: ReadingPeriod; titleFor: (book: Book) => string;
  cover: ReactNode; onUpdate: UpdateLibraryBook; onBack: () => void; onReview: () => void;
}) {
  const { t, locale } = useTranslation();
  const now = useTodayDate();
  const today = getLocalDateKey(now);
  const { width } = useWindowDimensions();
  const [cursor, setCursor] = useState(() => initialMonth > now ? now : initialMonth);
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
  const read = day ? pagesToReadFromLog(day) : 0;
  const start = day && read ? day.startPage : precedingPage(book, selected);
  const localeDate = (date: Date, options: Intl.DateTimeFormatOptions) => date.toLocaleDateString(locale, options);
  const labelDate = localeDate(new Date(selected + 'T12:00:00'), { month: 'long', day: 'numeric' });
  const rowHeight = dates.length === 42
    ? Math.max(38, Math.min(49, width * 0.095))
    : Math.max(40, Math.min(49, width * 0.103));

  function goMonth(next: Date) {
    const month = next > now ? now : next;
    setCursor(month);
    setSelected(initialDay(book, month, today));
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
    <PaperGrain opacity={0.18} />
    <View style={s.header}>
      <Action name="previous" label={t('common.back')} onPress={onBack} />
      <View><MarkerStroke /><ThemedText allowFontScaling={false} style={s.headerTitle}>{t('library.log.title')}</ThemedText></View>
      <Action name="more" label={t('library.log.options')} onPress={() => setMenu(open => !open)} />
    </View>
    {menu && <View style={s.menu}>{(['library.log.options', 'library.shortReview'] as const).map((key, index) =>
      <Pressable accessibilityRole="button" key={key} style={s.menuAction} onPress={() => {
        setMenu(false);
        if (index === 0) setEditor('book');
        else onReview();
      }}><ThemedText allowFontScaling={false} style={s.text}>{t(key)}</ThemedText></Pressable>)}</View>}
    <ScrollView showsVerticalScrollIndicator={false} style={s.scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <View style={s.bookRow}>
        <Image source={require('../../../../assets/textures/library-book-slip.webp')} contentFit="fill" style={StyleSheet.absoluteFill} accessible={false} pointerEvents="none" />
        <View style={s.cover}>{cover}</View>
        <View style={s.bookText}>
          <ThemedText allowFontScaling={false} numberOfLines={2} style={s.bookTitle}>{titleFor(book)}</ThemedText>
          {!!book.author && <ThemedText allowFontScaling={false} numberOfLines={1} style={s.author}>{book.author}</ThemedText>}
          <ThemedText allowFontScaling={false} style={s.position}>{t('goalDetail.reading.pagesRead', { pages: book.totalPages ? currentPage + ' / ' + book.totalPages : currentPage })}</ThemedText>
          <LogProgress color="#5C8E7A" fraction={book.totalPages ? currentPage / book.totalPages : 0} />
        </View>
      </View>
      <View style={s.calendarPaper}>
        <CalendarSheet />
        <View style={s.periods}>
          {(['Monthly','Yearly'] as const).map(mode => <Pressable accessibilityRole="tab" key={mode} accessibilityState={{ selected: mode === period }}
            style={s.tab} onPress={() => setPeriod(mode)}>
            <View>
              {mode === period && <MarkerStroke />}
              <ThemedText allowFontScaling={false} style={[s.text, mode !== period && s.inactive]}>{t(mode === 'Monthly' ? 'history.period.month' : 'library.log.yearly')}</ThemedText>
            </View>
          </Pressable>)}
          <View style={s.spacer} />
          <Action name="previous" label={t(yearly ? 'comicDiary.previousYear' : 'history.nav.prevMonth')} onPress={() => step(-1)} />
          <ThemedText allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={s.monthLabel}>{yearly ? year : localeDate(cursor, { month: 'long', year: 'numeric' })}</ThemedText>
          <Action name="next" label={t(yearly ? 'comicDiary.nextYear' : 'history.nav.nextMonth')} onPress={() => step(1)}
            disabled={datePrefix >= today.slice(0, datePrefix.length)} />
        </View>
        <View style={s.stats}>
          {([
            ['books', t('goalDetail.reading.pagesRead', { pages: totals.pages })],
            ['calendar', t('library.log.days', { days: totals.days })],
            ['book', t('library.log.average', { pages: totals.average })],
          ] as const).map(([icon, label], index) => <View key={icon} style={[s.stat, index > 0 && s.statBorder]}>
            <ReadingIcon name={icon} size={18} color={logInk} /><ThemedText allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={s.statText}>{label}</ThemedText>
          </View>)}
        </View>
        {yearly ? <View style={s.yearGrid}>{Array.from({ length: 12 }, (_, month) => {
          const date = new Date(year, month, 1, 12);
          const monthKey = getLocalDateKey(date).slice(0, 7);
          const future = monthKey > today.slice(0, 7);
          const sum = readingTotals([book], monthKey);
          return <Pressable key={month} accessibilityRole="button" disabled={future} accessibilityState={{ disabled: future }}
            style={[s.yearCell, future && s.disabled]} onPress={() => { goMonth(date); setPeriod('Monthly'); }}>
            <ThemedText allowFontScaling={false} style={s.text}>{localeDate(date, { month: 'short' })}</ThemedText><ThemedText allowFontScaling={false} style={[s.pages, !sum.pages && s.emptyPages]}>{sum.pages}p</ThemedText>
          </Pressable>;
        })}</View> : (
          <View style={s.grid}>
            <View style={s.weekHeader}>{(['mon','tue','wed','thu','fri','sat','sun'] as const).map(w =>
              <ThemedText allowFontScaling={false} key={w} style={s.weekday}>{t(`goalDetail.weekday.${w}`).toLocaleUpperCase(locale)}</ThemedText>)}</View>
            {Array.from({ length: dates.length / 7 }, (_, week) => <View key={week} style={s.week}>
              {dates.slice(week * 7, week * 7 + 7).map((date, column) => {
                const key = getLocalDateKey(date);
                const dim = date.getMonth() !== cursor.getMonth() || key > today;
                const log = logs[key];
                const count = log && pagesToReadFromLog(log);
                return <Pressable key={key} accessibilityRole="button" disabled={dim}
                  accessibilityLabel={key + (log && !dim ? ', ' + (count ? t('goalDetail.reading.pagesRead', { pages: count }) : t('goalDetail.reading.memo')) : '')}
                  accessibilityHint={key === selected ? t(log ? 'library.log.editDay' : 'library.log.add') : undefined}
                  accessibilityState={{ disabled: dim, selected: key === selected && !dim }}
                  onPress={() => key === selected ? setEditor('day') : setSelected(key)}
                  style={[s.cell, { minHeight: rowHeight }, column > 0 && s.cellBorder]}>
                  <View style={s.dateCircle}>
                    {key === selected && !dim && (
                      <View pointerEvents="none" style={s.selected}>
                        <Svg width="100%" height="100%" viewBox="0 0 36 28" preserveAspectRatio="none">
                          <Path d="M25 3C12 -1 1 6 2 16C3 30 34 28 34 13C34 5 23 1 14 3" fill="#F9DABE" stroke="#B95738" strokeWidth={1.5} strokeLinecap="round" />
                        </Svg>
                      </View>
                    )}
                    <ThemedText allowFontScaling={false} style={[s.day, dim && s.dim]}>{date.getDate()}</ThemedText>
                  </View>
                  {log && !dim && (count ? <ThemedText allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={s.pages}>{count}p</ThemedText>
                    : <ReadingIcon name="pencil" size={14} color="#39594D" />)}
                </Pressable>;
              })}
            </View>)}
          </View>
        )}
      </View>
      {!yearly && selected <= today && <Pressable accessibilityRole="button" accessibilityHint={t(day ? 'library.log.editDay' : 'library.log.add')} onPress={() => setEditor('day')} style={[s.panel, s.dayCard]}>
        <LibraryPaper />
        <View pointerEvents="none" style={s.marginRule} />
        <View style={s.recordRow}>
          <ReadingIcon name="book" size={25} color="#39594D" />
          <View style={s.recordBody}>
            <ThemedText allowFontScaling={false} style={s.recordTitle}>{t('library.log.dayHeading', { date: labelDate }).toLocaleUpperCase(locale)}</ThemedText>
            <View style={s.chips}>{([
              [t('goalDetail.reading.start'), start],
              [t('library.log.read'), read],
              [t('library.log.end'), start + read],
            ] as const).map(([label, value]) => <View key={label} style={s.chip}>
              <ThemedText allowFontScaling={false} style={s.chipText} numberOfLines={1} adjustsFontSizeToFit>{label}  {value}P</ThemedText>
            </View>)}</View>
          </View>
        </View>
        <View style={s.memoLine}>
          <View style={s.pencil}><ReadingIcon name="pencil" size={17} color="#39594D" /></View>
          <ThemedText allowFontScaling={false} numberOfLines={3} style={s.memo}>{day ? day.memo || t('library.log.editDay') : t('library.log.add')}</ThemedText>
        </View>
      </Pressable>}
    </ScrollView>
    {editor && <LibraryReadingEditor book={book} date={selected} mode={editor} onUpdate={onUpdate} onClose={() => setEditor(null)} />}
  </View>;
}

const line = 'rgba(86, 114, 135, 0.36)';
const marginInk = 'rgba(182, 93, 76, 0.46)';
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#F8F7F4' },
  scroll: { flex: 1 },
  header: { minHeight: 47, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 7 },
  action: { minWidth: 36, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  disabled: { opacity: 0.32 },
  headerTitle: { color: logInk, fontSize: 19, lineHeight: 24, letterSpacing: 1 },
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16, gap: 7 },
  panel: {
    isolation: 'isolate', borderColor: 'rgba(87,70,52,0.2)', borderWidth: StyleSheet.hairlineWidth, borderRadius: 4,
    shadowColor: '#563F2C', shadowOpacity: 0.2, shadowOffset: { width: 0, height: 2 }, shadowRadius: 2, elevation: 2,
  },
  bookRow: { flexDirection: 'row', gap: 12, alignItems: 'center', padding: 13 },
  cover: { width: 61, aspectRatio: 0.71, justifyContent: 'center', alignItems: 'center' },
  bookText: { flex: 1, minWidth: 0, paddingLeft: 12, paddingRight: 6, borderLeftWidth: 1, borderColor: marginInk, gap: 3 },
  bookTitle: { color: logInk, fontSize: 18, lineHeight: 23, paddingRight: '18%' },
  author: { color: '#5D615E', fontSize: 14, lineHeight: 18, paddingRight: '18%' },
  position: { color: logInk, fontSize: 14, lineHeight: 18, marginTop: 3 },
  calendarPaper: { marginHorizontal: -14, paddingHorizontal: 24, paddingTop: 38, paddingBottom: 22 },
  periods: { flexDirection: 'row', alignItems: 'center' },
  spacer: { flex: 1 },
  tab: { minHeight: 44, paddingHorizontal: 5, marginRight: 5, justifyContent: 'center' },
  inactive: { color: '#736A5E' },
  monthLabel: { flexShrink: 1, textAlign: 'center', fontSize: 18, color: logInk },
  text: { color: logInk, fontSize: 16, lineHeight: 21 },
  stats: { minHeight: 40, flexDirection: 'row', alignItems: 'center', paddingVertical: 5, borderTopWidth: 0.7, borderColor: line },
  stat: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, gap: 4 },
  statBorder: { borderLeftWidth: 0.8, borderColor: marginInk },
  statText: { flexShrink: 1, color: logInk, fontSize: 14, lineHeight: 18, textAlign: 'center' },
  grid: { borderBottomWidth: 0.7, borderColor: line },
  weekHeader: { flexDirection: 'row', backgroundColor: 'rgba(224,186,112,0.25)', paddingVertical: 4 },
  weekday: { flex: 1, textAlign: 'center', fontSize: 13, lineHeight: 16, color: '#514434', letterSpacing: 0.7 },
  week: { flexDirection: 'row', borderTopWidth: 0.7, borderColor: line },
  cell: { flex: 1, alignItems: 'center', paddingVertical: 1.5 },
  cellBorder: { borderLeftWidth: StyleSheet.hairlineWidth, borderColor: line },
  dateCircle: { minWidth: 22, minHeight: 21, justifyContent: 'center', alignItems: 'center' },
  selected: { position: 'absolute', left: -4, right: -4, top: -1, bottom: -1 },
  day: { color: logInk, fontSize: 17, lineHeight: 21 },
  dim: { color: '#A49D90' },
  pages: { overflow: 'hidden', backgroundColor: 'rgba(154,199,176,0.48)', borderRadius: 2, color: '#254C40', fontSize: 13, lineHeight: 15, paddingHorizontal: 4, textAlign: 'center' },
  emptyPages: { color: '#918777', backgroundColor: 'transparent' },
  dayCard: { padding: 11, gap: 6, backgroundColor: '#D6F7EF' },
  marginRule: { position: 'absolute', left: 45, top: 0, bottom: 0, width: 1, backgroundColor: marginInk },
  recordRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  recordBody: { flex: 1, paddingLeft: 9, gap: 5 },
  recordTitle: { color: logInk, letterSpacing: 0.7, fontSize: 16, lineHeight: 20 },
  chips: { flexDirection: 'row', gap: 5, borderColor: line, borderTopWidth: 0.7, paddingTop: 6 },
  chip: { flex: 1 },
  chipText: { color: '#324C42', fontSize: 15, lineHeight: 19 },
  memoLine: { paddingTop: 7, borderTopWidth: 0.7, borderColor: line, flexDirection: 'row', gap: 18, alignItems: 'center' },
  pencil: { width: 25, alignItems: 'center' },
  memo: { flex: 1, color: logInk, fontSize: 16, lineHeight: 21 },
  yearGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  yearCell: { width: '33.33%', minHeight: 62, gap: 4, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: line },
  menu: { alignSelf: 'flex-end', flexDirection: 'row', paddingHorizontal: 12 },
  menuAction: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
});
