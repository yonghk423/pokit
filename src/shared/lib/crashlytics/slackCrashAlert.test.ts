import { Platform } from 'react-native';
import { getSupabasePublishableKey } from '@shared/config/supabase';
import { postSlackCrashAlert } from './slackCrashAlert';

jest.mock('@shared/config/supabase', () => ({
  getSupabaseUrl: () => 'https://example.supabase.co',
  getSupabasePublishableKey: jest.fn(() => 'public-test-key'),
}));
jest.mock('@shared/lib/support', () => ({ getDisplayedAppVersionLabel: () => '2.6.5' }));

const originalFetch = global.fetch;
const send = jest.fn();

beforeEach(() => {
  global.fetch = send;
  send.mockReset().mockResolvedValue({ ok: true });
});
afterEach(() => { global.fetch = originalFetch; });

it.each(['fatal_js', 'non_fatal_js', 'previous_execution', 'recorded'] as const)(
  'relays %s before login without forwarding identifying details', async kind => {
    const report = { kind, errorName: 'user@example.com', title: 'private', detail: 'private stack' };
    await expect(postSlackCrashAlert(report)).resolves.toBe(true);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith('https://example.supabase.co/functions/v1/daylight-crash-alert',
      expect.objectContaining({
        method: 'POST',
        headers: { apikey: 'public-test-key', 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, version: '2.6.5', errorType: 'Other' }),
      }));
  },
);

it('keeps the error class and tolerates throttling, offline use and missing configuration', async () => {
  const alert = { kind: 'fatal_js' as const, errorName: 'TypeError' };
  send.mockResolvedValueOnce({ ok: false, status: 429 }).mockRejectedValueOnce(new Error('offline'));
  await expect(postSlackCrashAlert(alert)).resolves.toBe(false);
  expect(JSON.parse(send.mock.calls[0][1].body).errorType).toBe('TypeError');
  await expect(postSlackCrashAlert(alert)).resolves.toBe(false);
  jest.mocked(getSupabasePublishableKey).mockReturnValueOnce(null);
  await expect(postSlackCrashAlert(alert)).resolves.toBe(false);
  expect(send).toHaveBeenCalledTimes(2);
});

it('keeps reporting iOS-only', async () => {
  const os = jest.replaceProperty(Platform, 'OS', 'android');
  try {
    await expect(postSlackCrashAlert({ kind: 'previous_execution' })).resolves.toBe(false);
    expect(send).not.toHaveBeenCalled();
  } finally {
    os.restore();
  }
});

it('aborts a stalled request even if native fetch never settles', async () => {
  jest.useFakeTimers();
  try {
    send.mockReturnValueOnce(new Promise(() => {}));
    const pending = postSlackCrashAlert({ kind: 'recorded' });
    const { signal } = send.mock.calls[0][1];
    expect(signal.aborted).toBe(false);
    jest.advanceTimersByTime(8000);
    await expect(pending).resolves.toBe(false);
    expect(signal.aborted).toBe(true);
    expect(send).toHaveBeenCalledTimes(1);
  } finally {
    jest.useRealTimers();
  }
});
