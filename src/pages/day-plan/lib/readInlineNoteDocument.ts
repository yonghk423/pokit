import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import type { InlineNoteDocument } from './inlineNoteHtml';

export function readInlineNoteDocument(key: string, sources?: Record<string, number>): InlineNoteDocument {
  const inline = localStorageClient.getJson<InlineNoteDocument>(key + ':inline');
  if (typeof inline?.text === 'string' && Array.isArray(inline.icons)) return inline;

  const saved = localStorageClient.getJson<unknown>(key + ':illustrations');
  const icons = Array.isArray(saved) ? saved.filter((id): id is string =>
    typeof id === 'string' && (!sources || !!sources[id])) : [];
  const text = (localStorageClient.getItemRaw(key) ?? '') + '\uFFFC'.repeat(icons.length);
  return { text, icons };
}
