export type LibrarySelection = {
  source: 'yes24' | 'apple-books';
  book: { itemId: number; title: string; author: string; coverUrl: string; link: string; totalPages?: number };
};

function safeUrl(value: unknown, domain: string) {
  if (typeof value !== 'string' || value.length > 2048) return '';
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && (url.hostname === domain || url.hostname.endsWith('.' + domain)) ? url.href : '';
  } catch { return ''; }
}

export function parseSelection(data: unknown): LibrarySelection | null {
  if (!data || typeof data !== 'object') return null;
  const msg = data as Record<string, unknown>;
  if (msg.type !== 'daylight.selectBook.v1' || (msg.source !== 'yes24' && msg.source !== 'apple-books')) return null;
  const b = msg.book as Partial<LibrarySelection['book']> | null;
  if (!b || typeof b.itemId !== 'number' || !Number.isSafeInteger(b.itemId) || b.itemId < 1 || !b.title || typeof b.title !== 'string') return null;
  const link = safeUrl(b.link, msg.source === 'yes24' ? 'yes24.com' : 'books.apple.com');
  if (!link) return null;
  return { source: msg.source, book: {
    itemId: b.itemId, title: b.title.slice(0, 500), author: typeof b.author === 'string' ? b.author.slice(0, 300) : '',
    link, coverUrl: safeUrl(b.coverUrl, msg.source === 'yes24' ? 'yes24.com' : 'mzstatic.com'),
    totalPages: typeof b.totalPages === 'number' && Number.isSafeInteger(b.totalPages) && b.totalPages > 0 ? b.totalPages : undefined,
  } };
}

