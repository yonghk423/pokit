import { villageAuthTransport } from './villageAuthRequest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import { getSupabasePublishableKey, getSupabaseUrl } from '@shared/config/supabase';
import { createAuthStorage } from './authSessionStorage';

// Reuse the Keychain slot already used by signed-in web readers.
const storageKey = 'pokit:village-web-account-v1';
let client: SupabaseClient | undefined;

export function getVillageAuthClient() {
  if (client) return client;
  const url = getSupabaseUrl();
  const key = getSupabasePublishableKey();
  if (!url || !key) throw new Error('unavailable');

  const village = createClient(url, key, {
    global: { fetch: villageAuthTransport(url) },
    auth: {
      storage: createAuthStorage(url),
      storageKey,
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

export async function currentVillageUser() {
  const { data, error } = await getVillageAuthClient().auth.getSession();
  if (error) throw error;
  if (!data.session) return null;
  if (!data.session.user?.id) throw new Error('auth_unavailable');
  return data.session.user;
}
