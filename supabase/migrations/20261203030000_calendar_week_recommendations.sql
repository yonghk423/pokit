create or replace function public.claim_weekly_recommendations(p_user uuid, p_locale text, p_day date)
returns table(start_day date, lease uuid, days jsonb, owned boolean)
language plpgsql set search_path = public as $$
declare
  batch weekly_recommendations%rowtype;
  monday date := p_day - (extract(isodow from p_day)::integer - 1);
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text || p_locale, 0));
  select w.* into batch from weekly_recommendations w
    where w.user_id = p_user and w.locale = p_locale and w.start_day = monday;
  if not found then
    insert into weekly_recommendations as w(user_id, locale, start_day, lease)
      values (p_user, p_locale, monday, gen_random_uuid()) returning w.* into batch;
  elsif batch.days is not null or batch.claimed_at > now() - interval '2 minutes' then
    return query select batch.start_day, batch.lease, batch.days, false;
    return;
  else
    update weekly_recommendations w set lease = gen_random_uuid(), claimed_at = now()
      where w.user_id = p_user and w.locale = p_locale and w.start_day = monday returning w.* into batch;
  end if;
  return query select batch.start_day, batch.lease, batch.days, true;
end $$;

update public.recommendation_cache_policy set revision = revision + 1 where id = 1;
