import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTranslation } from '@shared/lib/i18n';
import { ThemedText } from '@shared/ui/themed-text';
import type { Book } from '@entities/day-plan/lib/libraryBooks';
import { readingTotals, type ReadingPeriod } from '@entities/day-plan/lib/libraryReadingLog';
import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';

export const logInk = '#24201D';
export const logAccent = '#24201D';
export const logLine = '#C8BFB4';

const symbols = {
  books: 'M2 10 12 5l9 3.5-10 5ZM2 10v3l9 4 10-5v-3.5M3 15l-1 1 9 4 10-5M2 16v2.5l9 4 10-5M4 4l2 2M9 1l1 2M14 1v2',
  calendar: 'M3 6q0-2 2-2h14q2 0 2 2v13q0 2-2 2H5q-2 0-2-2ZM3 9h18M8 2v5M16 2v5M7 13h1m3 0h1m3 0h1m-9 4h1m3 0h1',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-6-2-10 1Zm0 0v14',
  pencil: 'm4 16 12-12 4 4L8 20l-5 1Zm10-10 4 4',
  previous: 'm15 4-8 8 8 8',
  next: 'm9 4 8 8-8 8',
  more: 'M4 12h.5m7.2 0h.5m7.3 0h.5',
};
export function ReadingIcon({ name, size = 20, color = logInk }: { name: keyof typeof symbols; size?: number; color?: string }) {
  return <Svg accessible={false} width={size} height={size} viewBox="0 0 24 24">
    <Path d={symbols[name]} fill="none" stroke={color} strokeWidth={name === 'more' ? 2.8 : 1.5} strokeLinejoin="round" strokeLinecap="round" />
  </Svg>;
}

export function ProLabel() {
  return <View style={s.pro}><ThemedText allowFontScaling={false} style={s.proText}>PRO</ThemedText></View>;
}

export function LogProgress({ fraction, color = logAccent }: { fraction: number; color?: string }) {
  return <View style={s.track}><View style={[s.fill, { backgroundColor: color, width: `${Math.min(100, Math.max(0, fraction * 100))}%` }]} /></View>;
}

export function LibraryReadingSummary({ books, period, cursor, isPro, onOpen, hidePageBadges, onToggleBadges }: {
  books: Book[]; period: ReadingPeriod; cursor: Date; isPro: boolean; onOpen: () => void; hidePageBadges: boolean; onToggleBadges: () => void;
}) {
  const { t, locale } = useTranslation();
  const yearly = period === 'Yearly';
  const key = getLocalDateKey(cursor).slice(0, yearly ? 4 : 7);
  const label = yearly ? key : cursor.toLocaleDateString(locale, { month: 'long' });
  const total = readingTotals(books, key);
  const year = cursor.getFullYear(), month = cursor.getMonth();
  const length = yearly ? (new Date(year, 1, 29).getMonth() === 1 ? 366 : 365) : new Date(year, month + 1, 0).getDate();
  return <View style={s.summary}>
    <Pressable onPress={onOpen} accessibilityRole="button" style={s.openSummary}>
    <ReadingIcon name="books" size={25} color={logInk} />
    <View style={s.column}>
      <ThemedText allowFontScaling={false} style={s.caption} numberOfLines={1} adjustsFontSizeToFit>{t('library.log.period', { period: label }).toLocaleUpperCase(locale)}</ThemedText>
      <ThemedText allowFontScaling={false} style={s.small} numberOfLines={2}>{isPro
        ? t('goalDetail.reading.pagesRead', { pages: total.pages }) + ' · ' + t('library.log.days', { days: total.days })
        : t('library.log.locked')}</ThemedText>
      <LogProgress fraction={isPro ? total.days / length : 0} />
    </View>
    {!isPro && (
      <View style={s.button}>
        <ReadingIcon name="calendar" size={14} />
        <ThemedText allowFontScaling={false} style={s.label}>{t('library.log.title')}</ThemedText>
        <ProLabel />
      </View>
    )}
    </Pressable>
    {isPro && <Pressable onPress={onToggleBadges} accessibilityRole="button"
      accessibilityLabel={t(hidePageBadges ? 'library.showPageBadges' : 'library.hidePageBadges')} style={s.badgeToggle}>
      <Svg accessible={false} width={26} height={26} viewBox="0 0 26 26">
        <Path d="M11 6V3q0-1 1-1h11q1 0 1 1v12q0 1-1 1h-7 M3 8h10q1 0 1 1v11q0 1-1 1H3q-1 0-1-1V9q0-1 1-1Z"
          fill="none" stroke={hidePageBadges ? '#77746D' : logInk} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
        {!hidePageBadges && <Path d="M3 24h10 M17 19h6" stroke={logAccent} strokeWidth={2.4} strokeLinecap="round" />}
      </Svg>
    </Pressable>}
  </View>;
}

const s = StyleSheet.create({
  badgeToggle: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  openSummary: { flex: 1, flexDirection: 'row', gap: 8, alignItems: 'center' },
  summary: { marginHorizontal: 12, marginTop: 8, marginBottom: 2, minHeight: 60, borderWidth: 1, borderColor: logInk, borderRadius: 13, paddingVertical: 8, paddingHorizontal: 10, flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: 'rgba(235,229,221,0.22)' },
  column: { flex: 1, minWidth: 0, gap: 2, paddingLeft: 8, borderLeftWidth: 1, borderColor: logInk },
  caption: { fontSize: 14, lineHeight: 17, letterSpacing: 0.8, color: logInk },
  small: { fontSize: 13, lineHeight: 16, color: logInk },
  track: { height: 5, borderRadius: 4, backgroundColor: 'rgba(36,32,29,0.26)', overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4 },
  button: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 18, borderWidth: 1, borderColor: logInk, paddingHorizontal: 7, paddingVertical: 5 },
  label: { fontSize: 14, lineHeight: 17, color: logInk },
  pro: { borderRadius: 8, backgroundColor: '#24201D', paddingHorizontal: 5, paddingVertical: 1 },
  proText: { fontSize: 10, lineHeight: 13, fontWeight: '700', color: '#FFFFFF', letterSpacing: 0.4 },
});
