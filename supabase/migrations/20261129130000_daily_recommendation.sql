-- Claim before calling the provider. A timed-out request may already be billable.
create table if not exists public.daily_recommendations (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  status text not null check (status in ('pending','ready','failed')),
  result jsonb,
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.daily_recommendations enable row level security;
revoke all on public.daily_recommendations from anon, authenticated, public;
grant select, insert, update, delete on public.daily_recommendations to service_role;
