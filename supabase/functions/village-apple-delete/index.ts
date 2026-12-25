import { createRemoteJWKSet, importPKCS8, jwtVerify, SignJWT } from 'npm:jose@6.1.0';
import { handle } from './handler.ts';

const project = 'https://wvvtyaxsedpqiscogrwk.supabase.co';
const apple = 'https://appleid.apple.com';
const clientId = 'com.yonghee.pokit.village';
const keys = createRemoteJWKSet(new URL(apple + '/auth/keys'), { timeoutDuration: 4000 });

async function callApple(path: '/auth/token' | '/auth/revoke', fields: Record<string, string>) {
  return fetch(apple + path, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5500),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: clientId, ...fields }),
  });
}

async function revoke(token: string, subject: string) {
  const encoded = Deno.env.get('VILLAGE_APPLE_P8_BASE64');
  if (!encoded) return false;
  const signer = await importPKCS8(atob(encoded), 'ES256');
  const client_secret = await new SignJWT({})
    .setProtectedHeader({ alg: 'ES256', kid: 'AL98ULW96T' })
    .setIssuer('7Z957H35S5').setSubject(clientId).setAudience(apple)
    .setIssuedAt().setExpirationTime('5m').sign(signer);
  // Never revoke a caller-supplied opaque token until Apple confirms its owner.
  const result = await callApple('/auth/token', {
    client_secret, grant_type: 'refresh_token', refresh_token: token,
  });
  if (!result.ok) return false;
  const { id_token } = await result.json();
  if (typeof id_token !== 'string') return false;
  const { payload } = await jwtVerify(id_token, keys, {
    algorithms: ['RS256'], issuer: apple, audience: clientId, subject,
    requiredClaims: ['exp', 'iat', 'sub'], maxTokenAge: '5m', clockTolerance: 30,
  });
  if (payload.sub !== subject) return false;
  const response = await callApple('/auth/revoke', {
    client_secret, token, token_type_hint: 'refresh_token',
  });
  return response.status === 200;
}

function request(path: string, authorization: string, body?: object) {
  const apikey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!apikey || Deno.env.get('SUPABASE_URL') !== project) throw Error('environment');
  return fetch(project + path, {
    method: body ? 'POST' : 'GET', headers: { authorization, apikey, 'Content-Type': 'application/json' },
    redirect: 'error', signal: AbortSignal.timeout(8000), body: body && JSON.stringify(body),
  });
}
Deno.serve(req => handle(req, {
  async user(auth) {
    const response = await request('/auth/v1/user', auth);
    return response.ok ? response.json() : null;
  },
  async remove(auth) {
    const response = await request('/rest/v1/rpc/delete_my_daylight_account', auth, { confirm_deletion: true });
    return response.ok && (await response.json()) === true;
  },
  revoke,
}));
