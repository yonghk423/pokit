import { fetch } from 'expo/fetch';
import * as SecureStore from 'expo-secure-store';
import { inquiry } from './settingsInquiry';

jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn() }));

it('isolates app feedback from browser cookies and reuses the server session', async () => {
  const token = 'a'.repeat(64);
  jest.mocked(fetch).mockResolvedValue({
    ok: true,
    headers: { get: () => 'daylight_inquiry=' + token + '; HttpOnly' },
    json: async () => ({ messages: [], sent: true }),
  } as unknown as Awaited<ReturnType<typeof fetch>>);
  await inquiry('GET');
  expect(jest.mocked(fetch).mock.calls[0][1]?.credentials).toBe('omit');
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue(jest.mocked(SecureStore.setItemAsync).mock.calls[0][1]);
  await inquiry('POST', { id: 'test', body: 'feedback', locale: 'ko', profile: { age: '20–29', country: 'KR', gender: 'female' } });
  const options = jest.mocked(fetch).mock.calls[1][1];
  expect(options?.headers).toMatchObject({ Cookie: 'daylight_inquiry=' + token });
  expect(JSON.parse(String(options?.body)).profile).not.toHaveProperty('consent');
  expect(JSON.parse(String(options?.body))).toMatchObject({ body: 'feedback', profile: { age: '20–29', country: 'KR', gender: 'female', locale: 'ko' } });
});

it('rejects an unconfirmed send even on HTTP success', async () => {
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue('a'.repeat(64) + '.' + (Date.now() + 60000));
  jest.mocked(fetch).mockResolvedValueOnce({
    ok: true, json: async () => ({ sent: false }),
  } as unknown as Awaited<ReturnType<typeof fetch>>);
  await expect(inquiry('POST', { id: 'test', body: 'feedback', locale: 'ko' })).rejects.toThrow('Send not confirmed');
});
