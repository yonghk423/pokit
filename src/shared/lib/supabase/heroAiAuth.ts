import type { SupabaseClient } from '@supabase/supabase-js';

// Old photo and recommendation callers still ship with the local archive UI.
// Retired services must never open a Village session or receive its credentials.
export function getHeroAiAuthClient(): SupabaseClient {
  throw new Error('unavailable');
}

export async function getHeroAiAccessToken(): Promise<string> {
  throw new Error('unavailable');
}
