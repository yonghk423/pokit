import { fetch } from 'expo/fetch';
import * as SecureStore from 'expo-secure-store';
import type { AppLocale } from '@shared/lib/i18n';

export type InquiryMessage = { id: string; sender: 'operator' | 'visitor'; body: string };
export const ageGroups = ['10–19', '20–29', '30–39', '40–49', '50–59', '60+'] as const;
export type InquiryProfile = { age: typeof ageGroups[number] | ''; country: string; gender: '' | 'female' | 'male' };
type Submission = { id: string; body: string; locale: AppLocale; profile?: InquiryProfile };
const sessionKey = 'daylight.settings.inquiry.v1';
const api = 'https://www.pokitstory.com/api/library-chat';

// Keep the native conversation separate from the Library WebView's cookie jar.
export async function inquiry(method: 'GET' | 'DELETE' | 'POST', submission?: Submission, signal?: AbortSignal): Promise<InquiryMessage[]> {
  const saved = await SecureStore.getItemAsync(sessionKey);
  const cookie = saved && Number(saved.slice(65)) > Date.now() ? saved.slice(0, 64) : null;
  if (method === 'POST' && (!cookie || !submission)) throw new Error('Session expired');
  const response = await fetch(api, {
    method, signal, credentials: 'omit', redirect: 'error',
    headers: {
      'x-library-chat': '1', 'content-type': 'application/json',
      ...(cookie ? { Cookie: 'daylight_inquiry=' + cookie } : {}),
    },
    body: submission ? JSON.stringify({
      id: submission.id, body: submission.body,
      // The relay's existing app channel is named webview.
      profile: submission.profile ? { locale: submission.locale, source: 'webview', ...submission.profile } : undefined,
    }) : undefined,
  });
  if (!response.ok) throw new Error(String(response.status));
  const data = await response.json();
  if (method === 'POST') {
    if (data.sent !== true) throw new Error('Send not confirmed');
    return [];
  }
  if (!Array.isArray(data.messages)) throw new Error('Invalid history');
  const token = response.headers.get('set-cookie')?.match(/daylight_inquiry=([a-f0-9]{64})\b/)?.[1];
  if (token) {
    await SecureStore.setItemAsync(sessionKey, token + '.' + (Date.now() + 30 * 86400000), {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  } else if (!cookie || method === 'DELETE') throw new Error('Missing session');
  return data.messages;
}
