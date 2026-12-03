create table public.weekly_recommendations (
  user_id uuid not null references auth.users(id) on delete cascade,
  locale text not null,
  start_day date not null,
  lease uuid not null,
  claimed_at timestamptz not null default now(),
  days jsonb,
  primary key (user_id, locale, start_day)
);
alter table public.weekly_recommendations enable row level security;
revoke all on public.weekly_recommendations from public, anon, authenticated;
grant select, insert, update on public.weekly_recommendations to service_role;

create function public.claim_weekly_recommendations(p_user uuid, p_locale text, p_day date)
returns table(start_day date, lease uuid, days jsonb, owned boolean)
language plpgsql set search_path = public as $$
declare
  batch weekly_recommendations%rowtype;
  first_day date;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text || p_locale, 0));
  select w.* into batch from weekly_recommendations w
    where w.user_id=p_user and w.locale=p_locale and p_day between w.start_day and w.start_day+6;
  if found then
    if batch.days is not null or batch.claimed_at > now()-interval '2 minutes' then
      return query select batch.start_day, batch.lease, batch.days, false;
      return;
    end if;
    update weekly_recommendations w set lease=gen_random_uuid(), claimed_at=now()
      where w.user_id=p_user and w.locale=p_locale and w.start_day=batch.start_day returning w.* into batch;
  else
    select max(w.start_day)+7 into first_day from weekly_recommendations w
      where w.user_id=p_user and w.locale=p_locale and w.start_day < p_day;
    first_day := greatest(coalesce(first_day, (now() at time zone 'Asia/Seoul')::date),
                          least(p_day,(now() at time zone 'Asia/Seoul')::date));
    insert into weekly_recommendations as w(user_id,locale,start_day,lease)
      values(p_user,p_locale,first_day,gen_random_uuid()) returning w.* into batch;
  end if;
  return query select batch.start_day, batch.lease, batch.days, true;
end $$;
revoke all on function public.claim_weekly_recommendations(uuid,text,date) from public, anon, authenticated;
grant execute on function public.claim_weekly_recommendations(uuid,text,date) to service_role;
