create table if not exists public.music_recommendation_cache (
  market text primary key check (market in ('KR', 'JP', 'TW', 'US')),
  fetched_at timestamptz not null,
  picks jsonb not null check (jsonb_typeof(picks) = 'array')
);

alter table public.music_recommendation_cache enable row level security;
revoke all on public.music_recommendation_cache from anon, authenticated;
grant select, insert, update on public.music_recommendation_cache to service_role;
