// Run with Node from scripts/village-dev. No hosted project or user data.
import { PGlite } from '@electric-sql/pglite';
import { strict as assert } from 'node:assert';
import { randomUUID, createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
const db = new PGlite();
const migrations = new URL('../../supabase/migrations/', import.meta.url);
const files = readdirSync(migrations).filter(f => /_village_.*\.sql$/.test(f)).sort();
const apply = async f => db.exec(readFileSync(new URL(f, migrations),'utf8'));
const one = async (query, args=[]) => (await db.query(query, args)).rows[0]?.value;
const sha = s => createHash('sha256').update(s).digest('hex');
const owner = randomUUID(), other = randomUUID(), original = randomUUID();
await db.exec(`
create role anon; create role authenticated;
create schema auth;
create table auth.users (id uuid primary key, is_anonymous boolean default true, banned_until timestamptz);
create table auth.sessions (id uuid primary key, user_id uuid references auth.users on delete cascade, not_after timestamptz);
create table auth.mfa_amr_claims (session_id uuid references auth.sessions on delete cascade, authentication_method text);
create table auth.identities (user_id uuid references auth.users on delete cascade, provider text);
create function auth.uid() returns uuid language sql as $$select current_setting('test.actor')::uuid$$;
create function auth.jwt() returns jsonb language sql as $$select current_setting('test.jwt')::jsonb$$;`);
const upgrade = files.findIndex(name => name.endsWith('_village_social_auth.sql'));
assert.ok(upgrade > 0);
for (const file of files.slice(0,upgrade)) await apply(file);
await db.query("insert into village_private.backend(digest,released) values (sha256(convert_to('local','UTF8')),true)");
await db.query("select set_config('request.headers',$1,false)", [JSON.stringify({'x-village-service':'local'})]);
await db.query('insert into auth.users(id) values ($1),($2)', [owner,other]);
await db.query("insert into village_private.profiles(owner_id,nickname,consent_version) values ($1,'reader',1)", [owner]);
await db.query("insert into village_private.posts(owner_id,source,item_id,book,nickname,reason,locale) values ($1,'yes24',123,'{}','reader','My old book','en')", [owner]);
// An older writer may have an owner ID but no current public profile.
await db.query("insert into village_private.posts(owner_id,source,item_id,book,nickname,reason,locale) values ($1,'yes24',124,'{}','past','Waiting for consent','ko')", [other]);
const actor = async (reader, sid, guest) => db.query("select set_config('test.actor',$1,false),set_config('test.jwt',$2,false)",
 [reader, JSON.stringify({ session_id:sid, is_anonymous:guest })]);
const issue = doc => one('select public.issue_village_ticket($1) as value',[doc]);
const exchange = (code, v) => one('select public.exchange_village_ticket($1,$2,$3,$4) as value',[code,v.doc,sha(v.token),sha(v.csrf)]);
const feed = (v, action='list', data={}) => one('select public.village_feed($1,$2,$3,$4,$5) as value',
 [action,JSON.stringify(data),v?.doc ?? null,v?.token ?? null,v?.csrf ?? null]);
const session = async () => {
 const v = {doc:randomUUID(), token:randomUUID(), csrf:randomUUID()};
 const code = await issue(v.doc);
 assert.equal(await exchange(code,v),true);
 assert.equal(await exchange(code,v),false);
 return v;
};
await actor(owner,original,true);
const old = await session();
for (const file of files.slice(upgrade)) await apply(file);
assert.deepEqual((await feed(null,'public')).posts.map(p=>p.reason),['My old book']);
assert.equal(await feed(old,'rename',{nickname:'not allowed'}),null);
assert.equal(await issue(randomUUID()),'guest');
assert.equal(await exchange('guest',old),false);
await db.query("update auth.users set is_anonymous=false");
const webId=randomUUID(), appId=randomUUID();
await db.query('insert into auth.sessions(id,user_id) values ($1,$3),($2,$3)',[webId,appId,owner]);
await actor(owner,webId,false);
assert.equal(await issue(randomUUID()),null);
for (const rejected of ['unsupported','email']) {
 await db.query('insert into auth.identities values ($1,$2)',[owner,rejected]);
 assert.equal(await issue(randomUUID()),null);
}
// A social identity alone cannot turn a non-OAuth session into a Village member.
await db.query("insert into auth.identities values ($1,'google')",[owner]);
assert.equal(await issue(randomUUID()),null);
for (const method of ['anonymous','password','otp','magiclink']) {
  await db.query('insert into auth.mfa_amr_claims values ($1,$2)',[webId,method]);
  assert.equal(await issue(randomUUID()),null);
  assert.equal(await one('select public.delete_my_daylight_account(true) as value'),false);
}
await db.query("insert into auth.mfa_amr_claims values ($1,'oauth'),($2,'oauth')",[webId,appId]);
await db.query("delete from auth.identities where provider='google'");
assert.equal(await issue(randomUUID()),null);
for (const provider of ['google','apple']) {
 await db.query('delete from auth.identities');
 await db.query('insert into auth.identities values ($1,$2)',[owner,provider]);
 await actor(owner,webId,true);
 assert.equal(await issue(randomUUID()),null);
 await actor(other,webId,false);
 assert.equal(await issue(randomUUID()),null);
 await actor(owner,webId,false);
 const browser=await session();
 await actor(owner,appId,false);
 const app=await session();
 const pending = {doc:randomUUID(), token:randomUUID(), csrf:randomUUID()};
 const ticket = await issue(pending.doc);
 await db.query('delete from auth.mfa_amr_claims where session_id=$1',[appId]);
 assert.equal(await exchange(ticket,pending),false);
 for (const action of ['list','lookup','publish','edit','heart','bookmark','remove','rename','hide','unhide','report','block','blocks','unblock','activity','status']) {
   assert.equal(await feed(app,action),null,action);
 }
 assert.equal(await one('select public.village_edit_edition(1) as value'),null);
 assert.equal((await feed(null,'public')).posts.length,1);
 assert.equal((await feed(browser)).nickname,'reader');
 await db.query("insert into auth.mfa_amr_claims values ($1,'oauth')",[appId]);
 const row=(await feed(app,'list',{scope:'mine'})).posts[0];
 assert.equal(row.mine,true);
 assert.equal((await feed(browser)).nickname,'reader');
 if (provider==='google') {
   const edited=await feed(browser,'edit',{id:row.id,version:row.version,reason:'Updated in browser',key:'a'.repeat(32)});
   assert.equal(edited.posts?.[0]?.reason,'Updated in browser',JSON.stringify(edited));
 }
 assert.equal((await feed(app)).posts[0].reason,'Updated in browser');
 assert.equal(await feed({...app, csrf:'invalid'}), null);
 assert.equal(await feed(old),null);
}
// Linking alone must not publish these posts. Normal profile registration
// requires the original owner's explicit consent, then restores their posts.
const secondId = randomUUID();
await db.query('insert into auth.sessions(id,user_id) values ($1,$2)',[secondId,other]);
await db.query("insert into auth.identities values ($1,'google')",[other]);
await db.query("insert into auth.mfa_amr_claims values ($1,'oauth')",[secondId]);
await actor(other,secondId,false);
const second = await session();
const registration = { nickname:'returning', create:true };
assert.equal((await feed(second,'rename',registration)).error,'consent');
assert.equal((await feed(null,'public')).posts.length,1);
assert.equal((await feed(second,'rename',{...registration,consent:true,consentVersion:1})).nickname,'returning');
const restored=(await feed(second,'list',{scope:'mine'})).posts;
assert.equal(restored.length,1);
assert.equal(restored[0].reason,'Waiting for consent');
assert.equal(restored[0].mine,true);
assert.equal((await feed(null,'public')).posts.length,2);
await actor(owner,appId,false);
const app=await session();
assert.equal((await feed(app,'list',{scope:'mine'})).posts.length,1);
await db.query('delete from auth.sessions where id=$1',[appId]);
assert.equal(await feed(app),null);
assert.equal(await one('select public.delete_my_daylight_account(true) as value'),false);
await actor(owner,webId,false);
assert.equal(await one('select public.delete_my_daylight_account(false) as value'),false);
assert.equal(await one('select public.delete_my_daylight_account(true) as value'),true);
assert.equal(await one('select exists(select from auth.users where id=$1) as value',[other]),true);
await db.close();
console.log('PASS public reads, consent-gated recovery, non-OAuth rejection at issue, exchange and all private actions, Google and Apple only, ownership across devices, logout, account deletion');
