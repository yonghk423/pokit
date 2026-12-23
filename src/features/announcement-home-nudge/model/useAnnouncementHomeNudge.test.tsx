import { useEffect } from 'react';
import { AppState } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { fetchAnnouncements } from '@entities/announcement';
import { getSupabaseClient } from '@shared/lib/supabase';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { useAnnouncementHomeNudge } from './useAnnouncementHomeNudge';
import { useAnnouncementRefreshOnAppOpen } from './useAnnouncementRefreshWhileVisible';
import { useHasUnreadAnnouncements } from './useHasUnreadAnnouncements';

jest.mock('expo-router', () => ({
  useFocusEffect: (callback: () => void) => jest.requireActual<typeof import('react')>('react').useEffect(callback, [callback]),
}));
jest.mock('@shared/lib/supabase', () => ({ getSupabaseClient: jest.fn(), isSupabaseConfigured: () => true }));
jest.mock('@shared/lib/i18n', () => ({ useAppLocaleStore: () => 'ko' }));
jest.mock('@shared/lib/app-version/nativeAppVersion', () => ({ getNativeAppVersion: () => '2.6.1' }));
jest.mock('@shared/lib/support', () => ({ getAppStoreListingUrl: () => 'app-store' }));
jest.mock('@shared/lib/storage', () => jest.requireActual('@shared/lib/storage/announcementReadStorage'));

it('checks once on launch and each true resume, even off the home tab, without polling', async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 21, 9) });
  jest.clearAllMocks();
  localStorageClient.removeItem('pokit:announcements:daily-v1');
  const row = {
    id: 'installed', title: 'Daylight 2.6.1', priority: 'important', locale: 'ko',
    published_at: '2026-12-21T00:00:00Z', expires_at: null,
  };
  const update = { ...row, id: 'new', title: 'Daylight 2.6.2' };
  const order = jest.fn()
    .mockResolvedValueOnce({ data: [row], error: null })
    .mockResolvedValueOnce({ data: [update], error: null })
    .mockResolvedValueOnce({ data: [update], error: null })
    .mockResolvedValueOnce({ data: [{ ...row, id: 'next', title: 'Daylight 2.6.3' }], error: null })
    .mockResolvedValueOnce({ data: [], error: null });
  const query = { select: jest.fn().mockReturnThis(), in: jest.fn().mockReturnThis(), order };
  const channel = jest.fn();
  jest.mocked(getSupabaseClient).mockReturnValue({ from: () => query, channel } as unknown as ReturnType<typeof getSupabaseClient>);

  let home!: ReturnType<typeof useAnnouncementHomeNudge>;
  let unread = false;
  function Root({ showHome = true }) {
    useAnnouncementRefreshOnAppOpen(true);
    return showHome ? <Home /> : null;
  }
  function Home() {
    const state = useAnnouncementHomeNudge();
    const badge = useHasUnreadAnnouncements('ko');
    useEffect(() => { home = state; unread = badge; });
    return null;
  }
  let tree!: ReactTestRenderer;
  try {
    await act(async () => { tree = create(<Root />); });
    expect(home.visible).toBe(false);
    const onAppState = jest.mocked(AppState.addEventListener).mock.calls.at(-1)![1];
    await act(async () => {
      jest.advanceTimersByTime(60 * 60_000);
      onAppState('inactive');
      onAppState('active');
    });
    expect(order).toHaveBeenCalledTimes(1);
    expect(channel).not.toHaveBeenCalled();

    const resume = () => {
      onAppState('background');
      onAppState('inactive');
      onAppState('active');
      onAppState('active');
    };
    await act(async () => resume());
    expect(order).toHaveBeenCalledTimes(2);
    expect(home.notice?.id).toBe('new');
    expect(unread).toBe(true);
    act(() => home.dismiss());
    await act(async () => resume());
    expect(home.visible).toBe(false);
    expect(unread).toBe(false);
    expect(order).toHaveBeenCalledTimes(3);

    await act(async () => tree.update(<Root showHome={false} />));
    await act(async () => resume());
    expect(order).toHaveBeenCalledTimes(4);
    await act(async () => tree.update(<Root />));
    expect(home.notice?.id).toBe('next');
    expect(order).toHaveBeenCalledTimes(4);

    await act(async () => tree.update(<Root showHome={false} />));
    await fetchAnnouncements('ko');
    await act(async () => tree.update(<Root />));
    expect(home.visible).toBe(false);
    expect(order).toHaveBeenCalledTimes(5);
  } finally {
    act(() => tree?.unmount());
    jest.useRealTimers();
  }
});
