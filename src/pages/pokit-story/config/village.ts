import { parseSelection } from './librarySelection';
import type { Book } from '@entities/day-plan/lib/libraryBooks';
import type { AppLocale } from '@shared/lib/i18n';

// Only product pages can leave the Village WebView. No redirects or query parameters.
export function isVillageBookUrl(url: string) {
  return /^https:\/\/www\.yes24\.com\/product\/goods\/[1-9]\d*$/.test(url) ||
    /^https:\/\/books\.apple\.com\/(us|jp|tw)\/book\/(?:[\w%~-]+\/)?id[1-9]\d*$/.test(url);
}

export function request(raw: string, viewId: string) {
  if (raw.length > 12000) return;
  try {
    const m = JSON.parse(raw);
    if (
      typeof m.type !== 'string' ||
      !/^[\w-]{1,64}$/.test(m.requestId) ||
      typeof m.requestId !== 'string' ||
      !m.payload ||
      typeof m.payload !== 'object' ||
      Array.isArray(m.payload)
    )
      return;
    const action =
      /^daylight\.notes\.(ready|login|logout|refresh|connected|painted|failed|pick|support|save|draft|renew|editing|language|reveal|backResult|close)\.v1$/.exec(
        m.type,
      )?.[1];
    if (
      !action ||
      (action === 'ready' ? m.viewId !== undefined : m.viewId !== viewId)
    )
      return;
    return { action, id: m.requestId as string, payload: m.payload };
  } catch {
    return;
  }
}
export function publicBook({
  id,
  title,
  author,
  cover,
  link,
  totalPages,
}: Book) {
  if (typeof id !== 'string' || !/^(yes24|apple-books):[1-9]\d*$/.test(id))
    return null;
  const [source, item] = id.split(':');
  return parseSelection({
    type: 'daylight.selectBook.v1',
    source,
    book: {
      itemId: Number(item),
      title,
      author,
      coverUrl: cover,
      link,
      totalPages,
    },
  });
}
export async function saveBook(
  input: unknown,
  month: string,
  read: () => string | null,
  write: (raw: string) => void | Promise<void>,
) {
  const parsed = parseSelection({
    ...(input as object),
    type: 'daylight.selectBook.v1',
  });
  if (!parsed) return 'invalid';
  const {
    source,
    book: { itemId, title, author, coverUrl: cover, link, totalPages },
  } = parsed;
  const path = new URL(link).pathname.replace(/\/$/, '');
  if (
    source === 'yes24'
      ? path.toLowerCase() !== '/product/goods/' + itemId
      : !path.endsWith('/id' + itemId)
  )
    return 'invalid';
  const id = source + ':' + itemId;
  try {
    const books: Book[] = JSON.parse(read() ?? '[]');
    if (!Array.isArray(books)) return 'storage_error';
    if (books.some((b) => b.id === id)) return 'exists';
    const next = JSON.stringify([
      ...books,
      {
        id,
        title,
        author,
        cover,
        link,
        totalPages,
        addedMonth: month,
        updatedAt: Date.now(),
      },
    ]);
    await write(next);
    return read() === next ? 'added' : 'storage_error';
  } catch {
    return 'storage_error';
  }
}

// One-shot transfers within the tab navigator. Keep book details out of deep links.
export const villageTransfer: {
  month?: string;
  compose?: NonNullable<ReturnType<typeof publicBook>>;
  reveal?: string;
  picker?: { section: 'browse' | 'search'; locale: AppLocale };
  returnToBook?: string;
} = {};
