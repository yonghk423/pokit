import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { getHeroAiAuthClient } from '@shared/lib/supabase/heroAiAuth';
import { useMusicChart } from './musicChart';

jest.mock('@shared/lib/supabase/heroAiAuth', () => ({
  getHeroAiAccessToken: jest.fn(async () => 'fixture'),
  getHeroAiAuthClient: jest.fn(),
}));

it('loads the next Korean day in an open music panel and reuses that day on reopening', async () => {
  const cacheKey = 'pokit:music-recommendations:v2:ko';
  const chart = (first: number, fetchedAt: string) => ({
    fetchedAt,
    policyVersion: 7,
    picks: Array.from({ length: 7 }, (_, index) => {
      const id = String(first + index).padStart(11, '0');
      return { id, title: 'Song ' + id, channel: 'Artist', thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` };
    }),
  });
  const before = chart(1, '2026-12-06T14:59:00Z');
  const after = chart(8, '2026-12-06T15:00:02Z');
  const invoke = jest.fn(async () => ({ data: after, error: null }));
  jest.mocked(getHeroAiAuthClient).mockReturnValue({ functions: { invoke } } as unknown as ReturnType<typeof getHeroAiAuthClient>);
  let result!: ReturnType<typeof useMusicChart>;
  let screen!: ReactTestRenderer;
  function Music({ enabled }: { enabled: boolean }) {
    result = useMusicChart('ko', enabled);
    return null;
  }
  jest.useFakeTimers({ now: new Date('2026-12-06T14:59:45Z') });
  localStorageClient.setJson(cacheKey, before);
  try {
    await act(async () => { screen = create(<Music enabled />); });
    expect(result.chart).toEqual(before);
    expect(invoke).not.toHaveBeenCalled();

    await act(async () => { jest.advanceTimersByTime(30_000); });
    expect(result.chart).toEqual(after);
    expect(invoke).toHaveBeenCalledWith('music-recommendations', expect.objectContaining({ body: { locale: 'ko', count: 7 } }));
    expect(localStorageClient.getJson(cacheKey)).toEqual(after);

    await act(async () => { screen.update(<Music enabled={false} />); });
    await act(async () => { screen.update(<Music enabled />); });
    expect(result.chart).toEqual(after);
    expect(invoke).toHaveBeenCalledTimes(1);
  } finally {
    act(() => screen?.unmount());
    localStorageClient.removeItem(cacheKey);
    jest.useRealTimers();
  }
});
