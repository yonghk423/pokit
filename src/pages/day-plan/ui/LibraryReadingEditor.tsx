import { useMemo, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppAlert } from '@shared/lib/app-alert';
import { AppModal } from '@shared/ui/app-modal';
import { ThemedTextInput } from '@shared/ui/themed-text-input';
import { ThemedText } from '@shared/ui/themed-text';
import { useTranslation } from '@shared/lib/i18n';
import type { Book } from '@entities/day-plan/lib/libraryBooks';
import { changeBookOptions, changeReadingDay, currentBookPage, precedingPage, readingRecord } from '@entities/day-plan/lib/libraryReadingLog';
import { pagesToReadFromLog } from '@entities/day-plan/lib/readingPageLog';
import { logInk, logLine } from './LibraryReadingSummary';
import { LibraryPaper, MarkerStroke } from './LibraryPaper';
import { ReviewPaperButton } from './LibraryReviewPaper';

export type UpdateLibraryBook = (change: (current: Book) => Book) => void;

function PageField({ label, value, onChange }: { label: string; value: string; onChange: (text: string) => void }) {
  return <View style={s.field}>
    <ThemedText allowFontScaling={false} style={s.label}>{label}</ThemedText>
    <ThemedTextInput allowFontScaling={false} accessibilityLabel={label} keyboardType="number-pad" selectTextOnFocus maxLength={7} value={value}
      onChangeText={onChange} style={s.input} />
  </View>;
}

export function LibraryReadingEditor({ book, date, mode, onUpdate, onClose }: {
  book: Book; date: string; mode: 'day' | 'book'; onUpdate: UpdateLibraryBook; onClose: () => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const record = readingRecord(book);
  const log = record.days[date];
  const prior = precedingPage(book, date);
  const initialStart = String(log && pagesToReadFromLog(log) ? log.startPage : prior);
  const initialRead = log ? String(pagesToReadFromLog(log)) : '';
  const [start, setStart] = useState(initialStart);
  const [read, setRead] = useState(initialRead);
  const [memo, setMemo] = useState(log?.memo ?? '');
  const [pickedStatus, setStatus] = useState<typeof record.status>();
  const [editedTotal, setTotal] = useState<string>();
  const total = editedTotal ?? String(book.totalPages ?? '');
  const totalPages = total ? Number(total) : undefined;
  const status = pickedStatus ?? (mode === 'book' && editedTotal != null
    ? changeBookOptions(book, totalPages).reading?.status : undefined) ?? record.status;
  const memoOnly = Number(read) === 0;
  const startPage = memoOnly ? prior : Number(start);
  const end = startPage + Number(read);
  const invalidPage = (mode === 'day' ? [start, read] : [total]).some(value => !/^\d*$/.test(value));
  const overLimit = mode === 'day' && book.totalPages != null && end > book.totalPages;
  const preview = useMemo(() => {
    if (mode !== 'day' || invalidPage || overLimit) return null;
    return changeReadingDay(book, date, { startPage, targetPage: end });
  }, [book, date, end, startPage, mode, invalidPage, overLimit]);
  const laterOverLimit = preview && book.totalPages != null
    && currentBookPage(preview) > Math.max(book.totalPages, currentBookPage(book));
  const shiftsLater = preview && Object.keys(record.days).some(key => key > date && preview.reading?.days[key] !== record.days[key]);
  const tooShort = mode === 'book' && total !== '' && Number(total) < Math.max(1, currentBookPage(book));
  const error = invalidPage ? 'library.log.invalidPage' : overLimit ? 'library.log.pageLimit'
    : laterOverLimit ? 'library.log.laterLimit' : tooShort ? 'library.log.minTotal' : null;
  const disabled = !!error || (mode === 'day' && (memoOnly ? !memo.trim() : !start));

  function cancel() {
    const dirty = mode === 'day'
      ? start !== initialStart || read !== initialRead || memo !== (log?.memo ?? '')
      : status !== record.status || total !== String(book.totalPages ?? '');
    if (!dirty) return onClose();
    Keyboard.dismiss();
    AppAlert.alert(t('library.log.discardPrompt'), undefined, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('library.log.discard'), style: 'destructive', onPress: onClose },
    ]);
  }

  function commit() {
    if (disabled) return;
    onUpdate(current => mode === 'day'
      ? changeReadingDay(current, date, { startPage, targetPage: end, memo: memo.trim() })
      : changeBookOptions(current, totalPages, pickedStatus));
    onClose();
  }

  return <AppModal visible transparent animationType="fade" onRequestClose={cancel}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={s.overlay}>
      <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel={t('common.cancel')} onPress={cancel} />
      <ScrollView style={s.sheet} contentContainerStyle={[s.body, { paddingBottom: Math.max(18, insets.bottom) }]} keyboardShouldPersistTaps="handled" bounces={false}>
        <LibraryPaper />
        <View style={s.heading}>
          <MarkerStroke />
          <ThemedText allowFontScaling={false} style={s.title}>{mode === 'day' ? date : t('library.log.options')}</ThemedText>
        </View>
        {mode === 'day' ? <>
          <View style={s.row}>
            <PageField label={t('goalDetail.reading.start')} value={start} onChange={setStart} />
            <PageField label={t('library.log.read')} value={read} onChange={setRead} />
            <View style={s.field}><ThemedText allowFontScaling={false} style={s.label}>{t('library.log.end')}</ThemedText><ThemedText allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={s.input}>{invalidPage || !start || (memoOnly && Number(start) !== prior) ? '—' : end + 'P'}</ThemedText></View>
          </View>
          {!error && <ThemedText style={s.help}>{t(shiftsLater ? 'library.log.shiftHint' : memoOnly && memo.trim() ? 'library.log.memoOnly' : 'library.log.pageHint')}</ThemedText>}
          <ThemedTextInput allowFontScaling={false} accessibilityLabel={t('goalDetail.reading.memo')} placeholder={t('library.log.note')} placeholderTextColor="#716D63"
            multiline maxLength={240} value={memo} onChangeText={setMemo} style={[s.input, s.memo]} />
        </> : <>
          <View style={s.row}>{(['want','reading','done'] as const).map(option =>
            <Pressable key={option} accessibilityRole="button" accessibilityState={{ selected: status === option }} onPress={() => setStatus(option)} style={[s.option, status === option && s.active]}>
              <ThemedText allowFontScaling={false} style={s.label}>{t(`goalDetail.reading.status.${option}`)}</ThemedText>
            </Pressable>)}</View>
          <PageField label={t('goalDetail.reading.totalPages')} value={total} onChange={setTotal} />
        </>}
        {error && <ThemedText accessibilityLiveRegion="polite" style={s.error}>{t(error)}</ThemedText>}
        <View style={s.actions}>
          {mode === 'day' && log && <Pressable accessibilityRole="button" accessibilityLabel={t('common.delete')} style={s.delete} onPress={() => AppAlert.alert(t('library.log.deleteDay'), undefined, [
            { text: t('common.cancel'), style: 'cancel' },
            { text: t('common.delete'), style: 'destructive', onPress: () => { onUpdate(current => changeReadingDay(current, date, null)); onClose(); } },
          ])}><ThemedText allowFontScaling={false} style={s.error}>{t('common.delete')}</ThemedText></Pressable>}
          <ReviewPaperButton variant="cancel" label={t('common.cancel')} onPress={cancel} />
          <ReviewPaperButton variant="save" label={t('common.save')} disabled={disabled} onPress={commit} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  </AppModal>;
}

const s = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(42,42,35,0.28)' },
  sheet: { flexGrow: 0, maxHeight: '88%', width: '100%', maxWidth: 580, alignSelf: 'center', backgroundColor: '#FFFCF5', borderRadius: 5 },
  body: { padding: 20, gap: 14, isolation: 'isolate', backgroundColor: '#FFFEFC' },
  heading: { alignSelf: 'flex-start' },
  title: { fontSize: 21, color: logInk },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' }, field: { flex: 1, minWidth: 64, gap: 4 },
  label: { color: logInk, fontSize: 14, lineHeight: 20 },
  help: { color: '#635C50', fontSize: 13, lineHeight: 18 },
  input: { minHeight: 44, padding: 10, backgroundColor: 'rgba(255,255,255,0.5)', borderBottomWidth: 1, borderColor: logLine, color: logInk, fontSize: 17 },
  memo: { minHeight: 80, textAlignVertical: 'top', borderLeftWidth: 1, borderLeftColor: '#DCA49A' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', gap: 8 },
  option: { minHeight: 44, paddingHorizontal: 12, borderRadius: 3, justifyContent: 'center' }, active: { backgroundColor: '#D0E8D5' },
  delete: { marginRight: 'auto', minHeight: 44, justifyContent: 'center' }, error: { color: '#93473D', fontSize: 14 },
});
