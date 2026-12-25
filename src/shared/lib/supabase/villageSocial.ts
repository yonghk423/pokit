import { withAuthTimeout } from './villageAuthRequest';
import { rememberAppleGrant, forgetAppleGrant } from './villageApple';
import { sha256 } from '@noble/hashes/sha256';
import { uuid } from 'expo-modules-core';
import { dismissAuthSession, openAuthSessionAsync } from 'expo-web-browser';
import { getSupabasePublishableKey, getSupabaseUrl } from '@shared/config/supabase';
import { currentVillageUser, getVillageAuthClient } from './villageAuth';

const callback = 'pokit://village-auth/callback';
type Provider = 'google' | 'apple';
export function isVillageProvider(value: unknown): value is Provider {
  return value === 'google' || value === 'apple';
}
export function socialReader(user: { is_anonymous?: boolean; identities?: { provider: string }[] } | null) {
  return user?.is_anonymous === false && !!user.identities?.some(identity => isVillageProvider(identity.provider));
}

// Hermes may not provide crypto.subtle. Never downgrade PKCE to a plain challenge.
function challenge(verifier: string) {
  return btoa(String.fromCharCode(...sha256(verifier)))
    .replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

async function authFetch(url: string, options: RequestInit) {
  const abort = new AbortController();
  return withAuthTimeout((async () => {
    const response = await fetch(url, { ...options, signal: abort.signal, redirect: 'error' });
    if (!response.ok) throw Error('auth_unavailable');
    return response.json();
  })(), 12000, () => abort.abort());
}

let inProgress = false;
export async function villageLogin(provider: unknown) {
  if (!isVillageProvider(provider) || inProgress) return 'failed';
  inProgress = true;
  try {
    const url = getSupabaseUrl();
    const apikey = getSupabasePublishableKey();
    if (!url || !apikey) return 'failed';
    const prior = await withAuthTimeout(currentVillageUser(), 8000);
    if (socialReader(prior)) return 'failed';
    const auth = getVillageAuthClient().auth;
    const settings = await authFetch(url + '/auth/v1/settings', { headers: { apikey } });
    if (settings?.external?.[provider] !== true) return 'failed';
    const verifier = uuid.v4() + uuid.v4();
    const options = {
      redirectTo: callback, skipBrowserRedirect: true,
      queryParams: { code_challenge: challenge(verifier), code_challenge_method: 's256' },
    };
    const start = await withAuthTimeout(auth.signInWithOAuth({ provider, options }), 12000);
    if (start.error || !start.data.url || !start.data.url.startsWith('https://')) return 'failed';
    const result = await withAuthTimeout(
      openAuthSessionAsync(start.data.url, callback, { preferEphemeralSession: true }),
      210000,
      () => { try { dismissAuthSession(); } catch { /* Already closed. */ } },
    );
    if (result.type !== 'success') return 'cancelled';
    const redirect = new URL(result.url);
    if (result.url.split(/[?#]/)[0] !== callback) return 'failed';
    const fragment = new URLSearchParams(redirect.hash.slice(1));
    const fail = redirect.searchParams.get('error_code') ?? fragment.get('error_code');
    const code = redirect.searchParams.get('code');
    if (fail || !code || redirect.hash || redirect.searchParams.has('error')) return 'failed';
    // Validate the OAuth response before replacing anything in the Keychain.
    const reply = await authFetch(url + '/auth/v1/token?grant_type=pkce', {
      method: 'POST', headers: { apikey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ auth_code: code, code_verifier: verifier }),
    });
    const { access_token, refresh_token } = reply;
    if (typeof access_token !== 'string' || !access_token || typeof refresh_token !== 'string' || !refresh_token)
      return 'failed';
    // A failed getUser(jwt) on the shared SDK client may clear its stored
    // session. Validate independently before allowing any Keychain write.
    const user: import('@supabase/supabase-js').User = await authFetch(url + '/auth/v1/user', {
      headers: { apikey, Authorization: 'Bearer ' + access_token },
    });
    if (!user?.id || !socialReader(user) || !user.identities?.some(i => i.provider === provider)) return 'failed';
    const current = await withAuthTimeout(currentVillageUser(), 8000);
    if (current?.id !== prior?.id || socialReader(current)) return 'failed';
    const saved = await auth.setSession({ access_token, refresh_token });
    if (saved.error || saved.data.user?.id !== user.id) return 'failed';
    if (provider === 'apple') {
      // Older grants may not include a provider token. Deletion still works in that case.
      await rememberAppleGrant(user.id, reply.provider_refresh_token).catch(() => undefined);
    }
    return 'ok';
  } catch { return 'failed'; }
  finally { inProgress = false; }
}

export async function villageLogout(expectedOwner: string) {
  if (inProgress || !expectedOwner) return 'failed';
  inProgress = true;
  try {
    const prior = await currentVillageUser();
    if (prior?.id !== expectedOwner || !socialReader(prior)) return 'failed';
    const { error } = await getVillageAuthClient().auth.signOut({ scope: 'local' });
    if (error) return 'failed';
    await forgetAppleGrant(expectedOwner).catch(() => undefined);
    return 'ok';
  } catch { return 'failed'; }
  finally { inProgress = false; }
}
