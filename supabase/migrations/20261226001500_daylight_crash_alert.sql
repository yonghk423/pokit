-- Short-lived delivery slots only. No user data or free-form error descriptions.
create schema if not exists crash_relay;
revoke all on schema crash_relay from public, anon, authenticated;

create table crash_relay.alert_slots (
  reserved_at timestamptz not null default clock_timestamp(),
  kind text not null,
  version text not null,
  error_type text not null
);
alter table crash_relay.alert_slots enable row level security;
revoke all on crash_relay.alert_slots from public, anon, authenticated;

create function public.reserve_daylight_crash_alert(p_kind text, p_version text, p_error_type text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_time_utc timestamptz;
begin
  -- Serialize all Edge workers, including during concurrent cold starts.
  if not pg_try_advisory_xact_lock(259440, 1) then
    return false;
  end if;
  current_time_utc := clock_timestamp();
  delete from crash_relay.alert_slots where reserved_at <= current_time_utc - interval '1 hour';
  if exists (
    select 1 from crash_relay.alert_slots
    where kind = p_kind and version = p_version and error_type = p_error_type
      and reserved_at > current_time_utc - interval '30 seconds'
  ) or (select count(*) from crash_relay.alert_slots
        where reserved_at > current_time_utc - interval '1 minute') >= 6
    or (select count(*) from crash_relay.alert_slots) >= 30 then
    return false;
  end if;
  insert into crash_relay.alert_slots(reserved_at, kind, version, error_type)
  values (current_time_utc, p_kind, p_version, p_error_type);
  return true;
end;
$$;
revoke all on function public.reserve_daylight_crash_alert(text, text, text)
  from public, anon, authenticated;
grant execute on function public.reserve_daylight_crash_alert(text, text, text) to service_role;
