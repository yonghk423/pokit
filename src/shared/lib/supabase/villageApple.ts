import * as SecureStore from 'expo-secure-store';

// The Apple provider token is distinct from the Supabase session refresh token.
// Keep it on the originating device and never post it to a WebView or analytics.
const key = (owner: string) => 'daylight.village.apple.' + owner;
const options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

export async function rememberAppleGrant(owner: string, value: unknown) {
  if (typeof value !== 'string' || !value || value.length > 4096) return;
  await SecureStore.setItemAsync(key(owner), value, options);
}
export function readAppleGrant(owner: string) {
  return SecureStore.getItemAsync(key(owner), options);
}
export function forgetAppleGrant(owner: string) {
  return SecureStore.deleteItemAsync(key(owner), options);
}
