import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { noteIllustrations } from '../model/noteIllustrations';
import { NoteIllustration } from './NoteIllustration';
import { useTranslation } from '@shared/lib/i18n';
import { ThemedText } from '@shared/ui/themed-text';
import { ROUTINE_ILLUSTRATIONS, routineIllustrationLabel } from '@shared/lib/routineIllustrationCatalog';

const rowHeight = 40;
const labels = new Map(ROUTINE_ILLUSTRATIONS.map(item => [item.id as string, item.labels]));
export function NoteIllustrationPicker({ onSelect, ink, rows }: { onSelect: (id: string) => void; ink: string; rows: number }) {
  const { t, locale } = useTranslation();
  const [mode, setMode] = useState<'mono' | 'color'>('mono');
  return <View>
    <View style={{ flexDirection: 'row', justifyContent: 'flex-start', paddingLeft: 8 }}>{(['mono', 'color'] as const).map(value => <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: mode === value }} onPress={() => setMode(value)} style={{ minHeight: 44, minWidth: 64, justifyContent: 'center', alignItems: 'center' }}><ThemedText style={{ color: ink, fontSize: 15, opacity: mode === value ? 1 : .6 }}>{t(value === 'mono' ? 'diary.icons.monochrome' : 'diary.icons.color')}</ThemedText></Pressable>)}</View>
    <ScrollView
      testID="note-illustration-grid"
      style={{ height: rows * rowHeight, flexGrow: 0 }}
      snapToInterval={rowHeight}
      contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap' }}
      nestedScrollEnabled
      keyboardShouldPersistTaps="always">
      {noteIllustrations.map(item => {
        const id = mode === 'color' ? `color:${item}` : item;
        return <Pressable
          key={item}
          accessibilityRole="button"
          accessibilityLabel={routineIllustrationLabel(labels.get(item), locale) ?? item}
          onPress={() => onSelect(id)}
          style={{ width: '12.5%', height: rowHeight, alignItems: 'center', justifyContent: 'center' }}>
          <NoteIllustration id={id} />
        </Pressable>;
      })}
    </ScrollView>
  </View>;
}
