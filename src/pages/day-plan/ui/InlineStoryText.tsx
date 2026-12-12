import { memo } from 'react';
import { Image, Text } from 'react-native';
import { ThemedText } from '@shared/ui/themed-text';
import type { InlineNoteDocument } from '../lib/inlineNoteHtml';

export const InlineStoryText = memo(function InlineStoryText({ document, ink, sources }: {
  document: InlineNoteDocument; ink: string; sources: Record<string, number>;
}) {
  return <ThemedText style={{ color: ink, fontSize: 17, lineHeight: 25 }}>
    {document.text.includes('\uFFFC') ? document.text.split('\uFFFC').map((part, index) => {
      const source = sources[document.icons[index - 1]];
      return <Text key={index}>{source && <Image source={source} style={{ width: 24, height: 24 }} />}{part}</Text>;
    }) : document.text}
  </ThemedText>;
});
