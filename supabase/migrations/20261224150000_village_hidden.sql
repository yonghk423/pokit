-- The hidden tab must still enforce moderation, blocks and rollout isolation.
do $migration$
declare
  definition text := pg_get_functiondef('public.village_feed(text,jsonb,uuid,text,text)'::regprocedure);
  allowed text := $old$'unblock','activity','bookmark'$old$;
  actions text := $old$if action='bookmark' then$old$;
  feed text := $old$and village_private.visible_to(actor,owner_id,id,moderated)
   and (post_key is null or id=post_key)$old$;
begin
  if position(allowed in definition)=0 or position(actions in definition)=0
     or position(feed in definition)=0 then
    raise exception 'Unexpected village_feed definition';
  end if;
  definition := replace(definition, allowed, allowed || $new$,'unhide'$new$);
  definition := replace(definition, actions, $new$
  if action='unhide' then
    post_key := (data->>'id')::bigint;
    if post_key is null then return jsonb_build_object('error','invalid'); end if;
    delete from village_private.hidden where owner_id=actor and post_id=post_key;
    return jsonb_build_object('unhidden',post_key::text);
  end if;
  $new$ || actions);
  -- A null post skips only the per-post hidden lookup in visible_to.
  execute replace(definition, feed, $new$and case when action='list' and data->>'scope'='hidden' then
      exists(select from village_private.hidden h where h.owner_id=actor and h.post_id=id)
      and village_private.visible_to(actor,owner_id,null,moderated)
    else village_private.visible_to(actor,owner_id,id,moderated) end
   and (post_key is null or id=post_key)$new$);
end
$migration$;
