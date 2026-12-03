import { getHeroAiAccessToken, getHeroAiAuthClient } from '@shared/lib/supabase/heroAiAuth';

let checking: Promise<number> | undefined;

async function readRevision(): Promise<number> {
  await getHeroAiAccessToken();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const { data, error } = await getHeroAiAuthClient()
      .from('recommendation_cache_policy').select('revision').eq('id', 1).abortSignal(controller.signal).single();
    const revision = data?.revision;
    if (error || typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision <= 0) {
      throw new Error('recommendation_policy_unavailable');
    }
    return revision;
  } finally {
    clearTimeout(timeout);
  }
}

export function fetchRecommendationCacheRevision() {
  checking ??= readRevision().finally(() => { checking = undefined; });
  return checking;
}
