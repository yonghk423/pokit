import {
  deleteMyDaylightAccount,
  deviceDrafts,
  localReaderKey,
  useVillageAccount,
} from './villageAccount';
import { draftStore } from './villageDrafts';
import { request } from './village';

const mockSecure = new Map<string, string>();
const mockGetSession = jest.fn();
const mockRpc = jest.fn();
const mockAppleDelete = jest.fn();
const mockSignOut = jest.fn();
const mockUrl = jest.fn();
jest.mock('./pokitStoryUrl', () => ({
  ...jest.requireActual('./pokitStoryUrl'),
  VILLAGE_ENABLED: true,
}));
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (k: string) => mockSecure.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => {
    mockSecure.set(k, v);
  },
  deleteItemAsync: async (k: string) => {
    mockSecure.delete(k);
  },
}));
jest.mock('@shared/config/supabase', () => ({
  getSupabaseUrl: () => mockUrl(),
}));
jest.mock('@shared/lib/supabase/villageAuth', () => ({
  currentVillageUser: async () => (await mockGetSession()).data.session?.user ?? null,
  getVillageAuthClient: () => ({
    auth: { signOut: mockSignOut },
    rpc: mockRpc,
    functions: { invoke: mockAppleDelete },
  }),
}));
const entry = 'yes24:252513';
const form = { key: 'a'.repeat(32), nickname: '독자', reason: '비공개 초안' };
beforeEach(() => {
  mockSecure.clear();
  jest.clearAllMocks();
  mockUrl.mockReturnValue('https://wvvtyaxsedpqiscogrwk.supabase.co');
  mockGetSession.mockResolvedValue({
    data: { session: { user: { id: 'owner', is_anonymous: false, identities: [{provider: 'google'}] } } },
  });
  mockRpc.mockResolvedValue({ data: true });
  mockSignOut.mockResolvedValue({});
  useVillageAccount.setState({ status: 'active' });
});
test('account removal cannot be driven by a web message or cross environments', async () => {
  for (const op of [
    'deleteAccount',
    'activity',
    'delete_my_daylight_account',
  ]) {
    expect(
      request(
        JSON.stringify({
          type: 'daylight.notes.' + op + '.v1',
          payload: {},
          viewId: 'view',
          requestId: '1',
        }),
        'view',
      ),
    ).toBeUndefined();
  }
  mockUrl.mockReturnValue('https://project.supabase.co');
  await expect(deleteMyDaylightAccount()).rejects.toThrow('different_environment');
  expect(mockRpc).not.toHaveBeenCalled();
});
test('only the signed-in account loses sessions and drafts across all languages', async () => {
  for (const owner of ['owner', 'other'])
    for (const lang of ['ko', 'ja'])
      await draftStore(deviceDrafts, owner, lang)(entry, 'write', form);
  expect(await deleteMyDaylightAccount()).toBe('deleted');
  expect(mockRpc).toHaveBeenCalledWith('delete_my_daylight_account', {
    confirm_deletion: true,
  });
  expect(mockSignOut).toHaveBeenCalledWith({ scope: 'local' });
  expect(useVillageAccount.getState().status).toBe('deleted');
  for (const lang of ['ko', 'ja']) {
    expect(
      await draftStore(deviceDrafts, 'owner', lang)(entry, 'read'),
    ).toBeNull();
    expect(
      await draftStore(deviceDrafts, 'other', lang)(entry, 'read'),
    ).toMatchObject(form);
  }
});
test('no implicit signup or delete on missing, guest or unsupported sessions', async () => {
  mockGetSession.mockResolvedValueOnce({ data: { session: null } });
  expect(await deleteMyDaylightAccount()).toBe('empty');
  mockGetSession.mockResolvedValueOnce({data:{session:{user:{id:'old',is_anonymous:true}}}});
  expect(await deleteMyDaylightAccount()).toBe('empty');
  mockGetSession.mockResolvedValueOnce({
    data: { session: { user: { id: 'nonanonymous', is_anonymous: false } } },
  });
  expect(await deleteMyDaylightAccount()).toBe('failed');
  expect(mockRpc).not.toHaveBeenCalled();
});
test('server failure preserves local drafts, failed local cleanup retries without repeating remote deletion', async () => {
  const notes = draftStore(deviceDrafts, 'owner', 'en');
  await notes(entry, 'write', form);
  mockRpc.mockResolvedValueOnce({ error: Error('offline') });
  expect(await deleteMyDaylightAccount()).toBe('failed');
  expect(await notes(entry, 'read')).toMatchObject(form);
  mockSignOut.mockResolvedValueOnce({ error: Error('offline') });
  expect(await deleteMyDaylightAccount()).toBe('cleanup');
  expect(useVillageAccount.getState().status).toBe('cleanup');
  expect(await deleteMyDaylightAccount()).toBe('deleted');
  expect(mockRpc).toHaveBeenCalledTimes(2);
});
test('cleans up an already-deleted local fixture without a server or live sign-out', async () => {
  mockSecure.set(localReaderKey, 'fixture');
  mockSecure.set('library', 'PRIVATE');
  mockSecure.set('daylight.village.pending-cleanup', JSON.stringify({ owner: 'fixture', fixture: true, live: false }));
  expect(await deleteMyDaylightAccount()).toBe('deleted');
  expect(mockSecure.get('library')).toBe('PRIVATE');
  expect(mockSecure.has(localReaderKey)).toBe(false);
  expect(mockRpc).not.toHaveBeenCalled();
  expect(mockSignOut).not.toHaveBeenCalled();
});

test('official Village only deletes the current social user on the matching project', async () => {
    mockUrl.mockReturnValue('http://127.0.0.1:56321');
    await expect(deleteMyDaylightAccount()).rejects.toThrow('different_environment');
    expect(mockRpc).not.toHaveBeenCalled();
    mockUrl.mockReturnValue('https://wvvtyaxsedpqiscogrwk.supabase.co');
    expect(await deleteMyDaylightAccount()).toBe('deleted');
    expect(mockRpc).toHaveBeenCalledWith('delete_my_daylight_account', { confirm_deletion: true });
});

test('device cleanup after deletion cannot sign out a different active owner', async () => {
  mockGetSession.mockResolvedValueOnce({
    data: { session: { user: { id: 'prior', is_anonymous: false, identities: [{provider: 'google'}] } } },
  });
  expect(await deleteMyDaylightAccount()).toBe('deleted');
  expect(mockSignOut).not.toHaveBeenCalled();
});

test('a linked Village account can request deletion with the same owner', async () => {
  mockGetSession.mockResolvedValue({
    data: { session: { user: { id: 'owner', is_anonymous: false, identities: [{ provider: 'google' }] } } },
  });
  expect(await deleteMyDaylightAccount()).toBe('deleted');
  expect(mockRpc).toHaveBeenCalledWith('delete_my_daylight_account', { confirm_deletion: true });
  expect(mockSignOut).toHaveBeenCalledWith({ scope: 'local' });
});

test.each([true, false])('Apple deletion consumes only the owner grant, revoked=%s', async revoked => {
  mockGetSession.mockResolvedValue({data:{session:{user:{id:'owner',is_anonymous:false,identities:[{provider:'apple'}]}}}});
  mockSecure.set('daylight.village.apple.owner','owner-grant');
  mockSecure.set('daylight.village.apple.other','other-grant');
  mockAppleDelete.mockResolvedValueOnce({ data: { deleted: true, revoked } });
  expect(await deleteMyDaylightAccount()).toBe(revoked ? 'deleted' : 'appleManual');
  expect(mockAppleDelete).toHaveBeenCalledWith('village-apple-delete', {
    body: { owner:'owner', confirmDeletion:true, appleRefresh:'owner-grant' }, timeout:40000,
  });
  expect(mockSecure.has('daylight.village.apple.owner')).toBe(false);
  expect(mockSecure.get('daylight.village.apple.other')).toBe('other-grant');
  expect(mockRpc).not.toHaveBeenCalled();
});

test('Apple deletion failure preserves the grant and does not try a second RPC', async () => {
  mockGetSession.mockResolvedValue({data:{session:{user:{id:'owner',is_anonymous:false,identities:[{provider:'apple'}]}}}});
  mockSecure.set('daylight.village.apple.owner','owner-grant');
  mockAppleDelete.mockResolvedValueOnce({ error: new Error('offline') });
  expect(await deleteMyDaylightAccount()).toBe('failed');
  expect(mockRpc).not.toHaveBeenCalled();
  expect(mockSignOut).not.toHaveBeenCalled();
  expect(mockSecure.get('daylight.village.apple.owner')).toBe('owner-grant');
});
