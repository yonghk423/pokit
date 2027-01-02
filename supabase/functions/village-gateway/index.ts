import { translatePost } from '../daylight-ai/translation.ts';
import { createRemoteJWKSet, jwtVerify } from 'npm:jose@6.1.0';
import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';

// Only the production pokit-web workload may attest to a catalogue lookup.
// Never accept a caller-selected issuer, key URL, database, RPC or credential.
const team = 'yonghk423s-projects';
const issuer = 'https://oidc.vercel.com/' + team;
const keys = createRemoteJWKSet(new URL(issuer + '/.well-known/jwks'));
const options = {
  issuer,
  subject: 'owner:' + team + ':project:pokit-web:environment:production',
  audience: 'https://vercel.com/' + team,
  algorithms: ['RS256'],
  requiredClaims: ['exp', 'iat'],
};
// Direct Cloud Run identity, scoped to this function and the unique ID of
// pokit-runtime. A re-created service account would have a different ID.
const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
const google = {
  issuer: 'https://accounts.google.com',
  audience: 'https://wvvtyaxsedpqiscogrwk.supabase.co/functions/v1/village-gateway',
  subject: '112161673918242573587',
  algorithms: ['RS256'],
  requiredClaims: ['exp', 'iat'],
};
const deny = (status = 403) => Response.json({ error: 'unavailable' }, { status });
export async function gateway(req: Request) {
  if (req.method !== 'POST' || req.headers.get('content-type') !== 'application/json') return deny();
  const authorization = req.headers.get('authorization');
  if (!authorization?.startsWith('Bearer ')) return deny();
  try {
    const token = authorization.slice(7);
    // The hint selects a fixed verifier only. Each verifier enforces its own
    // signature, issuer, audience and exact workload identity.
    if (req.headers.get('x-pokit-runtime') === 'cloud-run') {
      await jwtVerify(token, googleKeys, google);
    } else {
      await jwtVerify(token, keys, options);
    }
  } catch {
    return deny();
  }
  try {
    const service = Deno.env.get('VILLAGE_SERVICE_KEY');
    const apikey = Deno.env.get('SUPABASE_ANON_KEY');
    const base = Deno.env.get('SUPABASE_URL');
    if (!service || !apikey || base !== 'https://wvvtyaxsedpqiscogrwk.supabase.co') return deny(503);
    const { name, body, address } = await req.json();
    if (name !== 'exchange_village_ticket' && name !== 'village_feed' && name !== 'village_translate') return deny();
    const network = typeof address === 'string' && isIP(address)
      ? createHmac('sha256', service).update('village-network/' + address).digest('hex')
      : undefined;
    const rpc = async (args: object) => {
      const response = await fetch(base + '/rest/v1/rpc/' + name, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey,
          'x-village-service': service,
          ...(network ? { 'x-village-network': network } : {}),
        },
        redirect: 'error',
        signal: AbortSignal.timeout(5000),
        body: JSON.stringify(args),
      });
      if (!response.ok) throw Error('rpc');
      return response.json();
    };
    const result = name === 'village_translate'
      ? await translatePost(body, rpc, Deno.env.get('OPENAI_API_KEY'))
      : await rpc(body);
    return Response.json(result, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    return deny(503);
  }
}
Deno.serve(gateway);
