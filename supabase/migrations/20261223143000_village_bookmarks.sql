-- Private per-reader picks. Removing either account or the post clears its links.
create table village_private.bookmarks (
  owner_id uuid references auth.users on delete cascade,
  post_id bigint references village_private.posts on delete cascade,
  primary key (owner_id, post_id)
);
create index on village_private.bookmarks(post_id);
alter table village_private.bookmarks enable row level security;
revoke all on village_private.bookmarks from public, anon, authenticated;

-- Extend the authenticated feed in place. Keep its session checks, per-reader
-- lock, visibility policy and (created_at, id) cursor for all three tabs.
do $migration$
declare
  definition text := pg_get_functiondef('public.village_feed(text,jsonb,uuid,text,text)'::regprocedure);
  allowed text := $old$'rename','hide','report','block','blocks','unblock','activity'$old$;
  wipe text := $old$delete from village_private.hearts where owner_id=actor;$old$;
  actions text := $old$if action in ('report','hide','block') then$old$;
  flags text := $old$'mine',p.owner_id=actor,'version',p.version$old$;
  scope text := $old$and (action<>'list' or data->>'scope' is distinct from 'mine' or owner_id=actor)$old$;
begin
  if position(allowed in definition)=0 or position(wipe in definition)=0
    or position(actions in definition)=0 or position(flags in definition)=0
    or position(scope in definition)=0 then
    raise exception 'Unexpected village_feed definition';
  end if;
  definition := replace(definition, allowed, allowed || $new$,'bookmark'$new$);
  definition := replace(definition, wipe, wipe || $new$
    delete from village_private.bookmarks where owner_id=actor;$new$);
  definition := replace(definition, actions, $new$
  if action='bookmark' then
    if jsonb_typeof(data->'bookmarked') is distinct from 'boolean' then
      return jsonb_build_object('error','invalid');
    end if;
    post_key := (data->>'id')::bigint;
    select * into target from village_private.posts
      where id=post_key and locale is not null
        and village_private.visible_to(actor,owner_id,id,moderated) for share;
    if not found then return jsonb_build_object('error','missing'); end if;
    if target.owner_id=actor then return jsonb_build_object('error','forbidden'); end if;
    if data->'bookmarked'='true'::jsonb then
      insert into village_private.bookmarks(owner_id,post_id) values(actor,post_key)
        on conflict do nothing;
    else
      delete from village_private.bookmarks where owner_id=actor and post_id=post_key;
    end if;
    return jsonb_build_object('bookmarked', data->'bookmarked');
  end if;
  $new$ || actions);
  definition := replace(definition, flags, $new$
    'bookmarked',exists(select from village_private.bookmarks bm where bm.owner_id=actor and bm.post_id=p.id),
    $new$ || flags);
  execute replace(definition, scope, scope || $new$
   and (action<>'list' or data->>'scope' is distinct from 'bookmarks'
        or id in (select bm.post_id from village_private.bookmarks bm where bm.owner_id=actor))$new$);
end
$migration$;
