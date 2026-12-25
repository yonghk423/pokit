import { createHash, randomUUID } from 'node:crypto';
import { uuid } from 'expo-modules-core';
import { dismissAuthSession, openAuthSessionAsync, WebBrowserResultType } from 'expo-web-browser';
import { villageLogin, villageLogout } from './villageSocial';

const mockGrant = jest.fn().mockResolvedValue(undefined);
const mockForget = jest.fn().mockResolvedValue(undefined);
jest.mock('./villageApple', () => ({
  rememberAppleGrant: (...args: unknown[]) => mockGrant(...args),
  forgetAppleGrant: (...args: unknown[]) => mockForget(...args),
}));
const mockReader = jest.fn();
const mockAuth = {
  linkIdentity: jest.fn(), signInWithOAuth: jest.fn(), setSession: jest.fn(),
  signOut: jest.fn(),
};
jest.mock('expo-web-browser', () => ({ dismissAuthSession: jest.fn(), openAuthSessionAsync: jest.fn(), WebBrowserResultType: { CANCEL: 'cancel' } }));
jest.mock('./villageAuth', () => ({
  getVillageAuthClient: () => ({ auth: mockAuth }),
  currentVillageUser: () => mockReader(),
}));
jest.mock('@shared/config/supabase', () => ({
  getSupabaseUrl: () => 'https://example.supabase.co',
  getSupabasePublishableKey: () => 'sb_publishable_test',
}));
const oauth = jest.mocked(openAuthSessionAsync);
const guest = { id: 'old', is_anonymous: true };
const signedIn = (provider: string) => ({ id: 'social-user', is_anonymous: false, identities: [{ provider }] });
const start = { data: { url: 'https://example.supabase.co/auth/v1/authorize' } };
const request = jest.fn();
let verified = signedIn("google");
const original = global.fetch;
beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(uuid, 'v4').mockImplementation(randomUUID);
  mockReader.mockResolvedValue(guest);
  mockAuth.signInWithOAuth.mockResolvedValue(start);
  verified = signedIn('google');
  mockAuth.setSession.mockImplementation(async () => ({ data: { user: verified } }));
  mockAuth.signOut.mockResolvedValue({});
  global.fetch = request.mockImplementation(async (url: string) => ({
    ok: true, json: async () => url.endsWith('/settings') ? { external: { google: true, apple: true } }
      : url.endsWith('/user') ? verified : { access_token: 'test-access', refresh_token: 'test-refresh', provider_refresh_token: 'provider-only' },
  }));
  oauth.mockResolvedValue({ type: 'success', url: 'pokit://village-auth/callback?code=once' });
});
afterEach(() => { global.fetch = original; jest.restoreAllMocks(); });

it.each(['google', 'apple'])('uses OAuth for %s even if a guest session was present', async provider => {
  verified = signedIn(provider);
  expect(await villageLogin(provider)).toBe('ok');
  const [input] = mockAuth.signInWithOAuth.mock.calls[0];
  const exchange = JSON.parse(request.mock.calls[1][1].body);
  expect(exchange.auth_code).toBe('once');
  expect(input.provider).toBe(provider);
  if (provider === 'apple') expect(mockGrant).toHaveBeenCalledWith('social-user', 'provider-only');
  else expect(mockGrant).not.toHaveBeenCalled();
  expect(input.options.queryParams).toEqual({
    code_challenge: createHash('sha256').update(exchange.code_verifier).digest('base64url'),
    code_challenge_method: 's256',
  });
  expect(mockAuth.linkIdentity).not.toHaveBeenCalled();
  expect(mockAuth.setSession).toHaveBeenCalledWith({access_token:'test-access',refresh_token:'test-refresh'});
});
it('uses the same login on a new installation', async () => {
  mockReader.mockResolvedValue(null);
  expect(await villageLogin('google')).toBe('ok');
  expect(mockAuth.signInWithOAuth).toHaveBeenCalledTimes(1);
  expect(mockAuth.linkIdentity).not.toHaveBeenCalled();
});
it('rejects untrusted providers, redirects and concurrent account changes', async () => {
  for (const provider of ['other', 'email', 'anonymous']) expect(await villageLogin(provider)).toBe('failed');
  mockReader.mockResolvedValueOnce(signedIn('google'));
  expect(await villageLogin('google')).toBe('failed');
  expect(oauth).not.toHaveBeenCalled();
  oauth.mockResolvedValueOnce({type:'success',url:'pokit://wrong/callback?code=once'});
  expect(await villageLogin('google')).toBe('failed');
  expect(request).toHaveBeenCalledTimes(1);
  mockReader.mockResolvedValueOnce(null).mockResolvedValueOnce(signedIn('apple'));
  expect(await villageLogin('google')).toBe('failed');
  expect(mockAuth.setSession).not.toHaveBeenCalled();
  expect(mockAuth.signOut).not.toHaveBeenCalled();
});
it.each([signedIn('email'), signedIn('apple'), {...signedIn('google'), is_anonymous: true}])(
  'never saves an unauthorised identity after Google login %j', async user => {
    verified = user;
    expect(await villageLogin('google')).toBe('failed');
    expect(mockAuth.setSession).not.toHaveBeenCalled();
  },
);
it('never switches or links accounts on cancellation or a provider error', async () => {
  oauth.mockResolvedValueOnce({type:WebBrowserResultType.CANCEL});
  expect(await villageLogin('google')).toBe('cancelled');
  oauth.mockResolvedValueOnce({type:'success',url:'pokit://village-auth/callback#error_code=identity_already_exists'});
  expect(await villageLogin('google')).toBe('failed');
  expect(await villageLogout(guest.id)).toBe('failed');
  expect(mockAuth.signOut).not.toHaveBeenCalled();
  expect(mockAuth.setSession).not.toHaveBeenCalled();
  expect(mockAuth.linkIdentity).not.toHaveBeenCalled();
});
it('signs out only the current social session', async () => {
  mockReader.mockResolvedValue(signedIn('apple'));
  expect(await villageLogout('another')).toBe('failed');
  expect(await villageLogout('social-user')).toBe('ok');
  expect(mockAuth.signOut).toHaveBeenCalledTimes(1);
  expect(mockForget).toHaveBeenCalledWith('social-user');
  expect(mockAuth.signOut).toHaveBeenCalledWith({scope:'local'});
});

it('recovers after a stalled OAuth start and ignores a late authorization URL', async () => {
  jest.useFakeTimers();
  try {
    let late!: (value: typeof start) => void;
    mockAuth.signInWithOAuth.mockImplementationOnce(() => new Promise(resolve => { late = resolve; }));
    const stalled = villageLogin('google');
    await jest.advanceTimersByTimeAsync(12500);
    expect(await stalled).toBe('failed');
    late(start);
    await Promise.resolve();
    expect(oauth).not.toHaveBeenCalled();
    expect(await villageLogin('google')).toBe('ok');
  } finally { jest.useRealTimers(); }
});

it('closes a stalled provider sheet and allows the next login', async () => {
  jest.useFakeTimers();
  try {
    oauth.mockImplementationOnce(() => new Promise(() => {}));
    const attempt = villageLogin('google');
    await jest.advanceTimersByTimeAsync(210001);
    expect(await attempt).toBe('failed');
    expect(dismissAuthSession).toHaveBeenCalledTimes(1);
    expect(mockAuth.setSession).not.toHaveBeenCalled();
    expect(await villageLogin('google')).toBe('ok');
  } finally { jest.useRealTimers(); }
});
