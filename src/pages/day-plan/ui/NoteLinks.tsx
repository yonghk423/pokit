import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { ActivityIndicator, Keyboard, Linking, Platform, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOut, LinearTransition, ReduceMotion } from 'react-native-reanimated';
import { EditorPaperFrame, editorPaper } from '@shared/ui/editor-paper';
import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import Svg, { Path } from 'react-native-svg';
import { AppAlert } from '@shared/lib/app-alert';
import { useMeasuredAccordion } from '@shared/lib/hooks/useMeasuredAccordion';
import { useTranslation } from '@shared/lib/i18n';
import { ThemedText } from '@shared/ui/themed-text';
import { ThemedTextInput } from '@shared/ui/themed-text-input';
import { fetchLinkPreview } from '../lib/noteLinkPreview';
import type { CalendarNoteStyle } from '../model/calendarNoteStyle';
import { readIndependentNotes, saveIndependentNotes } from '../model/calendarNotes';
import { addressFromPaste, normalizedLink, webAddress, youtubeThumbnailURL, type NoteLink } from '../model/noteLinks';

const copy = {
  ko: { url: '웹 주소 붙여넣기', add: '추가', save: '저장', edit: '링크 편집', memo: '이 링크에 대한 메모', memoLabel: '링크 메모', empty: '이 노트에 다시 보고 싶은 웹페이지를 모아보세요.', invalid: 'http:// 또는 https://로 시작하는 주소를 입력해 주세요.', duplicate: '이미 이 노트에 저장한 링크예요.', remove: '이 링크를 삭제할까요?', error: '링크를 열 수 없어요.', loading: '미리보기 불러오는 중', refresh: '미리보기 새로고침' },
  en: { url: 'Paste a web address', add: 'Add', save: 'Save', edit: 'Edit link', memo: 'A note about this link', memoLabel: 'Link memo', empty: 'Save pages you want to revisit in this note.', invalid: 'Enter a URL starting with http:// or https://.', duplicate: 'This link is already in this note.', remove: 'Delete this link?', error: 'Could not open the link.', loading: 'Loading preview', refresh: 'Refresh preview' },
  ja: { url: 'URLを貼り付け', add: '追加', save: '保存', edit: 'リンクを編集', memo: 'リンクのメモ', memoLabel: 'リンクメモ', empty: 'あとで読みたいページをこのノートに保存しましょう。', invalid: 'http:// または https:// で始まるURLを入力してください。', duplicate: 'すでにこのノートに保存されています。', remove: 'リンクを削除しますか？', error: 'リンクを開けません。', loading: '読み込み中', refresh: 'プレビューを更新' },
  zh: { url: '貼上網址', add: '新增', save: '儲存', edit: '編輯連結', memo: '連結備註', memoLabel: '連結備註', empty: '將想再看的網頁存到這篇筆記。', invalid: '請輸入以 http:// 或 https:// 開頭的網址。', duplicate: '這篇筆記已有此連結。', remove: '要刪除此連結嗎？', error: '無法開啟連結。', loading: '載入預覽中', refresh: '重新載入預覽' },
};

type Props = {
  noteId: string;
  links: NoteLink[];
  theme: CalendarNoteStyle;
  bottomInset: number;
  scroll: RefObject<ScrollView | null>;
  onFocus: () => void;
};

function Thumbnail({ image, fallback, ink, loading, label }: {
  image?: string; fallback?: string; ink: string; loading: boolean; label: string;
}) {
  const [failed, setFailed] = useState<string[]>([]);
  const uri = [image, fallback].find(source => source && !failed.includes(source));
  if (uri) {
    return <Image source={{ uri }} contentFit="cover" cachePolicy="memory-disk" accessible={false}
      transition={160} style={StyleSheet.absoluteFill} onError={() => setFailed(previous => [...previous, uri])} />;
  }
  if (loading) return <ActivityIndicator color={ink} accessibilityLabel={label} />;
  return <Svg width={28} height={28} viewBox="0 0 24 24" accessible={false}>
    <Path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"
      fill="none" stroke={ink} strokeWidth={1.5} strokeLinecap="round" />
  </Svg>;
}

// Merge with current storage even when a network response finishes after an edit.
function changeLinks(id: string, transform: (items: NoteLink[]) => NoteLink[], previewOnly = false) {
  const notes = readIndependentNotes();
  const note = notes.find(n => n.id === id);
  if (!note && previewOnly) return;
  const current = note?.links ?? [];
  const next = transform(current);
  if (next === current) return;
  const entry = { ...note, id, text: note?.text ?? '', links: next, updatedAt: previewOnly && note ? note.updatedAt : Date.now() };
  saveIndependentNotes(note ? notes.map(n => n.id === id ? entry : n) : [entry, ...notes]);
}

function LinkEditorPanel({ open, children }: { open: boolean; children: ReactNode }) {
  const { mounted, panelStyle, onContentLayout } = useMeasuredAccordion(open, 0);
  const closingContent = useRef<ReactNode>(null);
  useLayoutEffect(() => {
    if (open) closingContent.current = children;
    else if (!mounted) closingContent.current = null;
  }, [children, mounted, open]);

  if (!mounted) return null;
  return (
    <Animated.View style={panelStyle} pointerEvents={open ? 'auto' : 'none'}
      accessibilityElementsHidden={!open} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}>
      <View style={s.editor} onLayout={event => onContentLayout(event.nativeEvent.layout.height)}>
        {open ? children : closingContent.current}
      </View>
    </Animated.View>
  );
}

export function NoteLinks({ noteId, links, theme, bottomInset, scroll, onFocus }: Props) {
  const { locale, t } = useTranslation();
  const labels = copy[locale === 'ko' || locale === 'ja' ? locale : locale.startsWith('zh') ? 'zh' : 'en'];
  const [address, setAddress] = useState('');
  const [memo, setMemo] = useState('');
  const [editing, setEditing] = useState<string>();
  const [error, setError] = useState('');
  const sharing = useRef(false);
  const { ink: color, rule: borderColor } = theme;
  const motion = useMemo(() => ({
    entering: FadeInDown.duration(190).withInitialValues({ transform: [{ translateY: 6 }] }).reduceMotion(ReduceMotion.System),
    exiting: FadeOut.duration(120).reduceMotion(ReduceMotion.System),
    layout: LinearTransition.duration(210).reduceMotion(ReduceMotion.System),
  }), []);
  const pending = links.find(link => !link.preview)?.url;
  useEffect(() => {
    if (!pending) return;
    const controller = new AbortController();
    void fetchLinkPreview(pending, controller.signal).then(preview => {
      if (controller.signal.aborted) return;
      changeLinks(noteId, current => current.map(link =>
        link.url === pending && !link.preview ? { ...link, preview } : link), true);
    });
    return () => controller.abort();
  }, [pending, noteId]);

  const shareLink = async (url: string) => {
    if (sharing.current) return;
    sharing.current = true;
    try {
      Keyboard.dismiss();
      await Share.share(Platform.OS === 'android' ? { message: url } : { url });
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      AppAlert.alert(t('settings.shareApp.failedTitle'), t('settings.shareApp.failedBody'));
    } finally {
      sharing.current = false;
    }
  };
  const reset = () => {
    Keyboard.dismiss();
    setAddress('');
    setMemo('');
    setEditing(undefined);
    setError('');
  };
  const save = () => {
    const url = normalizedLink(address);
    if (!url) return setError(labels.invalid);
    if (links.some(link => link.url === url && link.url !== editing)) return setError(labels.duplicate);
    changeLinks(noteId, current => {
      if (!editing) return [{ url, memo: memo.trim() }, ...current];
      return current.map(link => link.url !== editing ? link :
        { ...(url === editing ? link : {}), url, memo: memo.trim() });
    });
    reset();
  };
  const remove = () => AppAlert.alert(labels.remove, editing, [
    { text: t('common.cancel'), style: 'cancel' },
    { text: t('common.delete'), style: 'destructive', onPress: () => {
      changeLinks(noteId, current => current.filter(link => link.url !== editing));
      reset();
    } },
  ], { appearance: 'sketch' });
  const edit = (link: NoteLink) => {
    if (editing === link.url) return reset();
    setEditing(link.url);
    setAddress(link.url);
    setMemo(link.memo ?? '');
    setError('');
  };
  const saveButton = (
    <Pressable testID="note-link-save" accessibilityRole="button" onPress={save} style={({ pressed }) => [editorPaper.footerButton, pressed && s.pressed]}>
      <EditorPaperFrame ink="#29483E" paper="#D2EDDF" />
      <ThemedText style={[editorPaper.footerLabel, editorPaper.saveLabel]}>{labels.save}</ThemedText>
    </Pressable>
  );
  const renderFields = (inline: boolean) => {
    const inactive = !inline && !!editing;
    return <View>
      <View style={[s.row, { borderColor, borderBottomWidth: 1, paddingBottom: 6 }]}>
        <ThemedTextInput testID={inactive ? undefined : 'note-link-url'} editable={!inactive}
          value={inactive ? '' : address} onChangeText={text => {
          setAddress(text.length > address.length + 1 ? addressFromPaste(text) : text);
          setError('');
        }}
          style={[s.input, { color }]} placeholder={labels.url} placeholderTextColor={color + '99'} accessibilityLabel={labels.url}
          autoCapitalize="none" autoCorrect={false} keyboardType="url" returnKeyType="done" onSubmitEditing={save} onFocus={onFocus} />
        {!inline && (
          <Pressable testID={inactive ? undefined : 'note-link-save'} accessibilityRole="button" accessibilityLabel={labels.add}
            accessibilityState={{ disabled: inactive }} disabled={inactive} onPress={save}
            style={({ pressed }) => [s.add, inactive && s.inactive, pressed && s.pressed]}>
            <ThemedText style={{ fontSize: 16, color, fontWeight: '600' }}>＋ {labels.add}</ThemedText>
          </Pressable>
        )}
      </View>
      {!inactive && !!error && <ThemedText accessibilityRole="alert" style={{ color, paddingTop: 6, fontSize: 14 }}>{error}</ThemedText>}
      {!inactive && (!!address || inline) && <View style={s.row}>
        <ThemedTextInput testID="note-link-memo" style={{ flex: 1, color, minHeight: 44, fontSize: 15 }}
        onFocus={onFocus} value={memo} onChangeText={setMemo} placeholder={labels.memo} accessibilityLabel={labels.memo}
        placeholderTextColor={color + '99'} onSubmitEditing={save} returnKeyType="done" />
      </View>}
    </View>;
  };
  return <ScrollView ref={scroll} nestedScrollEnabled keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
    contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: Math.max(bottomInset, 32), paddingTop: 12, gap: 14 }}>
    {renderFields(false)}
    {!links.length && !address && <Animated.View {...motion}><ThemedText style={{ color, opacity: .65, fontSize: 15, textAlign: 'center', paddingVertical: 20 }}>{labels.empty}</ThemedText></Animated.View>}
    {links.map(link => {
      const { url, preview } = link;
      const address = webAddress(url);
      const title = preview?.title || link.sharedTitle || address?.hostname || url;
      const thumbnail = youtubeThumbnailURL(address);
      return <View key={url}>
        <View style={[s.card, { borderColor }]}>
          <View style={s.previewRow}>
            <Pressable accessibilityRole="link" accessibilityLabel={[title, preview?.description, url].filter(Boolean).join(', ')}
              onPress={() => { if (address) void Linking.openURL(url).catch(() => AppAlert.alert(labels.error)); }}
              style={({ pressed }) => ({ flex: 1, flexDirection: 'row', opacity: pressed ? .6 : 1 })}>
              <View style={[s.thumbnail, { backgroundColor: borderColor }]}>
                <Thumbnail key={preview?.image} image={thumbnail ?? preview?.image} fallback={preview?.image}
                  ink={color} loading={pending === url} label={labels.loading} />
              </View>
              <View style={s.info}>
                <ThemedText numberOfLines={2} style={{ color, fontSize: 16, lineHeight: 20, fontWeight: '600' }}>{title}</ThemedText>
                {!!preview?.description && <ThemedText numberOfLines={2} style={{ color, fontSize: 14, lineHeight: 17, opacity: .83 }}>{preview.description}</ThemedText>}
                <View style={s.addressRow}>
                  <ThemedText numberOfLines={1} style={{ color, fontSize: 12, lineHeight: 16, opacity: .65 }}>{url}</ThemedText>
                </View>
              </View>
            </Pressable>
            <View style={s.cardActions}>
              {address && (
                <Pressable accessibilityRole="button" accessibilityLabel={t('library.share') + ' · ' + title}
                  onPress={() => shareLink(url)} style={({ pressed }) => [s.cardButton, pressed && s.pressed]}>
                  <SymbolView name={{ ios: 'square.and.arrow.up', android: 'share', web: 'share' }}
                    size={19} weight="regular" tintColor={color} accessible={false} />
                </Pressable>
              )}
              <Pressable accessibilityRole="button" accessibilityLabel={labels.edit + ' · ' + title} onPress={() => edit(link)}
                accessibilityState={{ expanded: editing === url }} style={({ pressed }) => [s.cardButton, pressed && s.pressed]}>
                <ThemedText style={{ color, fontSize: 14 }}>•••</ThemedText>
              </Pressable>
            </View>
          </View>
          {!!link.memo && (
            <View style={[s.memo, { borderColor }]}>
              <ThemedText style={{ color, opacity: .7, fontSize: 12 }}>{labels.memoLabel}</ThemedText>
              <ThemedText style={{ color, fontSize: 15 }}>{link.memo}</ThemedText>
            </View>
          )}
        </View>
        <LinkEditorPanel open={editing === url}>
          {editing === url && <>
            {renderFields(true)}
            <View testID="note-link-actions" style={s.actions}>
              <Pressable style={({ pressed }) => [editorPaper.footerButton, pressed && s.pressed]} accessibilityRole="button" onPress={() => {
                changeLinks(noteId, current => current.map(link => link.url === editing ? { ...link, preview: undefined } : link), true);
              }}>
                <EditorPaperFrame ink={color} />
                <ThemedText style={[editorPaper.footerLabel, { color }]}>{labels.refresh}</ThemedText>
              </Pressable>
              <View style={s.editButtons}>
                <Pressable testID="note-link-delete" style={({ pressed }) => [editorPaper.footerButton, pressed && s.pressed]} accessibilityRole="button" onPress={remove}>
                  <EditorPaperFrame ink="#983D35" paper="#F9E7E2" />
                  <ThemedText style={[editorPaper.footerLabel, { color: '#983D35' }]}>{t('common.delete')}</ThemedText>
                </Pressable>
                <Pressable style={({ pressed }) => [editorPaper.footerButton, pressed && s.pressed]} accessibilityRole="button" onPress={reset}>
                  <EditorPaperFrame ink={color} />
                  <ThemedText style={[editorPaper.footerLabel, { color }]}>{t('common.cancel')}</ThemedText>
                </Pressable>
                {saveButton}
              </View>
            </View>
          </>}
        </LinkEditorPanel>
      </View>;
    })}
  </ScrollView>;
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  editButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center', justifyContent: 'flex-end', maxWidth: '100%' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', marginTop: 8, paddingBottom: 4, gap: 6 },
  editor: { position: 'absolute', top: 0, left: 0, right: 0, paddingTop: 8 },
  add: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  inactive: { opacity: .45 },
  input: { flex: 1, minHeight: 44, fontSize: 16 },
  pressed: { opacity: .58, transform: [{ scale: .97 }] },
  card: { borderRadius: 12, borderWidth: 1, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.38)' },
  previewRow: { flexDirection: 'row' },
  memo: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12, paddingVertical: 8, gap: 2 },
  thumbnail: { width: '28%', minHeight: 96, justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  info: { flex: 1, paddingHorizontal: 12, paddingTop: 11, gap: 4 },
  addressRow: { flexGrow: 1, minHeight: 44, paddingRight: 76, justifyContent: 'center' },
  cardActions: { position: 'absolute', right: 0, bottom: 0, flexDirection: 'row' },
  cardButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
