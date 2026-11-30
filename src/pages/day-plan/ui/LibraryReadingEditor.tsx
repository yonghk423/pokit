import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppAlert } from '@shared/lib/app-alert';
import { AppModal } from '@shared/ui/app-modal';
import { ThemedTextInput } from '@shared/ui/themed-text-input';
import { ThemedText } from '@shared/ui/themed-text';
import { useTranslation } from '@shared/lib/i18n';
import type { Book } from '@entities/day-plan/lib/libraryBooks';
import { changeReadingDay, currentBookPage, precedingPage, readingRecord } from '@entities/day-plan/lib/libraryReadingLog';
import { pagesToReadFromLog } from '@entities/day-plan/lib/readingPageLog';
import { logInk, logLine } from './LibraryReadingSummary';

export type UpdateLibraryBook = (change: (current: Book) => Book) => void;

function PageField({ label, value, onChange }: { label: string; value: string; onChange: (text: string) => void }) {
  return <View style={s.field}>
    <ThemedText allowFontScaling={false} style={s.label}>{label}</ThemedText>
    <ThemedTextInput allowFontScaling={false} accessibilityLabel={label} keyboardType="number-pad" maxLength={7} value={value}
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
  const [start, setStart] = useState(String(log?.startPage ?? precedingPage(book, date)));
  const [read, setRead] = useState(log ? String(pagesToReadFromLog(log)) : '');
  const [memo, setMemo] = useState(log?.memo ?? '');
  const [status, setStatus] = useState(record.status);
  const [total, setTotal] = useState(String(book.totalPages ?? ''));
  const end = Number(start) + Number(read);
  const draftLog = { startPage: Number(start), targetPage: end, memo: memo.trim() };
  const overLimit = mode === 'day' && book.totalPages != null
    && (end > book.totalPages || currentBookPage(changeReadingDay(book, date, draftLog)) > Math.max(book.totalPages, currentBookPage(book)));
  const tooShort = mode === 'book' && total !== '' && (Number(total) < currentBookPage(book) || Number(total) < 1);
  const invalidPage = (mode === 'day' ? [start, read] : [total]).some(value => !/^\d*$/.test(value));
  const disabled = invalidPage || overLimit || tooShort || (mode === 'day' && (!start || Number(read) === 0 && !memo.trim()));

  function commit() {
    if (disabled) return;
    onUpdate(current => mode === 'day'
      ? changeReadingDay(current, date, draftLog)
      : { ...current, totalPages: total ? Number(total) : undefined, reading: { ...readingRecord(current), status, statusBeforeProgress: status === record.status ? record.statusBeforeProgress : undefined } });
    onClose();
  }

  return <AppModal visible transparent animationType="fade" onRequestClose={onClose}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={s.overlay}>
      <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel={t('common.cancel')} onPress={onClose} />
      <ScrollView style={s.sheet} contentContainerStyle={[s.body, { paddingBottom: Math.max(18, insets.bottom) }]} keyboardShouldPersistTaps="handled" bounces={false}>
        <ThemedText allowFontScaling={false} style={s.title}>{mode === 'day' ? date : t('library.log.options')}</ThemedText>
        {mode === 'day' ? <>
          <View style={s.row}>
            <PageField label={t('goalDetail.reading.start')} value={start} onChange={setStart} />
            <PageField label={t('library.log.read')} value={read} onChange={setRead} />
            <View style={s.field}><ThemedText allowFontScaling={false} style={s.label}>{t('library.log.end')}</ThemedText><ThemedText allowFontScaling={false} style={s.input}>{invalidPage ? '—' : end + 'P'}</ThemedText></View>
          </View>
          <ThemedTextInput allowFontScaling={false} accessibilityLabel={t('goalDetail.reading.memo')} placeholder={t('library.log.note')} placeholderTextColor="#716D63"
            multiline maxLength={240} value={memo} onChangeText={setMemo} style={[s.input, s.memo]} />
        </> : <>
          <View style={s.row}>{(['want','reading','done'] as const).map(option =>
            <Pressable key={option} accessibilityRole="button" accessibilityState={{ selected: status === option }} onPress={() => setStatus(option)} style={[s.option, status === option && s.active]}>
              <ThemedText allowFontScaling={false} style={s.label}>{t(`goalDetail.reading.status.${option}`)}</ThemedText>
            </Pressable>)}</View>
          <PageField label={t('goalDetail.reading.totalPages')} value={total} onChange={setTotal} />
        </>}
        {(invalidPage || overLimit || tooShort) && <ThemedText allowFontScaling={false} style={s.error}>{t(invalidPage ? 'library.log.invalidPage' : overLimit ? 'library.log.pageLimit' : 'library.log.minTotal')}</ThemedText>}
        <View style={s.actions}>
          {mode === 'day' && log && <Pressable accessibilityRole="button" style={s.delete} onPress={() => AppAlert.alert(t('library.log.deleteDay'), undefined, [
            { text: t('common.cancel'), style: 'cancel' },
            { text: t('common.delete'), style: 'destructive', onPress: () => { onUpdate(current => changeReadingDay(current, date, null)); onClose(); } },
          ])}><ThemedText allowFontScaling={false} style={s.error}>{t('common.delete')}</ThemedText></Pressable>}
          <Pressable accessibilityRole="button" style={s.option} onPress={onClose}><ThemedText allowFontScaling={false} style={s.label}>{t('common.cancel')}</ThemedText></Pressable>
          <Pressable accessibilityRole="button" disabled={disabled} style={[s.option, s.active, disabled && s.disabled]} onPress={commit}><ThemedText allowFontScaling={false} style={s.label}>{t('common.save')}</ThemedText></Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  </AppModal>;
}

const s = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(42,42,35,0.28)' },
  sheet: { flexGrow: 0, maxHeight: '88%', backgroundColor: '#F8F6F1', borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  body: { padding: 20, gap: 14, alignSelf: 'center', width: '100%', maxWidth: 580 },
  title: { fontSize: 21, color: logInk },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' }, field: { flex: 1, minWidth: 64, gap: 4 },
  label: { color: logInk, fontSize: 14, lineHeight: 20 },
  input: { minHeight: 44, padding: 10, borderWidth: 1, borderColor: logLine, borderRadius: 8, color: logInk, fontSize: 17 },
  memo: { minHeight: 72, textAlignVertical: 'top' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 8 },
  option: { minHeight: 44, paddingHorizontal: 12, borderRadius: 10, justifyContent: 'center' }, active: { backgroundColor: '#D9E9DA' },
  disabled: { opacity: 0.4 }, delete: { marginRight: 'auto', minHeight: 44, justifyContent: 'center' }, error: { color: '#93473D', fontSize: 14 },
});
