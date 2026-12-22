import { CalendarPencilCheckbox } from '@shared/ui/calendar-pencil-checkbox/CalendarPencilCheckbox';
import { useEffect, useRef, useState } from 'react';
import { contrastingForeground } from '@shared/lib/colorMath';
import { translateUiText } from '@shared/lib/i18n/lib/translateUiText';
import { CalendarNoteCopyButton } from './CalendarNoteCopyButton';
import { AppAlert } from '@shared/lib/app-alert';
import { Keyboard, Pressable, ScrollView, View, StyleSheet } from 'react-native';
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { ThemedText } from '@shared/ui/themed-text';
import { useTranslation } from '@shared/lib/i18n';
import { useAppFontSizeScale, useEffectiveAppFontId } from '@shared/lib/ui-font';
import { selectIsPro, useSubscriptionStore } from '@features/subscriptions/model/subscriptionStore';
import { getPostItInkColorPreset } from '@shared/lib/storage/postItInkColorStorage';
import { HanddrawnControl } from '@shared/ui/icon-symbol/handdrawnControls';
import { DiaryNoteColorPalette } from './DiaryNoteColorPalette';
import { usePremiumPackPaywall } from './usePremiumPackPaywall';
import { HeroInlineNote, type HeroInlineNoteHandle } from './HeroInlineNote';
import { noteSources, rememberIllustration } from '../model/noteIllustrations';
import { NoteIllustrationPicker } from './NoteIllustrationPicker';
import { RecentNoteIllustration } from './NoteIllustration';
import { calendarNoteStyle } from '../model/calendarNoteStyle';
import { NoteLinks } from './NoteLinks';
import { CalendarPanelGuide, useCalendarPanelGuide } from './CalendarPanelGuide';
import { noteLabel, subscribeToNotes, readIndependentNotes, saveIndependentNotes, type CalendarNote, type CalendarTodo } from '../model/calendarNotes';

const TODO_ROW_ENTER = FadeInDown.duration(200).withInitialValues({ opacity: 0, transform: [{ translateY: 6 }] }).reduceMotion(ReduceMotion.System);

// Called only by edit/press handlers, never while rendering.
const eventTimestamp = () => Date.now();
const newNoteId = () => `note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const newTaskId = () => `todo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const newTask = (): CalendarTodo => ({ id: newTaskId(), text: '', completed: false });
type ColorField = 'inkHex' | 'backgroundHex';

const copy = {
  ko: { deleteNote: '이 노트를 삭제할까요?', taskHint: '어떤 일을 해야 하나요?', hint: '기억하고 싶은 생각을 자유롭게 적어보세요.', add: '새 노트', list: '목록', back: '노트로 돌아가기', top: '맨 위로', done: '완료', empty: '아직 노트가 없어요. 새 노트를 써보세요.', untitled: '새 노트' },
  en: { deleteNote: 'Delete this note?', taskHint: 'What needs to be done?', hint: 'Write down anything you want to remember.', add: 'New note', list: 'List', back: 'Back to note', top: 'Back to top', done: 'Done', empty: 'No notes yet. Start a new note.', untitled: 'New note' },
  ja: { deleteNote: 'このノートを削除しますか？', taskHint: '何をする予定ですか？', hint: '覚えておきたいことを自由に書いてみましょう。', add: '新しいノート', list: '一覧', back: 'ノートに戻る', top: '一番上へ', done: '完了', empty: 'ノートはまだありません。新しく書いてみましょう。', untitled: '新しいノート' },
  zh: { deleteNote: '要刪除這篇筆記嗎？', taskHint: '有什麼待辦事項？', hint: '自由寫下想記住的事。', add: '新增筆記', list: '列表', back: '返回筆記', top: '回到頂部', done: '完成', empty: '還沒有筆記，開始寫一篇吧。', untitled: '新筆記' },
};

export function HeroCalendarNote({ design, height, bottomInset = 0, keyboardVisible = false, onFocus, active = false }: {
  design: string; height: number; bottomInset?: number; keyboardVisible?: boolean; onFocus: () => void; active?: boolean;
}) {
  const { locale, t } = useTranslation();
  const paywall = usePremiumPackPaywall();
  const [picker, setPicker] = useState<ColorField | null>(null);
  const [iconsOpen, setIconsOpen] = useState(false);
  const richInput = useRef<HeroInlineNoteHandle>(null);
  const colorLabel = locale === 'ko' ? '글자 색' : t('dayPlan.routineInkColorLabel');
  const backgroundLabel = translateUiText('배경색');
  const insertIcon = async (id: string) => {
    if (!selectIsPro(useSubscriptionStore.getState())) {
      Keyboard.dismiss();
      await paywall.present();
      if (!selectIsPro(useSubscriptionStore.getState())) return;
    }
    const target = mode === 'todo' ? todoInputs.current[activeTodoId ?? ''] : richInput.current;
    target?.insertIllustration(id);
  };
  const language = locale === 'ko' ? 'ko' : locale === 'ja' ? 'ja' : locale.startsWith('zh') ? 'zh' : 'en';
  const labels = { ...copy[language], list: 'List', add: 'New Note', hint: 'Write a little...', back: 'Back to note' };
  const theme = calendarNoteStyle(design);
  const headerInk = theme.headerInk ?? theme.ink;
  const [notes, setNotes] = useState(() => readIndependentNotes());
  const [selected, setSelectedId] = useState(() => notes[0]?.id ?? 'draft');
  const [mode, setMode] = useState<'note' | 'todo' | 'link'>(() => notes[0]?.links?.length && !notes[0].text.trim() && !notes[0].todos?.length ? 'link' : 'note');
  const [draftTodo, setDraftTodo] = useState(newTask);
  const draftTodoId = draftTodo.id;
  const [activeTodoId, setActiveTodoId] = useState<string | null>(null);
  const linkScroll = useRef<ScrollView>(null);
  const [listing, setListing] = useState(false);
  const tutorial = useCalendarPanelGuide('notes', active,
    notes.length === 0 && !listing && !keyboardVisible && height - bottomInset >= 370);
  function switchTab(value: typeof mode) {
    richInput.current?.blur();
    Keyboard.dismiss();
    setPicker(null);
    setIconsOpen(false);
    setActiveTodoId(null);
    setMode(value);
  }
  function selectNote(id: string) {
    setSelectedId(id);
    setDraftTodo(newTask());
    setActiveTodoId(null);
    setPicker(null);
    setIconsOpen(false);
  }
  useEffect(() => subscribeToNotes((next, sharedId) => {
    setNotes(next);
    if (sharedId) {
      Keyboard.dismiss();
      selectNote(sharedId);
      setListing(false);
      setMode('link');
    }
  }), []);
  useEffect(() => {
    const listener = Keyboard.addListener('keyboardDidHide', () => { setPicker(null); setIconsOpen(false); });
    return () => listener.remove();
  }, []);
  const todoInputs = useRef<Record<string, HeroInlineNoteHandle | null>>({});
  const [todoHeights, setTodoHeights] = useState<Record<string, number>>({});

  const [focusRequest, requestFocus] = useState(0);
  const todoScroll = useRef<ScrollView>(null);
  const todoLayouts = useRef<Record<string, { y: number; height: number }>>({});
  const [todoViewport, setTodoViewport] = useState(240);
  const revealTodo = (id: string) => {
    const row = todoLayouts.current[id];
    if (row) todoScroll.current?.scrollTo({ y: Math.max(0, row.y - 12), animated: true });
  };
  const scrollCurrentToTop = () => {
    setPicker(null);
    setIconsOpen(false);
    if (mode === 'link') {
      Keyboard.dismiss();
      linkScroll.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    if (mode === 'todo') {
      todoInputs.current[activeTodoId ?? '']?.blur();
      setActiveTodoId(null);
      Keyboard.dismiss();
      todoScroll.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    richInput.current?.blur();
    Keyboard.dismiss();
    // Let the keyboard resize settle before returning the WebView to its start.
    setTimeout(() => richInput.current?.scrollToTop(), 280);
  };
  const fontScale = useAppFontSizeScale(useEffectiveAppFontId());
  const lineHeight = Math.round(theme.lineSpacing * fontScale);
  const todoLineHeight = 25 * fontScale;
  const todoControlHeight = Math.max(48, todoLineHeight);
  const todoTextInset = (todoControlHeight - todoLineHeight) / 2;
  const note = notes.find(item => item.id === selected);
  const savedInk = note?.inkHex || getPostItInkColorPreset(note?.inkColorId).hex || undefined;
  const paper = !listing && mode === 'note' ? note?.backgroundHex : undefined;
  const defaultInk = paper ? contrastingForeground(paper, '#FFFFFF', '#302D2A') : theme.ink;
  const bodyInk = savedInk ?? defaultInk;
  const rule = paper ? defaultInk + '38' : theme.rule;
  const todos = note?.todos ?? [];
  const displayedTodos = [...todos, draftTodo];
  const todoId = mode === 'todo' ? activeTodoId ?? draftTodoId : undefined;
  const pickerValue = todoId && picker ? displayedTodos.find(todo => todo.id === todoId)?.[picker]
    : picker === 'backgroundHex' ? paper : savedInk;

  const toggleColor = (field: ColorField) => {
    setIconsOpen(false);
    setPicker(current => current === field ? null : field);
  };
  const updateColor = async (color?: string) => {
    if (!picker) return;
    setPicker(null);
    if (!selectIsPro(useSubscriptionStore.getState())) {
      Keyboard.dismiss();
      await paywall.present();
      if (!selectIsPro(useSubscriptionStore.getState())) return;
    }
    if (todoId === draftTodoId) {
      // A color alone should never create a blank task.
      setDraftTodo(current => current.id === todoId ? { ...current, [picker]: color } : current);
      return;
    }
    const latest = readIndependentNotes();
    const current = latest.find(item => item.id === selected);
    if (todoId && !current?.todos?.some(todo => todo.id === todoId)) return;
    const patch = todoId
      ? { todos: current?.todos?.map(todo => todo.id === todoId ? { ...todo, [picker]: color } : todo) }
      : picker === 'backgroundHex' ? { backgroundHex: color } : { inkHex: color, inkColorId: null };
    const entry = { ...current, id: selected, text: current?.text ?? '', ...patch, updatedAt: eventTimestamp() };
    commit(current ? latest.map(item => item.id === selected ? entry : item) : [entry, ...latest]);
  };
  const commit = saveIndependentNotes;
  const confirmDelete = (item: CalendarNote, title: string) => {
    AppAlert.alert(labels.deleteNote, title, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.delete'), style: 'destructive', onPress: () => {
        const remaining = readIndependentNotes().filter(entry => entry.id !== item.id);
        commit(remaining);
        if (selected === item.id) {
          selectNote(remaining[0]?.id ?? newNoteId());
          setMode('note');
        }
      } },
    ]);
  };
  const handleUpdateTodos = (next: CalendarTodo[]) => {
    const entry = { ...note, id: selected, text: note?.text ?? '', todos: next, updatedAt: eventTimestamp() };
    commit(note ? notes.map(item => item.id === selected ? entry : item) : [entry, ...notes]);
  };
  useEffect(() => {
    if (focusRequest > 0) richInput.current?.focus();
  }, [focusRequest]);
  const add = () => {
    tutorial.finish();
    // Reuse an empty page rather than accumulating blank notes.
    const blank = notes.find(item => !item.text.trim() && !item.todos?.length && !item.links?.length && !item.inlineDocument?.icons.length);
    const id = blank?.id ?? newNoteId();
    setMode('note');
    selectNote(id);
    setListing(false);
    if (!blank) commit([{ id, text: '', updatedAt: eventTimestamp() }, ...notes]);
    requestFocus(value => value + 1);
    onFocus();
  };
  const showCopy = mode !== 'link';
  const buttonStyle = { minHeight: 44, minWidth: 44, justifyContent: 'center' as const };
  return <View testID="calendar-note" style={{ height, backgroundColor: theme.paper, paddingBottom: !listing && mode !== 'link' && keyboardVisible ? 44 : 0 }}>
    <View style={{ paddingHorizontal: 20, paddingTop: 12, backgroundColor: theme.headerPaper ?? theme.paper, borderBottomWidth: theme.headingRuleWidth, borderBottomColor: theme.rule }}>
      <View style={{ minHeight: 36, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 12 }}>
        <ThemedText accessibilityRole="header" style={{ fontSize: theme.titleSize, lineHeight: 32, letterSpacing: theme.titleTracking, fontWeight: theme.titleWeight, color: headerInk, flexGrow: 1 }}>{t('planMode.dayNote')}</ThemedText>

      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
        <Pressable testID="calendar-note-list" accessibilityRole="button" accessibilityLabel={listing ? labels.back : labels.list} accessibilityState={{ expanded: listing }} onPress={() => { richInput.current?.blur(); Keyboard.dismiss(); setListing(value => !value); }} style={buttonStyle}>
          <>{listing ? <Svg width={24} height={24} viewBox="0 0 24 24"><Path d="M20 12H4m6-6-6 6 6 6" fill="none" stroke={headerInk} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" /></Svg> : <ThemedText style={{ fontSize: 15, color: headerInk }}>{`${labels.list} (${notes.length})`}</ThemedText>}</>
        </Pressable>
        <Pressable testID="calendar-note-add" accessibilityRole="button" accessibilityLabel={labels.add} onPress={add} style={buttonStyle}>
          <ThemedText style={{ fontSize: 16, color: headerInk, fontWeight: '600' }}>＋ {labels.add}</ThemedText>
        </Pressable>
      </View>
    </View>
    <View style={{ flex: 1, overflow: 'hidden' }}>
    {!listing && <View style={{ flexDirection: 'row', paddingHorizontal: 20, alignItems: 'center' }}>
      <View style={{ flex: 1, flexDirection: 'row', columnGap: showCopy ? 9 : 16, flexWrap: 'wrap', alignItems: 'center' }}>
        {(['note', 'todo', 'link'] as const).map(value => <Pressable key={value} testID={`calendar-mode-${value}`}
          accessibilityRole="tab" accessibilityState={{ selected: mode === value }}
          onPress={() => switchTab(value)}
          style={{ minHeight: 44, justifyContent: 'center', borderBottomWidth: mode === value ? 1 : 0, borderColor: theme.ink }}>
          <ThemedText style={[{ color: theme.ink, opacity: mode === value ? 1 : .6 }, showCopy && { fontSize: 14 }]}>
            {value === 'note' ? 'Note' : value === 'link' ? `Link (${note?.links?.length ?? 0})` : `To-do (${todos.filter(item => item.completed).length}/${todos.length})`}
          </ThemedText>
        </Pressable>)}
      </View>
      {showCopy && <CalendarNoteCopyButton key={`${selected}:${mode}`} mode={mode} note={note} ink={theme.ink} />}
      <Pressable testID="calendar-note-scroll-top" accessibilityRole="button" accessibilityLabel={labels.top} onPress={scrollCurrentToTop} style={{ width: 40, height: 44, alignItems: showCopy ? 'center' : 'flex-end', justifyContent: 'center' }}>
        <HanddrawnControl name="arrow.up.to.line" size={20} color={theme.ink} />
      </Pressable>
    </View>}
    {tutorial.visible && <View style={{ marginHorizontal: 20 }}>
      <CalendarPanelGuide step={mode} onClose={tutorial.finish}
        onNext={mode === 'link' ? tutorial.finish : () => switchTab(mode === 'note' ? 'todo' : 'link')} />
    </View>}
    <View testID="calendar-note-body" style={{ flex: 1, backgroundColor: paper ?? theme.paper, overflow: 'hidden' }}>

      {listing ? <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: bottomInset }}>
        {notes.length === 0 ? <ThemedText style={{ paddingVertical: 20, color: theme.ink }}>{labels.empty}</ThemedText> : notes.map(item => {
          const preview = noteLabel(item) || labels.untitled;
          const title = preview.split('\n')[0];
          return <View key={item.id} style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: .5, borderColor: theme.rule }}>
            <Pressable testID={`calendar-note-open-${item.id}`} accessibilityRole="button" onPress={() => { selectNote(item.id); setListing(false);
              if (item.links?.length && !item.text.trim() && !item.todos?.length) setMode('link'); }} style={{ flex: 1, paddingVertical: 14 }}>
              <ThemedText numberOfLines={2} style={{ color: theme.ink }}>{preview}</ThemedText>
              {!!item.links?.length && <ThemedText style={{ color: theme.ink, opacity: .65, fontSize: 13 }}>Link ({item.links.length})</ThemedText>}
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={`${t('common.delete')} · ${title}`} onPress={() => confirmDelete(item, title)} style={{ ...buttonStyle, alignItems: 'center' }}>
              <Svg width={19} height={19} viewBox="0 0 24 24" accessible={false}><Path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 10.5v6M14 10.5v6" fill="none" stroke={theme.ink} strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" /></Svg>
            </Pressable>
          </View>;
        })}
      </ScrollView> : mode === 'link' ?
        <NoteLinks key={selected} noteId={selected} links={note?.links ?? []} theme={theme} scroll={linkScroll} bottomInset={bottomInset} onFocus={onFocus} />
      : mode === 'todo' ? <ScrollView ref={todoScroll} onLayout={event => { setTodoViewport(event.nativeEvent.layout.height); if (activeTodoId) revealTodo(activeTodoId); }} keyboardDismissMode="none" nestedScrollEnabled keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: Math.max(80, bottomInset) }}>
        {displayedTodos.map(todo => {
          const controlInk = todo.backgroundHex ? contrastingForeground(todo.backgroundHex, '#FFFFFF', theme.ink) : theme.ink;
          const taskInk = todo.inkHex ?? (todo.backgroundHex ? controlInk : bodyInk);
          return <Animated.View key={todo.id} entering={todo.id === draftTodoId ? TODO_ROW_ENTER : undefined} onLayout={event => { todoLayouts.current[todo.id] = event.nativeEvent.layout; }} style={{ flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 8, borderBottomWidth: .5, borderColor: theme.rule }}>
            {todo.backgroundHex && <View pointerEvents="none" testID={`todo-background-${todo.id}`}
              style={[StyleSheet.absoluteFill, { backgroundColor: todo.backgroundHex, top: 4, bottom: 4, left: -7, borderRadius: 8 }]} />}
            <Pressable
              testID={`todo-check-${todo.id}`}
              accessibilityRole="checkbox"
              accessibilityLabel={todo.text || 'Task'}
              accessibilityState={{ checked: todo.completed, disabled: todo.id === draftTodoId }}
              disabled={todo.id === draftTodoId}
              onPress={() => handleUpdateTodos(todos.map(item => item.id === todo.id ? { ...item, completed: !item.completed } : item))}
              style={{ minWidth: 44, height: todoControlHeight, justifyContent: 'center' }}>
              <CalendarPencilCheckbox checked={todo.completed} ink={controlInk} size={23} />
            </Pressable>
            <View style={{ flex: 1, height: Math.max(48, Math.min(todoHeights[todo.id] ?? 50, Math.max(80, todoViewport - 24))), marginTop: todoTextInset, opacity: todo.completed ? .55 : 1 }}>
              <HeroInlineNote ref={handle => { todoInputs.current[todo.id] = handle; }} testID={todo.id === draftTodoId ? 'todo-draft-input' : `todo-text-${todo.id}`}
                storageKey={`pokit:independent-note:${selected}:todo:${todo.id}`} sources={noteSources} ink={taskInk} placeholder={labels.taskHint} completed={todo.completed}
                initialDocument={todo.inlineDocument ?? { text: todo.text, icons: [] }}
                onContentHeight={value => setTodoHeights(previous => previous[todo.id] === value ? previous : { ...previous, [todo.id]: value })}
                onDocumentChange={document => {
                  const entry = { ...todo, text: document.text.replace(/\uFFFC/g, ''), inlineDocument: document };
                  if (todo.id === draftTodoId) {
                    if (!entry.text.trim() && !document.icons.length) return;
                    handleUpdateTodos([...todos, entry]); setDraftTodo(newTask());
                  } else handleUpdateTodos(todos.map(item => item.id === todo.id ? entry : item));
                }}
                onFocusChange={focused => {
                  if (!focused) return;
                  if (activeTodoId !== todo.id) setPicker(null);
                  setActiveTodoId(todo.id);
                  onFocus();
                  revealTodo(todo.id);
                }} onIllustrationInserted={rememberIllustration} />
            </View>
            {todo.id !== draftTodoId ? <Pressable testID={`todo-delete-${todo.id}`} accessibilityRole="button" accessibilityLabel={`Delete ${todo.text || 'task'}`} onPress={() => {
              if (activeTodoId === todo.id) {
                setActiveTodoId(null);
                setPicker(null);
                Keyboard.dismiss();
              }
              handleUpdateTodos(todos.filter(item => item.id !== todo.id));
            }} style={{ minWidth: 44, height: todoControlHeight, alignItems: 'center', justifyContent: 'center' }}><ThemedText style={{ color: controlInk }}>×</ThemedText></Pressable> : <View style={{ width: 44 }} />}
          </Animated.View>;
        })}
      </ScrollView> : <>
        <View style={{ flex: 1, marginHorizontal: 20, marginTop: 16 }}>
          <HeroInlineNote key={selected} ref={richInput} storageKey={`pokit:independent-note:${selected}`} sources={noteSources} ruled={{ color: rule, lineHeight, bottomInset }} ink={bodyInk} placeholder="" scrollWithinPanel
            initialDocument={note?.inlineDocument ?? { text: note?.text ?? '', icons: [] }}
            onDocumentChange={document => {
              const entry = { ...note, id: selected, text: document.text.replace(/\uFFFC/g, ''), inlineDocument: document, updatedAt: eventTimestamp() };
              commit(note ? notes.map(item => item.id === selected ? entry : item) : [entry, ...notes]);
            }}
            onFocusChange={focused => { if (focused) onFocus(); }} onIllustrationInserted={rememberIllustration} />
        </View>
      </>}
    </View>
    </View>
    {!listing && mode !== 'link' && keyboardVisible && <View testID="note-writing-toolbar" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 10, backgroundColor: theme.paper }}>
      {(picker || iconsOpen) && <View style={{ position: 'absolute', bottom: 44, left: 0, right: 0, height: iconsOpen ? undefined : 188, backgroundColor: theme.paper }}>
        {iconsOpen ? <NoteIllustrationPicker onSelect={insertIcon} ink={theme.ink} rows={height >= 420 ? 4 : height >= 320 ? 3 : 2} /> :
          <ScrollView style={{ flex: 1 }} bounces={false} keyboardShouldPersistTaps="always">
            <DiaryNoteColorPalette value={pickerValue} onChange={updateColor} isDark={false}
              label={picker === 'backgroundHex' ? backgroundLabel : colorLabel} />
          </ScrollView>}
      </View>}
      <View testID="note-writing-actions" style={{ marginHorizontal: 20, height: 44, borderTopWidth: picker || iconsOpen ? 0 : StyleSheet.hairlineWidth,
        borderTopColor: theme.rule, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', paddingRight: 48, gap: 12 }}>
        {(['inkHex', 'backgroundHex'] as const).map(field => {
          const background = field === 'backgroundHex';
          const label = background ? backgroundLabel : colorLabel;
          return <Pressable key={field} testID={background ? `${mode}-background-color` : 'note-text-color'}
            accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: picker === field }}
            onPress={() => toggleColor(field)} style={{ minWidth: 44, flexShrink: 1, minHeight: 44, justifyContent: 'center', alignItems: 'center' }}>
            <ThemedText numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 15, textAlign: 'center', color: theme.ink,
              textDecorationLine: picker === field ? 'underline' : 'none' }}>{label}</ThemedText>
          </Pressable>;
        })}
        <Pressable testID="note-illustrations" accessibilityRole="button" accessibilityLabel={t('notes.insertIcon')} accessibilityState={{ expanded: iconsOpen }}
          onPress={() => { setPicker(null); setIconsOpen(value => !value); }} style={{ width: 48, height: 44, justifyContent: 'center', alignItems: 'center' }}>
          <RecentNoteIllustration />
        </Pressable>
        <Pressable testID="note-dismiss-keyboard" accessibilityRole="button" accessibilityLabel={t('notes.hideKeyboard')} onPress={() => { todoInputs.current[activeTodoId ?? '']?.blur(); richInput.current?.blur(); setPicker(null); setIconsOpen(false); Keyboard.dismiss(); }} style={{ position: 'absolute', right: 0, width: 48, height: 44, justifyContent: 'center', alignItems: 'center' }}><HanddrawnControl name="keyboard.chevron.compact.down" size={26} color={theme.ink} /></Pressable>
      </View>
    </View>}
    {paywall.modal}
  </View>;
}

