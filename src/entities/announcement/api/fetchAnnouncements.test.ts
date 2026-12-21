import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { getSupabaseClient } from '@shared/lib/supabase';
import { fetchAnnouncements, getDailyAnnouncements } from './fetchAnnouncements';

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

it('shares one summary request across simultaneous readers, restarts and language changes until local midnight', async () => {
  order.mockResolvedValue({ data: [update, english], error: null });
  const [home, badge, settings] = await Promise.all([
    getDailyAnnouncements('ko'), getDailyAnnouncements('ko'), getDailyAnnouncements('ja'),
  ]);
  expect(home[0].id).toBe(update.id);
  expect(badge).toEqual(home);
  expect(settings[0].id).toBe(english.id);
  expect(query.select.mock.calls[0][0]).not.toMatch(/body|link_url/);
  jest.setSystemTime(new Date(2026, 11, 21, 23, 59));
  expect(await getDailyAnnouncements('en')).toEqual(settings);
  expect(order).toHaveBeenCalledTimes(1);
  jest.setSystemTime(new Date(2026, 11, 22, 0, 0));
  await getDailyAnnouncements('ko');
  expect(order).toHaveBeenCalledTimes(2);
});

it('always reads details on explicit opens and replaces the daily summary even when the list is empty', async () => {
  order.mockResolvedValueOnce({ data: [], error: null })
    .mockResolvedValueOnce({ data: [detail, english], error: null })
    .mockResolvedValueOnce({ data: [], error: null });
  expect(await getDailyAnnouncements('ko')).toEqual([]);
  expect(await getDailyAnnouncements('ko')).toEqual([]);
  expect(await fetchAnnouncements('ko')).toMatchObject({ ok: true, items: [{ body: detail.body }] });
  expect(query.in).toHaveBeenCalledWith('locale', ['ko', 'en']);
  const cached = await getDailyAnnouncements('ko');
  expect(cached[0].id).toBe(update.id);
  expect(cached[0]).not.toHaveProperty('body');
  expect(await fetchAnnouncements('ko')).toEqual({ ok: true, items: [] });
  expect(await getDailyAnnouncements('ko')).toEqual([]);
  expect(order).toHaveBeenCalledTimes(3);
});

it('uses a manual open as the daily check and filters expired cached items locally', async () => {
  order.mockResolvedValueOnce({ data: [{ ...detail, expires_at: new Date(2026, 11, 21, 11).toISOString() }, english], error: null });
  await fetchAnnouncements('ko');
  expect((await getDailyAnnouncements('ko'))[0].id).toBe(update.id);
  jest.setSystemTime(new Date(2026, 11, 21, 11));
  expect((await getDailyAnnouncements('ko'))[0].id).toBe(english.id);
  expect(order).toHaveBeenCalledTimes(1);
});

it('does not overwrite a manual refresh with an older automatic response', async () => {
  let resolve!: (value: unknown) => void;
  order.mockReturnValueOnce(new Promise(done => { resolve = done; }))
    .mockResolvedValueOnce({ data: [detail], error: null });
  const automatic = getDailyAnnouncements('ko');
  await fetchAnnouncements('ko');
  resolve({ data: [], error: null });
  expect((await automatic)[0].id).toBe(update.id);
  expect((await getDailyAnnouncements('ko'))[0].id).toBe(update.id);
  expect(order).toHaveBeenCalledTimes(2);
});

it('does not repeatedly retry on foreground entry while offline, but allows an explicit retry', async () => {
  order.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ data: [detail], error: null });
  expect(await getDailyAnnouncements('ko')).toEqual([]);
  expect(await getDailyAnnouncements('ko')).toEqual([]);
  expect(order).toHaveBeenCalledTimes(1);
  expect(await fetchAnnouncements('ko')).toMatchObject({ ok: true, items: [{ id: update.id }] });
  expect((await getDailyAnnouncements('ko'))[0].id).toBe(update.id);
  expect(order).toHaveBeenCalledTimes(2);
});
