-- Preserve display case. The API already normalizes NFC and whitespace.
-- Existing collisions must be resolved by their owners, never silently renamed.
create unique index village_profiles_nickname_key
  on village_private.profiles (lower(btrim(nickname)));

-- Keep the existing session, moderation, consent and rate-limit checks intact.
do $migration$
declare
  definition text := pg_get_functiondef('public.village_feed(text,jsonb,uuid,text,text)'::regprocedure);
  first_post text := 'insert into village_private.profiles(owner_id,nickname,consent_version) values(actor,nick,1) on conflict do nothing;';
  handler text := 'exception when data_exception or integrity_constraint_violation then';
begin
  if position(first_post in definition)=0 or position(handler in definition)=0
     or position('on conflict(owner_id) do update set nickname=excluded.nickname' in definition)=0 then
    raise exception 'Unexpected village_feed definition';
  end if;
  -- A first post may create a profile too. Only ignore an existing owner.
  definition := replace(definition, first_post, replace(first_post, 'on conflict do', 'on conflict(owner_id) do'));
  execute replace(definition, handler, $new$
exception when unique_violation then
  declare violated text;
  begin
    get stacked diagnostics violated = constraint_name;
    if violated = 'village_profiles_nickname_key' then
      return jsonb_build_object('error','nicknameTaken');
    end if;
    return jsonb_build_object('error','invalid');
  end;
when data_exception or integrity_constraint_violation then$new$);
end
$migration$;
