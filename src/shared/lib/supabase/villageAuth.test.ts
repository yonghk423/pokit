import { villageAuthTransport } from './villageAuthRequest';
import { createClient } from '@supabase/supabase-js';
import { currentVillageUser, getVillageAuthClient } from './villageAuth';
import { getHeroAiAccessToken, getHeroAiAuthClient } from './heroAiAuth';

const mockAuth = {
  getSession: jest.fn(),
  signInAnonymously: jest.fn(),
  startAutoRefresh: jest.fn(),
  stopAutoRefresh: jest.fn(),
};
jest.mock('@supabase/supabase-js', () => ({
  createClient: jest.fn(() => ({ auth: mockAuth })),
}));
jest.mock('@shared/config/supabase', () => ({
  getSupabaseUrl: () => 'https://example.supabase.co',
  getSupabasePublishableKey: () => 'public',
}));
const mockKeychain = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string, options: { keychainService: string }) =>
    mockKeychain.get(options.keychainService + '/' + key) ?? null,
}));

const missing = { data: { session: null }, error: null };
const session = { user: { id: 'existing-user' }, access_token: 'access', refresh_token: 'refresh' };
beforeEach(() => jest.clearAllMocks());

it('uses the same secure storage for every social login', async () => {
  const key = 'pokit:village-web-account-v1';
  const base = 'pokit.hero-ai-auth.v1/hero-auth-v1.example.supabase.co.' +
    Array.from(key, c => c.charCodeAt(0).toString(16)).join('-');
  mockKeychain.set(base, JSON.stringify({ revision: '123-abc', count: 2 }));
  const raw = JSON.stringify(session);
  mockKeychain.set(base + '.123-abc.0', raw.slice(0, 20));
  mockKeychain.set(base + '.123-abc.1', raw.slice(20));

  expect(getVillageAuthClient()).toBe(getVillageAuthClient());
  expect(createClient).toHaveBeenCalledTimes(1);
  const [url, , options] = jest.mocked(createClient).mock.calls[0];
  expect(url).toBe('https://example.supabase.co');
  expect(options?.global?.fetch).toEqual(expect.any(Function));
  expect(options?.auth).toMatchObject({
    storageKey: key, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false,
  });
  const stored = await options?.auth?.storage?.getItem(key);
  expect(stored).toBe(raw);
  mockAuth.getSession.mockResolvedValue({ data: { session: JSON.parse(stored ?? 'null') }, error: null });
  expect((await currentVillageUser())?.id).toBe(session.user.id);
  expect(mockAuth.signInAnonymously).not.toHaveBeenCalled();
});

it('does not replace an identity on session read failure and allows recovery on retry', async () => {
  mockAuth.getSession.mockResolvedValueOnce({ ...missing, error: new Error('offline') });
  await expect(currentVillageUser()).rejects.toThrow('offline');
  mockAuth.getSession.mockResolvedValueOnce({ data: { session }, error: null });
  expect((await currentVillageUser())?.id).toBe(session.user.id);
  expect(mockAuth.signInAnonymously).not.toHaveBeenCalled();
});

it('does not overwrite a partially restored session with a new anonymous account', async () => {
  mockAuth.getSession.mockResolvedValueOnce({ data: { session: { user: null } }, error: null });
  await expect(currentVillageUser()).rejects.toThrow('auth_unavailable');
  expect(mockAuth.signInAnonymously).not.toHaveBeenCalled();
});

it('keeps concurrent guest visits anonymous without a new account', async () => {
  mockAuth.getSession.mockResolvedValue(missing);
  expect(await Promise.all([currentVillageUser(), currentVillageUser()])).toEqual([null, null]);
  expect(mockAuth.signInAnonymously).not.toHaveBeenCalled();
});

it('retired services cannot read Village credentials or start a session', async () => {
  await expect(getHeroAiAccessToken()).rejects.toThrow('unavailable');
  expect(getHeroAiAuthClient).toThrow('unavailable');
  expect(mockAuth.getSession).not.toHaveBeenCalled();
  expect(mockAuth.signInAnonymously).not.toHaveBeenCalled();
});

it('returns to public reading on logout without restoring another identity', async () => {
  const client = getVillageAuthClient();
  mockAuth.getSession.mockResolvedValueOnce({ data: { session }, error: null }).mockResolvedValueOnce(missing);
  expect((await currentVillageUser())?.id).toBe('existing-user');
  expect(await currentVillageUser()).toBeNull();
  expect(getVillageAuthClient()).toBe(client);
  expect(mockAuth.signInAnonymously).not.toHaveBeenCalled();
});

it('aborts stalled SDK session validation without shortening deletion requests', async () => {
  const previous = global.fetch;
  const request = jest.fn(() => new Promise<Response>(() => {}));
  global.fetch = request;
  jest.useFakeTimers();
  try {
    const sdk = villageAuthTransport('https://example.supabase.co/');
    const failed = expect(sdk('https://example.supabase.co/auth/v1/user')).rejects.toThrow('auth_timeout');
    expect(request).toHaveBeenCalledWith(expect.any(String), { signal: expect.objectContaining({ aborted: false }) });
    await jest.advanceTimersByTimeAsync(12001);
    await failed;
    expect(request).toHaveBeenCalledWith(expect.any(String), { signal: expect.objectContaining({ aborted: true }) });
    const endpoint = 'https://example.supabase.co/functions/v1/village-apple-delete';
    const response = {} as Response;
    request.mockResolvedValueOnce(response);
    expect(await sdk(endpoint, { method: 'POST' })).toBe(response);
    expect(request).toHaveBeenLastCalledWith(endpoint, { method: 'POST' });
  } finally { global.fetch = previous; jest.useRealTimers(); }
});
