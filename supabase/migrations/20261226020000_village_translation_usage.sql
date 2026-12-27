-- Aggregate the same short-lived reservations used by village_translate.
-- Never return the network identifier, post, reader or translated text.
create function public.village_translation_usage(p_since_ms bigint default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  hdr jsonb := current_setting('request.headers',true)::jsonb;
  stamp timestamptz := date_trunc('milliseconds',statement_timestamp());
  last_report timestamptz;
  today_start timestamptz := date_trunc('day', stamp at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
  -- Keep in sync with the reservation limit in public.village_translate.
  daily_limit constant integer := 100;
begin
  if not exists(select 1 from village_private.backend
      where digest=sha256(convert_to(hdr->>'x-village-service','UTF8'))) then
    return null;
  end if;
  -- After a missed day the old baseline is no longer available. Do not
  -- represent a partial reporting interval as a full one.
  if p_since_ms between 1 and 9999999999999 then
    last_report := to_timestamp(p_since_ms / 1000.0);
    if last_report < stamp - interval '24 hours' or last_report > stamp then
      last_report := null;
    end if;
  end if;
  return (
    select jsonb_build_object(
      'as_of_ms',floor(extract(epoch from stamp)*1000)::bigint,
      'since_last',case when last_report is not null then count(*) filter(where started_at >= last_report) end,
      'today_kst',count(*) filter(where started_at >= today_start),
      'used_24h',count(*),
      'limit_24h',daily_limit,
      'remaining',greatest(0,daily_limit-count(*)))
    from village_private.translation_attempts
    where started_at > stamp - interval '24 hours' and started_at < stamp
  );
end $$;
revoke all on function public.village_translation_usage(bigint) from public,anon,authenticated;
grant execute on function public.village_translation_usage(bigint) to anon;
