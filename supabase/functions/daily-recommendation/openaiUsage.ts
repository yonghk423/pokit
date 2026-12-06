import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { timingSafeEqual } from 'node:crypto';

type ProviderPayload = {
  id?: string;
  model?: string;
  usage?: {
    input_tokens?: number;
    input_tokens_details?: { cached_tokens?: number };
    output_tokens?: number;
  } | null;
  output?: { type?: string }[];
};
export type UsageRecorder = (feature: string, response: Response, payload: ProviderPayload) => Promise<void>;

const table = 'daylight_recommendation_openai_usage';
export function recorder(db: SupabaseClient, userId: string | null): UsageRecorder {
  return async (feature, response, payload) => {
    try {
      const { error } = await db.from(table).insert({
        user_id: userId,
        used_at: new Date().toISOString(),
        feature,
        model: payload.model ?? null,
        openai_request_id: response.headers.get('x-request-id'),
        openai_response_id: payload.id ?? null,
        input_tokens: payload.usage?.input_tokens ?? null,
        cached_input_tokens: payload.usage?.input_tokens_details?.cached_tokens ?? null,
        output_tokens: payload.usage?.output_tokens ?? null,
        web_search_calls: Array.isArray(payload.output)
          ? payload.output.filter(item => item.type === 'web_search_call').length : null,
      });
      if (error) console.error('recommendation_usage_insert_failed', error.code);
    } catch {
      console.error('recommendation_usage_insert_failed');
    }
  };
}

export async function readUsage(db: SupabaseClient, req: Request, token: string) {
  const headers = { 'Cache-Control': 'no-store' };
  const secret = Deno.env.get('DAYLIGHT_USAGE_READER_TOKEN');
  const encoder = new TextEncoder();
  if (!secret || secret.length < 32 || token.length !== secret.length ||
      encoder.encode(token).length !== encoder.encode(secret).length ||
      !timingSafeEqual(encoder.encode(token), encoder.encode(secret))) {
    return Response.json({ error: 'unauthorized' }, { status: 401, headers });
  }
  const after = new URL(req.url).searchParams.get('after') ?? '0';
  if (!/^\d{1,18}$/.test(after)) {
    return Response.json({ error: 'invalid_cursor' }, { status: 400, headers });
  }
  const { data, error } = await db.from(table)
    .select('id,user_id,used_at,feature,model,input_tokens,cached_input_tokens,output_tokens,web_search_calls')
    .gt('id', after).order('id').limit(500);
  if (error) return Response.json({ error: 'storage_error' }, { status: 503, headers });
  return Response.json({ events: data }, { headers });
}
