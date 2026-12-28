import type { Book } from '@entities/day-plan/lib/libraryBooks';
import type { AppLocale } from '@shared/lib/i18n';

// Use the same edition IDs as the picker so a later selection keeps the reader's notes.
const editions = {
  ko: {
    id: 'yes24:92901787', title: '어린 왕자', author: '생텍쥐페리 저/전성자 역', totalPages: 144,
    link: 'https://www.yes24.com/product/goods/92901787',
    cover: 'https://image.yes24.com/goods/92901787/L',
  },
  en: {
    id: 'apple-books:1602696214', title: 'The Little Prince', author: 'Antoine de Saint-Exupéry',
    link: 'https://books.apple.com/us/book/id1602696214',
    cover: 'https://is1-ssl.mzstatic.com/image/thumb/Publication116/v4/7a/44/22/7a4422b4-7a14-685d-4282-2883c6c14605/9780547761404.jpg/600x600bb.jpg',
  },
  ja: {
    id: 'apple-books:1208060988', title: '星の王子さま', author: 'サン=テグジュペリ & 河野万里子',
    link: 'https://books.apple.com/jp/book/id1208060988',
    cover: 'https://is1-ssl.mzstatic.com/image/thumb/Publication126/v4/fc/0f/a8/fc0fa86b-2565-1072-cf9b-b44764ce4804/BT000042703100100101900209.jpg/600x600bb.jpg',
  },
  'zh-TW': {
    id: 'apple-books:1521979081', title: '小王子', author: '安東尼·聖艾修伯里',
    link: 'https://books.apple.com/us/book/id1521979081',
    cover: 'https://is1-ssl.mzstatic.com/image/thumb/Publication124/v4/9a/41/22/9a4122b5-9a9b-16f4-642a-05baabc8e56a/cover.png/600x600bb.jpg',
  },
} satisfies Record<AppLocale, Book>;

export function libraryStarterBook(locale: AppLocale, month: string): Book {
  // Leave updatedAt unset so a restored copy with real notes wins on merge.
  return { ...editions[locale], addedMonth: month, tutorial: true };
}
