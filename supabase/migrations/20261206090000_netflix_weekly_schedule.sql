begin;

alter table public.daylight_recommendation_openai_usage alter column user_id drop not null;

select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'netflix_weekly_token')
where not exists (select 1 from vault.secrets where name = 'netflix_weekly_token');

create or replace function public.authorize_netflix_weekly(p_token text) returns boolean
language sql security definer set search_path = '' as $$
  select p_token is not null and exists (
    select 1 from vault.decrypted_secrets
    where name = 'netflix_weekly_token' and decrypted_secret = p_token
  );
$$;
revoke all on function public.authorize_netflix_weekly(text) from public, anon, authenticated;
grant execute on function public.authorize_netflix_weekly(text) to service_role;

create or replace function public.claim_netflix_weekly(p_week date) returns timestamptz
language sql set search_path = '' as $$
  insert into public.netflix_weekly_picks (week, claimed_at)
  values (p_week, now())
  on conflict (week) do update set claimed_at = excluded.claimed_at
  where public.netflix_weekly_picks.claimed_at < now() - interval '10 minutes'
    and coalesce(jsonb_array_length(public.netflix_weekly_picks.picks), 0) <> 14
  returning claimed_at;
$$;
revoke all on function public.claim_netflix_weekly(date) from public, anon, authenticated;
grant execute on function public.claim_netflix_weekly(date) to service_role;

-- 00:00 UTC is 09:00 KST. Subsequent runs retry only while this week's bundle is missing.
select cron.schedule('netflix-weekly-picks', '0 * * * *', $cron$
  select net.http_post(
    url := 'https://wvvtyaxsedpqiscogrwk.supabase.co/functions/v1/daily-recommendation/netflix-refresh',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-netflix-token',
      (select decrypted_secret from vault.decrypted_secrets where name = 'netflix_weekly_token')),
    body := '{}'::jsonb
  ) where not exists (
    select 1 from public.netflix_weekly_picks
    where week = date_trunc('week', (now() at time zone 'UTC') - interval '2 days')::date - 1
      and jsonb_array_length(picks) = 14
  );
$cron$);
notify pgrst, 'reload schema';
commit;
