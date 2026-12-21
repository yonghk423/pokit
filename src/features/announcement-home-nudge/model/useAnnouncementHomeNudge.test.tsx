import { useEffect } from 'react';
import { AppState } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { fetchAnnouncements } from '@entities/announcement';
import { getSupabaseClient } from '@shared/lib/supabase';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { useAnnouncementHomeNudge } from './useAnnouncementHomeNudge';

jest.mock('expo-router', () => ({
  useFocusEffect: (callback: () => void) => jest.requireActual<typeof import('react')>('react').useEffect(callback, [callback]),
}));
jest.mock('@shared/lib/supabase', () => ({ getSupabaseClient: jest.fn(), isSupabaseConfigured: () => true }));
jest.mock('@shared/lib/i18n', () => ({ useAppLocaleStore: () => 'ko' }));
jest.mock('@shared/lib/app-version/nativeAppVersion', () => ({ getNativeAppVersion: () => '2.5.46' }));
jest.mock('@shared/lib/support', () => ({ getAppStoreListingUrl: () => 'app-store' }));
jest.mock('@shared/lib/storage', () => jest.requireActual('@shared/lib/storage/announcementReadStorage'));

it('keeps the version and read filters on the home popup without polling or connecting to Realtime', async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 21, 9) });
  jest.clearAllMocks();
  localStorageClient.removeItem('pokit:announcements:daily-v1');
  const row = {
    id: 'installed', title: 'Daylight 2.5.46', priority: 'important', locale: 'ko',
    published_at: '2026-12-21T00:00:00Z', expires_at: null,
  };
  const order = jest.fn()
    .mockResolvedValueOnce({ data: [row], error: null })
    .mockResolvedValueOnce({ data: [{ ...row, id: 'new', title: 'Daylight 2.5.47', body: 'Update', link_url: null }], error: null })
    .mockResolvedValueOnce({ data: [{ ...row, id: 'next', title: 'Daylight 2.5.48' }], error: null });
  const query = { select: jest.fn().mockReturnThis(), in: jest.fn().mockReturnThis(), order };
  const channel = jest.fn();
  jest.mocked(getSupabaseClient).mockReturnValue({ from: () => query, channel } as unknown as ReturnType<typeof getSupabaseClient>);

  let home!: ReturnType<typeof useAnnouncementHomeNudge>;
  function Home() {
    const state = useAnnouncementHomeNudge();
    useEffect(() => { home = state; });
    return null;
  }
  let tree!: ReactTestRenderer;
  try {
    await act(async () => { tree = create(<Home />); });
    expect(home.visible).toBe(false);
    const onAppState = jest.mocked(AppState.addEventListener).mock.calls.at(-1)![1];
    await act(async () => {
      jest.advanceTimersByTime(60 * 60_000);
      onAppState('background');
      onAppState('active');
    });
    expect(order).toHaveBeenCalledTimes(1);
    expect(channel).not.toHaveBeenCalled();

    act(() => tree.unmount());
    await fetchAnnouncements('ko');
    await act(async () => { tree = create(<Home />); });
    expect(home.notice?.id).toBe('new');
    act(() => home.dismiss());
    const resume = jest.mocked(AppState.addEventListener).mock.calls.at(-1)![1];
    await act(async () => resume('active'));
    expect(home.visible).toBe(false);
    expect(order).toHaveBeenCalledTimes(2);

    jest.setSystemTime(new Date(2026, 11, 22, 8));
    await act(async () => resume('active'));
    expect(home.notice?.id).toBe('next');
    expect(order).toHaveBeenCalledTimes(3);
  } finally {
    act(() => tree?.unmount());
    jest.useRealTimers();
  }
});
