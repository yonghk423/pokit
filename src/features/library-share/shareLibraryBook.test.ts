import { Platform, Share } from 'react-native';
import { shareLibraryBook } from './shareLibraryBook';

const book = { title: '책 제목', author: '저자', link: 'https://books.apple.com/jp/book/id123' };

afterEach(() => jest.restoreAllMocks());

it.each(['ios', 'android'] as const)('passes the exact book link to the %s share sheet', async os => {
  jest.replaceProperty(Platform, 'OS', os);
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction });
  await shareLibraryBook(book);
  expect(share).toHaveBeenCalledWith({ title: book.title, message: '책 제목\n저자\n' + book.link });
});

it('shares the title alone when a book has no author or link', async () => {
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.dismissedAction });
  await shareLibraryBook({ title: book.title, author: '' });
  expect(share).toHaveBeenCalledWith({ title: book.title, message: book.title });
});
