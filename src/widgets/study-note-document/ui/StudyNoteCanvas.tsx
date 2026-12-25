import { useDraftReset } from '@shared/lib/hooks/useDraftReset';
import { SketchNewPageIcon } from './SketchNewPageIcon';
import { AppAlert as Alert } from '@shared/lib/app-alert';
import { PaperGrain } from '@shared/ui/paper-grain';
import { HanddrawnFrame } from '@shared/ui/handdrawn-frame';
import { RoutineActionIcon } from '@shared/ui/routine-action-icon';
import * as Haptics from 'expo-haptics';
import { useLayoutEffect, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
  type NativeSyntheticEvent,
  type TextInputSelectionChangeEventData,
} from 'react-native';
import { useBottomTabBarHeight } from 'expo-router/js-tabs';

import {
  createWorkStudyNotePage,
  getWorkStudyActivePage,
  persistWorkStudyNotePageTitle,
  resolveWorkStudyNotePageAutoTitle,
  setWorkStudyActivePageBlocks,
  updateWorkStudyNotePageTitle,
  type WorkStudyDocument,
} from '@entities/day-plan';
import { RetroFlatColors } from '@shared/config/retroFlat';
import { useTranslation } from '@shared/lib/i18n';
import { IconSymbol } from '@shared/ui/icon-symbol';
import { ThemedTextInput } from '@shared/ui/themed-text-input';

import {
  applyCanvasListToDraft,
  applyCanvasToolbarToDraft,
  canvasBlocksToDraft,
  canvasDraftToBlocks,
  canvasLineHeadingLevel,
  canvasLineListKind,
  canvasLineRange,
  continueCanvasListAfterChange,
  exitCanvasListAfterBackspace,
  isCanvasProgrammaticTextEcho,
  mergeCanvasImageUris,
  shiftCursorAfterLinePrefixChange,
} from '../lib/studyNoteCanvasToolbar';
import { studyNoteKeyboardBottomPad } from '../lib/studyNoteKeyboardPad';
import type { StudyNoteDocumentPalette } from '../lib/studyNoteDocumentPalette';
import { StudyDocumentToolbar, type StudyToolbarAction } from './StudyDocumentToolbar';
import { StudyNotePageList } from './StudyNotePageList';
import { StudyNotePageTitleField } from './StudyNotePageTitleField';

const NOTE_PAGE_BG = RetroFlatColors.light.bg;
const NOTE_TOOLBAR_BG = 'rgba(245, 242, 235, 0.92)';
const NOTE_TOOLBAR_BTN_BG = 'rgba(255, 255, 255, 0.82)';
const MAX_NOTE_PAGES = 30;

function ensurePageDocument(doc: WorkStudyDocument): WorkStudyDocument {
  if (doc.pages.length > 0) return doc;
  const page = createWorkStudyNotePage();
  return { pages: [page], activePageId: page.id };
}

function documentToDraft(doc: WorkStudyDocument): string {
  const page = getWorkStudyActivePage(doc);
  return canvasBlocksToDraft(page?.blocks ?? []);
}

type Props = {
  document: WorkStudyDocument;
  onChangeDocument: (next: WorkStudyDocument | ((prev: WorkStudyDocument) => WorkStudyDocument)) => void;
  palette: StudyNoteDocumentPalette;
};

/**
 * 오늘 탭 노트 — 빠른메모와 같은 flex:1 입력 베이스.
 * 키패드: 페이지 KeyboardAvoidingView를 쓰지 않고 editor paddingBottom으로 입력칸만 줄인다.
 * 이 경로를 바꾸지 말 것. `.cursor/rules/study-note-keyboard.mdc`
 */
export function StudyNoteCanvas({ document, onChangeDocument, palette }: Props) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const bottomTabBarHeight = useBottomTabBarHeight();
  const [keyboardInset, setKeyboardInset] = useState(0);
  const [listOpen, setListOpen] = useState(false);
  const [listMounted, setListMounted] = useState(false);
  const [fabOpen, setFabOpen] = useState(false);
  const [draft, setDraft] = useState(() => documentToDraft(document));
  const [selection, setSelection] = useState({ start: 0, end: 0 });
  const [{ canUndo, canRedo }, setHistoryAvailability] = useState({ canUndo: false, canRedo: false });
  const inputRef = useRef<TextInput>(null);
  const keyboardInsetRef = useRef(0);
  const draftRef = useRef(draft);
  const undoStackRef = useRef<string[]>([]);
  const redoStackRef = useRef<string[]>([]);
  const programmaticEchoRef = useRef<{ expected: string; stale: string; until: number } | null>(null);
  const [fabProgress] = useState(() => new Animated.Value(0));
  const [listProgress] = useState(() => new Animated.Value(0));
  useLayoutEffect(() => {
    draftRef.current = draft;
  });

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, (event) => {
      keyboardInsetRef.current = event.endCoordinates.height;
      setKeyboardInset(event.endCoordinates.height);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      keyboardInsetRef.current = 0;
      setKeyboardInset(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    if (document.pages.length > 0) return;
    onChangeDocument((prev) => ensurePageDocument(prev));
  }, [document.pages.length, onChangeDocument]);

  useDraftReset([document.activePageId, document.pages.length], () => {
    setDraft(documentToDraft(document));
    setHistoryAvailability({ canUndo: false, canRedo: false });
  }, { onMount: false });
  useEffect(() => {
    undoStackRef.current = [];
    redoStackRef.current = [];
  }, [document.activePageId, document.pages.length]);

  const persistDraft = useCallback(
    (text: string, options?: { programmatic?: boolean; cursor?: number }) => {
      if (options?.programmatic) {
        programmaticEchoRef.current = {
          expected: text,
          stale: draftRef.current,
          until: Date.now() + 800,
        };
      } else {
        programmaticEchoRef.current = null;
      }
      draftRef.current = text;
      setDraft(text);
      if (options?.cursor != null) {
        setSelection({ start: options.cursor, end: options.cursor });
        requestAnimationFrame(() => {
          inputRef.current?.setNativeProps({
            selection: { start: options.cursor, end: options.cursor },
          });
        });
      }
      onChangeDocument((prev) => {
        const withPage = ensurePageDocument(prev);
        const page = getWorkStudyActivePage(withPage);
        const next = mergeCanvasImageUris(canvasDraftToBlocks(text), page?.blocks ?? []);
        return setWorkStudyActivePageBlocks(withPage, next);
      });
    },
    [onChangeDocument],
  );

  const pushUndo = useCallback((snapshot: string) => {
    const stack = undoStackRef.current;
    if (stack[stack.length - 1] === snapshot) return;
    stack.push(snapshot);
    if (stack.length > 40) stack.shift();
    redoStackRef.current = [];
    setHistoryAvailability({ canUndo: undoStackRef.current.length > 0, canRedo: redoStackRef.current.length > 0 });
  }, []);

  const animateFab = useCallback(
    (open: boolean) => {
      setFabOpen(open);
      Animated.timing(fabProgress, {
        toValue: open ? 1 : 0,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    },
    [fabProgress],
  );

  const animateList = useCallback(
    (open: boolean) => {
      if (open) setListMounted(true);
      setListOpen(open);
      Animated.timing(listProgress, {
        toValue: open ? 1 : 0,
        duration: open ? 320 : 240,
        easing: open ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished && !open) setListMounted(false);
      });
    },
    [listProgress],
  );

  const retainEditorKeyboard = useCallback(() => {
    if (keyboardInsetRef.current <= 0) return;
    inputRef.current?.focus();
  }, []);

  const openList = useCallback(() => {
    void Haptics.selectionAsync();
    Keyboard.dismiss();
    animateFab(false);
    animateList(true);
  }, [animateFab, animateList]);

  const closeList = useCallback(() => {
    void Haptics.selectionAsync();
    animateList(false);
  }, [animateList]);

  const selectPage = useCallback(
    (pageId: string) => {
      onChangeDocument((prev) => (prev.activePageId === pageId ? prev : { ...prev, activePageId: pageId }));
      animateList(false);
    },
    [animateList, onChangeDocument],
  );

  const addPage = useCallback(
    (closeAfter: boolean) => {
      void Haptics.selectionAsync();
      Keyboard.dismiss();
      onChangeDocument((prev) => {
        const withPage = ensurePageDocument(prev);
        if (withPage.pages.length >= MAX_NOTE_PAGES) return withPage;
        const page = createWorkStudyNotePage();
        return { pages: [...withPage.pages, page], activePageId: page.id };
      });
      if (closeAfter) animateList(false);
    },
    [animateList, onChangeDocument],
  );

  const activePage = getWorkStudyActivePage(document);
  const activePageAutoTitle = activePage
    ? resolveWorkStudyNotePageAutoTitle(activePage, document.pages)
    : '';

  const handlePageTitleChange = useCallback(
    (nextTitle: string) => {
      if (!activePage) return;
      const persisted = persistWorkStudyNotePageTitle(nextTitle, activePageAutoTitle);
      if (persisted === activePage.title) return;
      onChangeDocument((prev) => updateWorkStudyNotePageTitle(prev, activePage.id, persisted));
    },
    [activePage, activePageAutoTitle, onChangeDocument],
  );

  const deletePage = useCallback(
    (pageId: string) => {
      onChangeDocument((prev) => {
        if (prev.pages.length <= 1) return prev;
        const index = prev.pages.findIndex((page) => page.id === pageId);
        const nextPages = prev.pages.filter((page) => page.id !== pageId);
        const nextActive =
          prev.activePageId === pageId
            ? nextPages[Math.max(0, index - 1)]?.id ?? nextPages[0]?.id ?? ''
            : prev.activePageId;
        return { pages: nextPages, activePageId: nextActive };
      });
    },
    [onChangeDocument],
  );

  const onToolbarAction = useCallback(
    (action: StudyToolbarAction) => {
      if (action === 'dismiss-keyboard') {
        void Haptics.selectionAsync();
        Keyboard.dismiss();
        return;
      }
      if (action === 'undo') {
        const prev = undoStackRef.current.pop();
        if (prev == null) return;
        redoStackRef.current.push(draftRef.current);
        persistDraft(prev, { programmatic: true });
        setHistoryAvailability({ canUndo: undoStackRef.current.length > 0, canRedo: redoStackRef.current.length > 0 });
        void Haptics.selectionAsync();
        return;
      }
      if (action === 'redo') {
        const next = redoStackRef.current.pop();
        if (next == null) return;
        undoStackRef.current.push(draftRef.current);
        persistDraft(next, { programmatic: true });
        setHistoryAvailability({ canUndo: undoStackRef.current.length > 0, canRedo: redoStackRef.current.length > 0 });
        void Haptics.selectionAsync();
        return;
      }
      if (action === 'reset-document') {
        Alert.alert(t('studyNote.clearAllTitle'), t('studyNote.clearAllMessage'), [
          { text: t('common.cancel'), style: 'cancel' },
          {
            text: t('studyNote.clearAllConfirm'),
            style: 'destructive',
            onPress: () => {
              pushUndo(draftRef.current);
              persistDraft('', { programmatic: true });
              void Haptics.selectionAsync();
            },
          },
        ]);
        return;
      }
      const current = draftRef.current;
      if (action === 'bullet' || action === 'numbered') {
        const next = applyCanvasListToDraft(current, selection.start, selection.end, action);
        if (next.text === current) {
          void Haptics.selectionAsync();
          return;
        }
        pushUndo(current);
        persistDraft(next.text, { programmatic: true, cursor: next.cursor });
        void Haptics.selectionAsync();
        return;
      }
      const next = applyCanvasToolbarToDraft(current, selection.start, action, selection.end);
      if (next == null || next === current) {
        void Haptics.selectionAsync();
        return;
      }
      pushUndo(current);
      persistDraft(next, {
        programmatic: true,
        cursor:
          action === 'heading-1' || action === 'heading-2' || action === 'heading-3'
            ? shiftCursorAfterLinePrefixChange(current, next, selection.start)
            : undefined,
      });
      void Haptics.selectionAsync();
    },
    [persistDraft, pushUndo, selection.end, selection.start, t],
  );

  const fontSize = width >= 768 ? 26 : width >= 390 ? 22 : 20;
  const lineHeight = Math.round(fontSize * 1.45);
  const keyboardPad = studyNoteKeyboardBottomPad(keyboardInset, bottomTabBarHeight);
  const currentLine = canvasLineRange(draft, selection.start).line;

  const inputStyle = useMemo(
    () => [
      styles.input,
      {
        color: palette.onSurface,
        fontSize,
        lineHeight,
      },
    ],
    [fontSize, lineHeight, palette.onSurface],
  );

  return (
    <View style={[styles.shell, { backgroundColor: NOTE_PAGE_BG }]}>
      <View style={[styles.header, { borderBottomColor: palette.outlineVariant }]}>
        <View style={styles.headerSide}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('studyNote.openListA11y')}
            onPress={openList}
            hitSlop={8}
            style={styles.headerBtn}>
            <IconSymbol name="line.3.horizontal" size={20} color={palette.onSurface} />
          </Pressable>
        </View>
        {activePage ? (
          <StudyNotePageTitleField
            value={activePage.title}
            autoFallback={activePageAutoTitle}
            onChangeValue={handlePageTitleChange}
            palette={palette}
          />
        ) : (
          <View style={styles.headerSpacer} />
        )}
        <View style={[styles.headerSide, styles.headerSideEnd]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('studyNote.newMemoA11y')}
            onPress={() => addPage(false)}
            hitSlop={8}
            style={styles.headerBtn}>
            <SketchNewPageIcon size={24} color={palette.onSurface} />
          </Pressable>
        </View>
      </View>

      <View style={[styles.editor, { paddingBottom: keyboardPad }]}>
        <View style={styles.noteBody}>
        <ThemedTextInput
          ref={inputRef}
          value={draft}
          onChangeText={(text) => {
            const echo = programmaticEchoRef.current;
            if (isCanvasProgrammaticTextEcho(echo, text, Date.now())) {
              if (echo && text === echo.expected) {
                programmaticEchoRef.current = null;
              }
              return;
            }
            programmaticEchoRef.current = null;
            const prefixed = continueCanvasListAfterChange(draftRef.current, text);
            if (prefixed) {
              persistDraft(prefixed.text, { programmatic: true, cursor: prefixed.cursor });
              return;
            }
            const exited = exitCanvasListAfterBackspace(draftRef.current, text);
            if (exited) {
              persistDraft(exited.text, { programmatic: true, cursor: exited.cursor });
              return;
            }
            persistDraft(text);
          }}
          placeholder={t('studyNote.emptyTitle')}
          placeholderTextColor={palette.outline}
          multiline
          scrollEnabled
          textAlignVertical="top"
          onSelectionChange={(event: NativeSyntheticEvent<TextInputSelectionChangeEventData>) => {
            setSelection(event.nativeEvent.selection);
          }}
          style={inputStyle}
        />
        </View>
      </View>

      {!listMounted && keyboardInset > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('studyNote.toolbarDismissKeyboard')}
          onPress={() => {
            void Haptics.selectionAsync();
            Keyboard.dismiss();
          }}
          style={({ pressed }) => [
            styles.keyboardDismissBtn,
            {
              bottom: keyboardPad + 20,
              transform: [{ translateY: pressed ? 2 : 0 }],
            },
          ]}>
          <IconSymbol name="keyboard.chevron.compact.down" size={16} color="rgba(24, 24, 27, 0.28)" />
        </Pressable>
      ) : null}

      {!listMounted ? (
        <Animated.View
          pointerEvents={fabOpen ? 'auto' : 'none'}
          style={[
            styles.toolbarFloat,
            {
              right: 16,
              bottom: keyboardPad + 64,
              backgroundColor: NOTE_TOOLBAR_BG,
              opacity: fabProgress,
              transform: [
                {
                  translateY: fabProgress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [12, 0],
                  }),
                },
              ],
            },
          ]}>
          <StudyDocumentToolbar
            layout="stack"
            palette={palette}
            surfaceBg={NOTE_TOOLBAR_BTN_BG}
            canUndo={canUndo}
            canRedo={canRedo}
            canResetDocument={draft.trim().length > 0}
            activeBold={currentLine.includes('**')}
            activeUnderline={currentLine.includes('__')}
            activeListKind={canvasLineListKind(currentLine)}
            activeHeadingLevel={canvasLineHeadingLevel(currentLine)}
            onAction={onToolbarAction}
            onRetainKeyboardFocus={retainEditorKeyboard}
          />
        </Animated.View>
      ) : null}

      {!listMounted ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={fabOpen ? t('studyNote.toolbarFabCloseA11y') : t('studyNote.toolbarFabMockA11y')}
          onPressIn={retainEditorKeyboard}
          onPress={() => {
            void Haptics.selectionAsync();
            animateFab(!fabOpen);
          }}
          style={[
            styles.fabMock,
            {
              bottom: keyboardPad + 16,
              backgroundColor: '#FFFFFF',
            },
          ]}>
          <PaperGrain />
          <HanddrawnFrame color="#333333" />
          <View style={styles.fabIconSlot}>
            <Animated.View
              pointerEvents="none"
              style={[
                styles.fabIconLayer,
                {
                  opacity: fabProgress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [1, 0],
                  }),
                  transform: [
                    {
                      rotate: fabProgress.interpolate({
                        inputRange: [0, 1],
                        outputRange: ['0deg', '90deg'],
                      }),
                    },
                  ],
                },
              ]}>
              <RoutineActionIcon name="adjust" size={22} color="#202020" />
            </Animated.View>
            <Animated.View
              pointerEvents="none"
              style={[
                styles.fabIconLayer,
                {
                  opacity: fabProgress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, 1],
                  }),
                  transform: [
                    {
                      rotate: fabProgress.interpolate({
                        inputRange: [0, 1],
                        outputRange: ['-90deg', '0deg'],
                      }),
                    },
                  ],
                },
              ]}>
              <IconSymbol name="xmark" size={16} color="#000000" />
            </Animated.View>
          </View>
        </Pressable>
      ) : null}

      {listMounted ? (
        <Animated.View
          pointerEvents={listOpen ? 'auto' : 'none'}
          style={[
            styles.listLayer,
            {
              backgroundColor: NOTE_PAGE_BG,
              opacity: listProgress,
              transform: [
                {
                  translateX: listProgress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-(width * 0.12), 0],
                  }),
                },
              ],
            },
          ]}>
          <StudyNotePageList
            layout="drawer"
            pages={document.pages}
            activePageId={document.activePageId}
            palette={palette}
            surfaceBg={NOTE_PAGE_BG}
            onSelectPage={selectPage}
            onAddPage={() => addPage(true)}
            onDeletePage={deletePage}
            onClose={closeList}
          />
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    flex: 1,
    minHeight: 0,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerSide: {
    width: 36,
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerSideEnd: {
    justifyContent: 'flex-end',
  },
  headerBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerSpacer: {
    flex: 1,
  },
  editor: {
    flex: 1,
    minHeight: 0,
    overflow: 'hidden',
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  noteBody: {
    flex: 1,
    minHeight: 0,
    position: 'relative',
    overflow: 'hidden',
  },
  input: {
    flex: 1,
    minHeight: 120,
    minWidth: 0,
    maxWidth: '100%',
    alignSelf: 'stretch',
    padding: 0,
    margin: 0,
    includeFontPadding: false,
    fontWeight: '500',
    borderWidth: 0,
    backgroundColor: 'transparent',
  },
  listLayer: {
    ...StyleSheet.absoluteFill,
    zIndex: 20,
  },
  toolbarFloat: {
    position: 'absolute',
    zIndex: 11,
    elevation: 12,
  },
  keyboardDismissBtn: {
    position: 'absolute',
    left: 16,
    zIndex: 10,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  /** 목업. 본문 padding에 더하지 말 것 — 키패드 위에만 겹친다. */
  fabMock: {
    position: 'absolute',
    right: 16,
    zIndex: 12,
    width: 40,
    height: 40,
    borderRadius: 2,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOpacity: 0.1,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  fabIconSlot: {
    width: 22,
    height: 22,
  },
  fabIconLayer: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
