// Exercise the deployed handler without network access, real users or production keys.
import { strict as assert } from 'node:assert';
import { exportJWK, exportPKCS8, generateKeyPair, jwtVerify, SignJWT } from 'npm:jose@6.1.0';

Deno.test('only Apple grants for the deleted identity reach the revoke endpoint', async () => {
  const signing = await generateKeyPair('ES256', { extractable: true });
  const issuer = await generateKeyPair('RS256');
  const apple = 'https://appleid.apple.com';
  const clientId = 'com.yonghee.pokit.village';
  const project = 'https://wvvtyaxsedpqiscogrwk.supabase.co';
  const env: Record<string, string> = {
    VILLAGE_APPLE_P8_BASE64: btoa(await exportPKCS8(signing.privateKey)),
    SUPABASE_URL: project,
    SUPABASE_ANON_KEY: 'fixture',
  };
  let serve!: (req: Request) => Promise<Response>;
  const capture = (fn: typeof serve) => {serve = fn;};
  let subject = 'other';
  const calls: string[] = [];
  const mockFetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init);
    const url = req.url;
    calls.push(url);
    if (url === project + '/auth/v1/user') {
      assert.equal(req.headers.get('authorization'), 'Bearer user-session');
      return Response.json({id:'reader',is_anonymous:false,identities:[{provider:'apple',id:'owner'}]});
    }
    if (url === project + '/rest/v1/rpc/delete_my_daylight_account') {
      assert.equal(req.headers.get('authorization'),'Bearer user-session');
      assert.deepEqual(await req.json(),{confirm_deletion:true});
      return Response.json(true);
    }
    if (url === apple + '/auth/keys') {
      return Response.json({keys:[{...await exportJWK(issuer.publicKey),kid:'sample',alg:'RS256'}]});
    }
    assert.equal(req.headers.has('authorization'),false);
    const data = new URLSearchParams(await req.text());
    assert.equal(data.get('client_id'),clientId);
    await jwtVerify(data.get('client_secret')!,signing.publicKey,{
      algorithms:['ES256'], issuer:'7Z957H35S5', subject:clientId, audience:apple,
    });
    if (url === apple + '/auth/token') {
      assert.equal(data.get('refresh_token'),'provider-token');
      const id_token = await new SignJWT({}).setProtectedHeader({alg:'RS256',kid:'sample'})
        .setSubject(subject).setAudience(clientId).setIssuer(apple)
        .setIssuedAt().setExpirationTime('5m').sign(issuer.privateKey);
      return Response.json({id_token});
    }
    assert.equal(url,apple+'/auth/revoke');
    assert.equal(data.get('token_type_hint'),'refresh_token');
    assert.equal(data.get('token'),'provider-token');
    return new Response(null,{status:200});
  };
  const original = {fetch:globalThis.fetch, serve:Deno.serve, get:Deno.env.get};
  try {
    Object.assign(Deno,{serve:capture});
    Object.assign(Deno.env,{get:(key:string)=>env[key]});
    globalThis.fetch=mockFetch;
    await import('./index.ts');
    for (subject of ['other','owner']) {
      calls.length=0;
      const result=await serve(new Request('https://example.invalid/',{
        method:'POST', headers:{'Content-Type':'application/json',authorization:'Bearer user-session'},
        body:JSON.stringify({owner:'reader',confirmDeletion:true,appleRefresh:'provider-token'}),
      }));
      const same=subject==='owner';
      assert.deepEqual(await result.json(),{deleted:true,revoked:same},calls.join(','));
      assert.equal(calls.filter(url=>url===apple+'/auth/revoke').length,same?1:0);
    }
  } finally {
    Object.assign(Deno,{serve:original.serve});
    Object.assign(Deno.env,{get:original.get});
    globalThis.fetch=original.fetch;
  }
});
