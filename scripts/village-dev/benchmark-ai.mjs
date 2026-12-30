// Run with Node from pokit. Only SQL fixtures enter a disposable, offline cluster.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const migrations = '../../supabase/migrations/';
const web = '../../../pokit-web/supabase/village/';
const baseline = readdirSync(new URL(migrations, import.meta.url))
  .filter(file => file.includes('_village_') && file.endsWith('.sql') && file < '20261227')
  .sort().map(file => read(migrations + file)).join('\n');
const digest = createHash('sha256').update('book').digest('hex');
const sql = `
create role anon login;
create role authenticated;
create schema auth;
create table auth.users (id uuid primary key, is_anonymous boolean, banned_until timestamptz);
create table auth.sessions (id uuid primary key, user_id uuid references auth.users, not_after timestamptz);
create table auth.mfa_amr_claims (session_id uuid references auth.sessions, authentication_method text);
create table auth.identities (user_id uuid references auth.users, provider text);
create function auth.uid() returns uuid language sql as $$select null::uuid$$;
create function auth.jwt() returns jsonb language sql as $$select '{}'::jsonb$$;
create schema cron;
create function cron.schedule(text,text,text) returns bigint language sql as $$ select 1::bigint $$;
${baseline}
${read(web+'20261229_cafe_ai.sql')}
${read(web+'20261229_nana_daily_limit.sql')}
${read(web+'20261229_nana_monthly_budget.sql')}
alter function public.village_cafe_ai rename to village_cafe_ai_before;
alter function public.village_translate rename to village_translate_before;
${read(web+'20261230_nana_context.sql')}
${read(migrations+'20261230010000_village_translation_cache.sql')}
${read('./benchmark-ai.sql')}
`;
const program = `
set -euo pipefail
cd /tmp
export PGHOST=/tmp PGDATABASE=postgres
initdb -D /tmp/bench --locale=C -E UTF8 -A trust > /dev/null
pg_ctl -D /tmp/bench -o "-k /tmp -c listen_addresses='' -c plpgsql.check_asserts=on" -l /tmp/postgres.log -w start >/dev/null
psql -qX -v ON_ERROR_STOP=1 >/dev/null <<'FIXTURES'
${sql}
FIXTURES
echo "select public.village_translate_before(1,'ko','${digest}');" > before.sql
echo "select public.village_translate(1,'ko','${digest}');" > after.sql
echo "select public.village_translate(1,'en','${digest}');" > miss.sql
pgbench -n -U anon -c 8 -j 4 -t 1 -f miss.sql > /dev/null
psql -qX -v ON_ERROR_STOP=1 <<'CHECK'
do $$
begin
  assert (select count(*) from village_private.translation_attempts)=2;
  assert (select count(*) from village_private.translations where target='en')=1;
end $$;
CHECK
for clients in 1 8; do
  for version in before after; do
    pgbench -n -U anon -c "$clients" -t 40 -f "$version.sql" >/dev/null
  done
  round=0
  for version in before after after before; do
    round=$((round+1))
    prefix="timing-$version-$clients-$round"
    pgbench -n -U anon -c "$clients" -j "$clients" -t 500 -M prepared -l --log-prefix="$prefix" -f "$version.sql" >/dev/null
    echo "batch $version $clients $round"
    cat "$prefix".*
  done
done
psql -qX -v ON_ERROR_STOP=1 <<'CHECK'
do $$ begin assert (select count(*) from village_private.translation_attempts)=2; end $$;
CHECK
`;
const image = 'public.ecr.aws/supabase/postgres:17.12.0.002';
const result = spawnSync('docker', [
  'run', '--rm', '--network', 'none', '--user', 'postgres',
  '--entrypoint', '/bin/bash', '-i', image, '-s',
], {input: program, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024});
if (result.error) throw result.error;
process.stderr.write(result.stderr);
if (result.status !== 0) process.exit(result.status ?? 1);

const groups = new Map();
let batch;
for (const row of result.stdout.trim().split('\n')) {
  const cols = row.split(' ');
  if (cols[0] === 'batch') {
    const key = cols[1] + ' clients=' + cols[2];
    if (!groups.has(key)) groups.set(key, []);
    batch = groups.get(key);
  } else {
    assert.ok(batch && Number.isFinite(Number(cols[2])), row);
    batch.push(Number(cols[2]));
  }
}
assert.equal(groups.size, 4);
for (const [key, times] of groups) {
  const clients = Number(key.split('=')[1]);
  assert.equal(times.length, 1000 * clients);
  times.sort((a,b) => a-b);
  const percentile = p => times[Math.ceil(p * times.length) - 1];
  console.log(key, 'n=' + times.length, 'p50_us=' + percentile(.5), 'p95_us=' + percentile(.95));
}
