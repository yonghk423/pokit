import { memo } from 'react';
import { Text } from 'react-native';
import { NoteIllustration } from './NoteIllustration';
import { ThemedText } from '@shared/ui/themed-text';
import type { InlineNoteDocument } from '../lib/inlineNoteHtml';

export const InlineStoryText = memo(function InlineStoryText({ document, ink, sources }: {
  document: InlineNoteDocument; ink: string; sources: Record<string, number>;
}) {
  return <ThemedText style={{ color: ink, fontSize: 17, lineHeight: 25 }}>
    {document.text.includes('\uFFFC') ? document.text.split('\uFFFC').map((part, index) => {
      const id = document.icons[index - 1];
      const source = sources[id];
      return <Text key={index}>{source && <NoteIllustration id={id} inlineSource={source} size={24} />}{part}</Text>;
    }) : document.text}
  </ThemedText>;
});
