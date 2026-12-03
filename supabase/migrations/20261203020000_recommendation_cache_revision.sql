-- Operators increment this one row to refresh daily and weekly recommendation content.
-- In a release migration that changes recommendations, run this once:
-- update public.recommendation_cache_policy set revision = revision + 1 where id = 1;
create table public.recommendation_cache_policy (
  id smallint primary key check (id = 1),
  revision integer not null check (revision > 0)
);
insert into public.recommendation_cache_policy (id, revision) values (1, 1);
alter table public.recommendation_cache_policy enable row level security;
revoke all on public.recommendation_cache_policy from public, anon, authenticated;
grant select on public.recommendation_cache_policy to authenticated;
create policy read_recommendation_cache_policy on public.recommendation_cache_policy
  for select to authenticated using (true);
grant select, update (revision) on public.recommendation_cache_policy to service_role;

alter table public.daily_recommendations
  add column cache_revision integer not null default 0,
  drop constraint daily_recommendations_pkey,
  add primary key (user_id, day, locale, cache_revision);
