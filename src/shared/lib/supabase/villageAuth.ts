import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import { getSupabasePublishableKey, getSupabaseUrl } from '@shared/config/supabase';
import { createAuthStorage, SESSION_STORAGE_KEY } from './authSessionStorage';

let client: SupabaseClient | undefined;
let pendingUser: Promise<string> | undefined;

export function getVillageAuthClient() {
  if (client) return client;
  const url = getSupabaseUrl();
  const key = getSupabasePublishableKey();
  if (!url || !key) throw new Error('unavailable');

  const village = createClient(url, key, {
    auth: {
      storage: createAuthStorage(url),
      storageKey: SESSION_STORAGE_KEY,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  });
  if (Platform.OS !== 'web') {
    const update = (state: string) => {
      if (state === 'active') void village.auth.startAutoRefresh();
      else void village.auth.stopAutoRefresh();
    };
    AppState.addEventListener('change', update);
    update(AppState.currentState);
  }
  client = village;
  return village;
}

/** For local ownership checks and cleanup. Only opening Village can create an account. */
export async function currentVillageUser() {
  const { data, error } = await getVillageAuthClient().auth.getSession();
  if (error) throw error;
  if (!data.session) return null;
  if (!data.session.user?.id) throw new Error('auth_unavailable');
  return data.session.user;
}

async function restoreOrCreateUserId() {
  const user = await currentVillageUser();
  if (user) return user.id;

  const { data, error } = await getVillageAuthClient().auth.signInAnonymously();
  if (error || !data.session?.user?.id) throw new Error('auth_unavailable');
  return data.session.user.id;
}

/** Share the entire recovery attempt across overlapping WebView loads. */
export function ensureVillageUserId() {
  pendingUser ??= restoreOrCreateUserId().finally(() => {
    pendingUser = undefined;
  });
  return pendingUser;
}
