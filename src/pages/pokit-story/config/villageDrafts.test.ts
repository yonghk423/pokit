import { draftStore } from './villageDrafts';
const draft = { nickname: '달빛', reason: '눈 내리는 밤', key: 'f'.repeat(32) };
const book = 'yes24:252513';
function device() {
  const data = new Map<string, string>();
  const storage = {
    read: async (key: string) => data.get(key) ?? null,
    write: async (key: string, value: string) => {
      data.set(key, value);
    },
    remove: async (key: string) => {
      data.delete(key);
    },
  };
  return {
    data,
    storage,
    open: (id = 'a', lang = 'ko') => draftStore(storage, id, lang),
  };
}
test('draft remains on the same reader, language and edition only, including pending publication after restart', async () => {
  const { open, data } = device();
  await open()(book, 'write', {
    ...draft,
    pending: true,
    review: 'PRIVATE',
  } as typeof draft);
  expect(await open()(book, 'read')).toEqual({ ...draft, pending: true });
  expect([...data.values()].join('')).not.toContain('PRIVATE');
  expect(await open('b')(book, 'read')).toBeNull();
  expect(await open('a', 'ja')(book, 'read')).toBeNull();
  expect(await open()('apple-books:252513', 'read')).toBeNull();
  await open()(book, 'clear');
  expect(await open()(book, 'read')).toBeNull();
});
test('expired drafts are purged during next access even for a different book', async () => {
  const { open, data } = device();
  const clock = jest.spyOn(Date, 'now').mockReturnValue(0);
  try {
    await open()(book, 'write', draft);
    clock.mockReturnValue(7 * 86400000);
    await open()('apple-books:1', 'read');
    expect([...data.values()].join('')).not.toContain(draft.reason);
  } finally {
    clock.mockRestore();
  }
});
test('a queued clear wins over pending autosaves and a failed write is recoverable', async () => {
  const { open, storage } = device();
  const access = open();
  await Promise.all([access(book, 'write', draft), access(book, 'clear')]);
  expect(await access(book, 'read')).toBeNull();
  const fail = jest
    .spyOn(storage, 'write')
    .mockRejectedValueOnce(Error('full'));
  await expect(access(book, 'write', draft)).rejects.toThrow('full');
  fail.mockRestore();
  await expect(access('not-an-edition', 'read')).rejects.toThrow();
  await expect(
    access(book, 'write', { ...draft, reason: 'a'.repeat(1025) }),
  ).rejects.toThrow();
  await access(book, 'write', { ...draft, postId: '3', version: 2 });
  expect(await access(book, 'read')).toMatchObject({ version: 2, postId: '3' });
});
