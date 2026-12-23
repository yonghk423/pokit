-- Register a name before the first post. Keep the same session, lock,
-- moderation, rate limit and validation path as an existing reader's rename.
do $migration$
declare
  definition text := pg_get_functiondef('public.village_feed(text,jsonb,uuid,text,text)'::regprocedure);
  guard text := $old$if action='rename' and nick is null then return jsonb_build_object('error','forbidden'); end if;$old$;
  change_name text := 'update village_private.profiles set nickname=nick where owner_id=actor;';
begin
  if position(guard in definition)=0 or position(change_name in definition)=0 then
    raise exception 'Unexpected village_feed definition';
  end if;
  definition := replace(definition, guard, $new$
    if action='rename' and nick is null and
      (data->'consent' is distinct from 'true'::jsonb or data->>'consentVersion' is distinct from '1')
    then return jsonb_build_object('error','consent'); end if;
    if action='rename' and nick is not null and data->'create' = 'true'::jsonb then
      return jsonb_build_object('nickname',nick);
    end if;$new$);
  execute replace(definition, change_name, $new$
    insert into village_private.profiles(owner_id,nickname,consent_version)
      values(actor,nick,1) on conflict(owner_id) do update set nickname=excluded.nickname;$new$);
end
$migration$;
