import { publicBook, request, saveBook } from './village';
import cases from './village.contract.json';

test('v1 accepts only this visit and the expected namespace', () => {
  for (const [action, message] of Object.entries(cases))
    expect(request(JSON.stringify(message), 'visit')?.action).toBe(action);
  for (const raw of [
    '{',
    JSON.stringify(cases.pick),
    JSON.stringify({
      ...cases.pick,
      viewId: 'next',
      type: 'daylight.selectBook.v1',
    }),
  ])
    expect(request(raw, 'next')).toBeUndefined();
});
test('saving twice preserves private notes and rejects bad ids or unreadable storage', async () => {
  const first = {
    id: 'yes24:252513',
    title: '설국',
    author: 'author',
    cover: '',
    link: cases.save.payload.book.link,
    review: 'PRIVATE',
    reading: { days: {}, status: 'reading' as const },
  };
  expect(JSON.stringify(publicBook(first))).not.toContain('PRIVATE');
  let data = JSON.stringify([first]);
  const add = (payload: unknown) =>
    saveBook(
      payload,
      '2026-12',
      () => data,
      (raw) => {
        data = raw;
      },
    );
  expect(await add(cases.save.payload)).toBe('exists');
  const apple = {
    source: 'apple-books',
    book: {
      itemId: 731597025,
      title: 'Bad Feminist',
      link: 'https://books.apple.com/us/book/bad-feminist/id731597025',
    },
  };
  expect(
    await saveBook(
      apple,
      '2026-12',
      () => data,
      async () => {
        throw Error('full');
      },
    ),
  ).toBe('storage_error');
  expect(await add(apple)).toBe('added');
  expect(await add(apple)).toBe('exists');
  expect(await add({ ...apple, book: { ...apple.book, itemId: 4 } })).toBe(
    'invalid',
  );
  expect(JSON.parse(data)).toHaveLength(2);
  expect(JSON.parse(data)[0]).toEqual(first);
  data = '{';
  expect(await add(apple)).toBe('storage_error');
  expect(data).toBe('{');
});

test('two successive saves preserve edition metadata and never import private data', async () => {
  let raw: string | null = null;
  const add = (input: unknown) =>
    saveBook(
      input,
      '2026-12',
      () => raw,
      async (data) => {
        raw = data;
      },
    );
  const yes = cases.save.payload;
  expect(await add(yes)).toBe('added');
  const apple = {
    source: 'apple-books',
    book: {
      ...yes.book,
      link: 'https://books.apple.com/us/book/test/id252513',
      coverUrl: 'https://is1-ssl.mzstatic.com/image.jpg',
      review: 'PRIVATE',
      totalPages: 179,
    },
  };
  expect(await add(apple)).toBe('added');
  expect(await add(yes)).toBe('exists');
  const items = JSON.parse(raw ?? '[]');
  expect(items.map((b: { id: string }) => b.id)).toEqual([
    'yes24:252513',
    'apple-books:252513',
  ]);
  expect(items[1]).toMatchObject({
    cover: apple.book.coverUrl,
    totalPages: 179,
    addedMonth: '2026-12',
  });
  expect(raw).not.toContain('PRIVATE');
  expect(await add({ ...apple, source: 'yes24' })).toBe('invalid');
});
test('rejects malformed, stale and oversized bridge messages', () => {
  for (const m of [
    { ...cases.pick, type: [cases.pick.type] },
    { ...cases.pick, requestId: '' },
    { ...cases.pick, payload: [] },
    { ...cases.pick, payload: { junk: 'x'.repeat(13000) } },
    { ...cases.ready, viewId: 'visit' },
  ]) {
    expect(request(JSON.stringify(m), 'visit')).toBeUndefined();
  }
});
