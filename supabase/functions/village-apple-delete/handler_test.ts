import { handle } from './handler.ts';
import { strict as assert } from 'node:assert';

function fixture() {
  const actions: string[] = [];
  const service = {
    user: async (auth: string) => {
      assert.equal(auth,'Bearer user-session');
      return {id:'reader',is_anonymous:false,identities:[{provider:'apple',identity_data:{sub:'apple-user'}}]};
    },
    remove: async (auth: string) => { assert.equal(auth,'Bearer user-session');actions.push('delete');return true; },
    revoke: async (token: string, subject: string) => {
      assert.equal(token,'grant');assert.equal(subject,'apple-user');actions.push('revoke');return true;
    },
  };
  const run = (input: Record<string, unknown> = {}, auth = 'Bearer user-session') =>
    handle(new Request('https://example.invalid/', {
      method:'POST',headers:{authorization:auth,'Content-Type':'application/json'},
      body:JSON.stringify({confirmDeletion:true,owner:'reader',appleRefresh:'grant',...input}),
    }),service);
  return {actions,service,run};
}
Deno.test('only authenticated Apple owners can explicitly delete their account',async () => {
  const {run,actions,service} = fixture();
  assert.equal((await run({},'')).status,401);
  assert.equal((await run({owner:'different'})).status,403);
  assert.equal((await run({confirmDeletion:false})).status,400);
  service.user=async()=>({id:'reader',is_anonymous:false,identities:[]});
  assert.equal((await run()).status,403);
  assert.deepEqual(actions,[]);
});
Deno.test('no revocation if the deletion RPC refuses',async () => {
  const {run,actions,service} = fixture();
  service.remove=async()=>false;
  assert.equal((await run()).status,403);
  assert.deepEqual(actions,[]);
});
Deno.test('delete and revoke once without returning credentials',async () => {
  const {run,actions}=fixture();
  assert.deepEqual(await (await run()).json(),{deleted:true,revoked:true});
  assert.deepEqual(actions,['delete','revoke']);
});
Deno.test('missing tokens or an Apple outage still allow deletion with manual guidance',async () => {
  for (const appleRefresh of [null,'grant']) {
    const {run,service,actions}=fixture();
    service.revoke=async()=>{throw Error('offline');};
    assert.deepEqual(await (await run({appleRefresh})).json(),{deleted:true,revoked:false});
    assert.deepEqual(actions,['delete']);
  }
});
