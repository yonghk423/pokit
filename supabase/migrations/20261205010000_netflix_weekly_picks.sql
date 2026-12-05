create table public.netflix_weekly_picks (
  week date primary key,
  claimed_at timestamptz not null,
  picks jsonb
);
alter table public.netflix_weekly_picks enable row level security;
revoke all on public.netflix_weekly_picks from public, anon, authenticated;
grant select, insert, update on public.netflix_weekly_picks to service_role;
