import { timingSafeEqual } from 'node:crypto';

const headers = { 'Cache-Control': 'private, no-store' };
const unavailable = (status: number) => Response.json({ error: 'unavailable' }, { status, headers });
const encoder = new TextEncoder();

// The existing n8n header credential is scoped to a read-only aggregate.
// This handler has no access path to the retired daily recommendation API.
export async function usage(request: Request) {
  if (request.method !== 'POST') return unavailable(405);
  const expected = Deno.env.get('DAYLIGHT_USAGE_READER_TOKEN') ?? '';
  const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1] ?? '';
  if (expected.length < 32 || token.length !== expected.length) return unavailable(401);
  const a = encoder.encode(expected), b = encoder.encode(token);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return unavailable(401);

  const since = new URL(request.url).searchParams.get('since_ms') ?? '0';
  if (!/^(0|[1-9]\d{12})$/.test(since)) return unavailable(400);
  const service = Deno.env.get('VILLAGE_SERVICE_KEY');
  const apikey = Deno.env.get('SUPABASE_ANON_KEY');
  const base = Deno.env.get('SUPABASE_URL');
  if (!service || !apikey || base !== 'https://wvvtyaxsedpqiscogrwk.supabase.co') return unavailable(503);
  try {
    const response = await fetch(base + '/rest/v1/rpc/village_usage_report', {
      method: 'POST',
      headers: { apikey, 'Content-Type': 'application/json', 'x-village-service': service },
      body: JSON.stringify({ p_since_ms: Number(since) }),
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return unavailable(503);
    const { as_of_ms, since_last, today_kst, used_24h, limit_24h, remaining, nana } = await response.json();
    if (![as_of_ms, today_kst, used_24h, limit_24h, remaining].every(Number.isSafeInteger) ||
        (since_last !== null && !Number.isSafeInteger(since_last))) return unavailable(503);
    const fields = ['since_count', 'since_micro', 'today_count', 'today_micro', 'month_count', 'month_micro', 'budget_micro'];
    const valid = fields.every(k => (Number.isSafeInteger(nana?.[k]) && nana[k] >= 0) ||
      (k.startsWith('since_') && since_last === null && nana?.[k] === null));
    const summary = valid ? Object.fromEntries(fields.map(k => [k, nana[k]])) : null;
    return Response.json({ as_of_ms, since_last, today_kst, used_24h, limit_24h, remaining, nana: summary }, { headers });
  } catch {
    return unavailable(503);
  }
}

Deno.serve(usage);
