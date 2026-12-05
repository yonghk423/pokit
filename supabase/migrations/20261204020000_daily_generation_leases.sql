-- Transient concurrency guards. No prompts or recommendation results are stored.
create table public.daily_generation_leases (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  locale text not null,
  lease uuid not null,
  expires_at timestamptz not null,
  primary key (user_id, day, locale)
);
alter table public.daily_generation_leases enable row level security;
revoke all on public.daily_generation_leases from anon, authenticated;
grant select, insert, update, delete on public.daily_generation_leases to service_role;

create function public.claim_daily_generation(p_user uuid, p_day date, p_locale text, p_lease uuid)
returns boolean language plpgsql set search_path = '' as $$
begin
  delete from public.daily_generation_leases where expires_at <= now();
  insert into public.daily_generation_leases values
    (p_user, p_day, p_locale, p_lease, now() + interval '10 minutes')
    on conflict do nothing;
  return found;
end;
$$;
revoke all on function public.claim_daily_generation(uuid,date,text,uuid) from public, anon, authenticated;
grant execute on function public.claim_daily_generation(uuid,date,text,uuid) to service_role;
