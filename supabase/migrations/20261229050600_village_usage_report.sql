begin;
-- Reuse the translation reader's service authentication and reporting timestamp.
create or replace function public.village_usage_report(p_since_ms bigint default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  report jsonb := public.village_translation_usage(p_since_ms);
  stamp timestamptz;
  day_start timestamptz;
  cycle_start date;
  previous timestamptz;
  nana jsonb;
begin
  if report is null then return null; end if;
  stamp := to_timestamp((report->>'as_of_ms')::bigint / 1000.0);
  day_start := date_trunc('day',stamp at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
  cycle_start := date_trunc('month',(stamp at time zone 'Asia/Seoul')::date - 18)::date + 18;
  if report->>'since_last' is not null then previous := to_timestamp(p_since_ms / 1000.0); end if;
  -- Count budgeted attempts, including conservative failure reservations.
  select jsonb_build_object(
    'since_count',case when previous is not null then count(*) filter(where started >= previous) end,
    'since_micro',case when previous is not null then coalesce(sum(micro) filter(where started >= previous),0) end,
    'today_count',count(*) filter(where started >= day_start),
    'today_micro',coalesce(sum(micro) filter(where started >= day_start),0),
    'month_count',count(*) filter(where period = cycle_start),
    'month_micro',coalesce(sum(micro) filter(where period = cycle_start),0),
    'budget_micro',(select monthly_micro from village_private.cafe_ai_config where singleton)
  ) into nana from village_private.cafe_meter
    where started < stamp and micro > 0 and (period = cycle_start or started >= previous);
  return report || jsonb_build_object('nana', nana);
end $$;
revoke all on function public.village_usage_report(bigint) from public,anon,authenticated;
grant execute on function public.village_usage_report(bigint) to anon;
commit;
