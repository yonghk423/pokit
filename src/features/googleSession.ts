import { withTimeout } from '@shared/lib/withTimeout';
import { googleSdk } from './googleSignin';

// iOS restores through one shared sign-in instance. A second cold restore can
// replace the completion handler that Calendar, Tasks or Drive is waiting for.
let restoring: ReturnType<ReturnType<typeof googleSdk>['signInSilently']> | undefined;
export function restoreGoogleSession() {
  restoring ??= withTimeout(googleSdk().signInSilently(), 8000)
    .finally(() => { restoring = undefined; });
  return restoring;
}

async function readToken(email: string) {
  const login = await restoreGoogleSession();
  if (login.type !== 'success' || login.data.user.email !== email) throw new Error('google_reconnect');
  const tokens = await withTimeout(googleSdk().getTokens(), 5000);
  return tokens.accessToken;
}

// Share only in-flight work for the same saved account, never a settled token.
const readingTokens = new Map<string, Promise<string>>();
export function googleAccessToken(email: string) {
  const running = readingTokens.get(email);
  if (running) return running;
  const request = readToken(email).finally(() => { readingTokens.delete(email); });
  readingTokens.set(email, request);
  return request;
}
