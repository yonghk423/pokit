import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { getSupabaseClient } from '@shared/lib/supabase';
import { fetchAnnouncements, getAnnouncementSummaries, prepareAnnouncementSummaries } from './fetchAnnouncements';

jest.mock('@shared/lib/supabase', () => ({ getSupabaseClient: jest.fn(), isSupabaseConfigured: () => true }));
const order = jest.fn();
const query = { select: jest.fn().mockReturnThis(), in: jest.fn().mockReturnThis(), order };
const update = {
  id: 'ko-1', locale: 'ko', title: 'Daylight 2.5.46', priority: 'important',
  published_at: '2026-12-20T00:00:00Z', expires_at: null,
};
const english = { ...update, id: 'en-1', locale: 'en' };
const detail = { ...update, body: '업데이트 본문', link_url: null };

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 11, 21, 9) });
  jest.clearAllMocks();
  order.mockReset();
  localStorageClient.removeItem('pokit:announcements:daily-v1');
  jest.mocked(getSupabaseClient).mockReturnValue({ from: () => query } as unknown as ReturnType<typeof getSupabaseClient>);
});
afterEach(() => { jest.useRealTimers(); });

it('ignores a same-day cache from the previous build and shares one request across readers', async () => {
  localStorageClient.setJson('pokit:announcements:daily-v1', { checkedOn: new Date().toDateString(), items: [] });
  order.mockResolvedValue({ data: [update, english], error: null });
  const [home, badge, settings] = await Promise.all([
    getAnnouncementSummaries('ko'), getAnnouncementSummaries('ko'), getAnnouncementSummaries('ja'),
  ]);
  expect(home[0].id).toBe(update.id);
  expect(badge).toEqual(home);
  expect(settings[0].id).toBe(english.id);
  expect(query.select.mock.calls[0][0]).not.toMatch(/body|link_url/);
  jest.setSystemTime(new Date(2026, 11, 21, 23, 59));
  expect(await getAnnouncementSummaries('en')).toEqual(settings);
  expect(order).toHaveBeenCalledTimes(1);
  await prepareAnnouncementSummaries({ resume: true });
  await getAnnouncementSummaries('ko');
  expect(order).toHaveBeenCalledTimes(2);
});

it('always reads details on explicit opens and replaces the cached summary even when the list is empty', async () => {
  order.mockResolvedValueOnce({ data: [], error: null })
    .mockResolvedValueOnce({ data: [detail, english], error: null })
    .mockResolvedValueOnce({ data: [], error: null });
  await prepareAnnouncementSummaries({ resume: true });
  expect(await getAnnouncementSummaries('ko')).toEqual([]);
  expect(await fetchAnnouncements('ko')).toMatchObject({ ok: true, items: [{ body: detail.body }] });
  expect(query.in).toHaveBeenCalledWith('locale', ['ko', 'en']);
  const cached = await getAnnouncementSummaries('ko');
  expect(cached[0].id).toBe(update.id);
  expect(cached[0]).not.toHaveProperty('body');
  expect(await fetchAnnouncements('ko')).toEqual({ ok: true, items: [] });
  expect(await getAnnouncementSummaries('ko')).toEqual([]);
  expect(order).toHaveBeenCalledTimes(3);
});

it('shares a manual refresh and filters expired cached items locally', async () => {
  order.mockResolvedValueOnce({ data: [{ ...detail, expires_at: new Date(2026, 11, 21, 11).toISOString() }, english], error: null });
  await fetchAnnouncements('ko');
  expect((await getAnnouncementSummaries('ko'))[0].id).toBe(update.id);
  jest.setSystemTime(new Date(2026, 11, 21, 11));
  expect((await getAnnouncementSummaries('ko'))[0].id).toBe(english.id);
  expect(order).toHaveBeenCalledTimes(1);
});

it('does not overwrite a manual refresh with an older automatic response', async () => {
  let resolve!: (value: unknown) => void;
  order.mockReturnValueOnce(new Promise(done => { resolve = done; }))
    .mockResolvedValueOnce({ data: [detail], error: null });
  void prepareAnnouncementSummaries({ resume: true });
  const automatic = getAnnouncementSummaries('ko');
  await fetchAnnouncements('ko');
  resolve({ data: [], error: null });
  expect((await automatic)[0].id).toBe(update.id);
  expect((await getAnnouncementSummaries('ko'))[0].id).toBe(update.id);
  expect(order).toHaveBeenCalledTimes(2);
});

it('keeps the last successful result offline and retries on the next foreground entry', async () => {
  order.mockResolvedValueOnce({ data: [update], error: null })
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ data: [], error: null });
  await prepareAnnouncementSummaries({ resume: true });
  await prepareAnnouncementSummaries({ resume: true });
  expect((await getAnnouncementSummaries('ko'))[0].id).toBe(update.id);
  expect(order).toHaveBeenCalledTimes(2);
  await prepareAnnouncementSummaries({ resume: true });
  expect(await getAnnouncementSummaries('ko')).toEqual([]);
  expect(order).toHaveBeenCalledTimes(3);
});

it('ignores late responses from the previous foreground session', async () => {
  let resolve!: (value: unknown) => void;
  order.mockReturnValueOnce(new Promise(done => { resolve = done; }))
    .mockResolvedValueOnce({ data: [update], error: null });
  const previous = prepareAnnouncementSummaries({ resume: true });
  await prepareAnnouncementSummaries({ resume: true });
  resolve({ data: [], error: null });
  await previous;
  expect((await getAnnouncementSummaries('ko'))[0].id).toBe(update.id);
});
