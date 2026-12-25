import { createClient } from '@supabase/supabase-js';
import { currentVillageUser, ensureVillageUserId, getVillageAuthClient } from './villageAuth';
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

it('opens the existing project, Keychain service and chunked session using the original key', async () => {
  const key = 'pokit:hero-ai-auth-v1';
  const base = 'pokit.hero-ai-auth.v1/hero-auth-v1.example.supabase.co.' +
    '70-6f-6b-69-74-3a-68-65-72-6f-2d-61-69-2d-61-75-74-68-2d-76-31';
  mockKeychain.set(base, JSON.stringify({ revision: '123-abc', count: 2 }));
  const raw = JSON.stringify(session);
  mockKeychain.set(base + '.123-abc.0', raw.slice(0, 20));
  mockKeychain.set(base + '.123-abc.1', raw.slice(20));

  expect(getVillageAuthClient()).toBe(getVillageAuthClient());
  expect(createClient).toHaveBeenCalledTimes(1);
  const [url, , options] = jest.mocked(createClient).mock.calls[0];
  expect(url).toBe('https://example.supabase.co');
  expect(options?.auth).toMatchObject({
    storageKey: key, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false,
  });
  const stored = await options?.auth?.storage?.getItem(key);
  expect(stored).toBe(raw);
  mockAuth.getSession.mockResolvedValue({ data: { session: JSON.parse(stored ?? 'null') }, error: null });
  expect(await ensureVillageUserId()).toBe(session.user.id);
  expect(mockAuth.signInAnonymously).not.toHaveBeenCalled();
});

it('does not replace an identity on session read failure and allows recovery on retry', async () => {
  mockAuth.getSession.mockResolvedValueOnce({ ...missing, error: new Error('offline') });
  await expect(ensureVillageUserId()).rejects.toThrow('offline');
  mockAuth.getSession.mockResolvedValueOnce({ data: { session }, error: null });
  expect(await ensureVillageUserId()).toBe(session.user.id);
  expect(mockAuth.signInAnonymously).not.toHaveBeenCalled();
});

it('does not overwrite a partially restored session with a new anonymous account', async () => {
  mockAuth.getSession.mockResolvedValueOnce({ data: { session: { user: null } }, error: null });
  await expect(ensureVillageUserId()).rejects.toThrow('auth_unavailable');
  expect(mockAuth.signInAnonymously).not.toHaveBeenCalled();
});

it('does not sign up for a read-only check and creates one user across simultaneous first opens', async () => {
  mockAuth.getSession.mockResolvedValue(missing);
  expect(await currentVillageUser()).toBeNull();
  expect(mockAuth.signInAnonymously).not.toHaveBeenCalled();
  mockAuth.signInAnonymously.mockResolvedValue({ data: { session }, error: null });
  expect(await Promise.all([ensureVillageUserId(), ensureVillageUserId()])).toEqual([session.user.id, session.user.id]);
  expect(mockAuth.signInAnonymously).toHaveBeenCalledTimes(1);
});

it('retired services cannot read Village credentials or start a session', async () => {
  await expect(getHeroAiAccessToken()).rejects.toThrow('unavailable');
  expect(getHeroAiAuthClient).toThrow('unavailable');
  expect(mockAuth.getSession).not.toHaveBeenCalled();
  expect(mockAuth.signInAnonymously).not.toHaveBeenCalled();
});
