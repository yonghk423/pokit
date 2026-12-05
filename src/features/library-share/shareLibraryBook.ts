import { Share } from 'react-native';
import type { Book } from '@entities/day-plan/lib/libraryBooks';

export async function shareLibraryBook({ title, author, link }: Pick<Book, 'title' | 'author' | 'link'>) {
  const url = link && /^https?:\/\//i.test(link) ? link : undefined;

  const message = [title, author, url].filter(Boolean).join('\n');
  await Share.share({ title, message });
}
