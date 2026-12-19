import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { AppAlert } from '@shared/lib/app-alert';
import { useTranslation } from '@shared/lib/i18n';
import type { AppLocale } from '@shared/lib/i18n/model/locale';
import { ROUTINE_ILLUSTRATIONS, routineIllustrationLabel } from '@shared/lib/routineIllustrationCatalog';
import { HanddrawnControl } from '@shared/ui/icon-symbol/handdrawnControls';
import type { CalendarNote, CalendarTodo } from '../model/calendarNotes';

function plainText(item: CalendarNote | CalendarTodo | undefined, locale: AppLocale) {
  const doc = item?.inlineDocument;
  let index = 0;
  return (doc?.text ?? item?.text ?? '').replace(/\uFFFC/g, () => {
    const id = doc?.icons[index++]?.replace(/^color:/, '');
    const label = routineIllustrationLabel(ROUTINE_ILLUSTRATIONS.find(item => item.id === id)?.labels, locale);
    return label ? `[${label}]` : '🖼';
  });
}

function checklistText(todos: CalendarTodo[], locale: AppLocale) {
  return todos.map(todo => {
    const text = plainText(todo, locale).trim();
    return text ? `${todo.completed ? '☑' : '☐'} ${text}` : '';
  }).filter(Boolean).join('\n');
}

export function CalendarNoteCopyButton({ mode, note, ink }: { mode: 'note' | 'todo'; note?: CalendarNote; ink: string }) {
  const { locale, t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const isTodo = mode === 'todo';
  const todos = note?.todos ?? [];
  const empty = isTodo
    ? !todos.some(todo => todo.text.trim() || todo.inlineDocument?.icons.length)
    : !note?.text.trim() && !note?.inlineDocument?.icons.length;
  const label = isTodo ? t(copied ? 'todo.copied' : 'todo.copyA11y') : t(copied ? 'notes.copied' : 'notes.copyA11y');
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    const message = isTodo ? checklistText(todos, locale) : plainText(note, locale);
    if (!message.trim()) return;
    try {
      if (await Clipboard.setStringAsync(message)) setCopied(true);
      else AppAlert.alert(t('alert.retry'));
    } catch {
      AppAlert.alert(t('alert.retry'));
    }
  }

  return <Pressable testID={`${mode}-copy`} accessibilityRole="button" accessibilityLabel={label}
    disabled={empty} onPress={copy} style={({ pressed }) => [styles.button, { opacity: empty ? 0.3 : pressed ? 0.55 : 1 }]}>
    <HanddrawnControl name={copied ? 'checkmark' : 'doc.on.doc'} size={20} color={ink} />
  </Pressable>;
}

const styles = StyleSheet.create({
  button: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
});
