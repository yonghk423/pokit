-- No copy of the original, nickname, account or raw IP. A post owns at most
-- one cached translation per language, including an in-flight reservation.
create table village_private.translations (
  post_id bigint not null references village_private.posts(id) on delete cascade,
  target text not null check (target in ('ko','en','ja','zh-TW')),
  lease uuid not null default gen_random_uuid(),
  started_at timestamptz not null default clock_timestamp(),
  translation text check (length(translation) between 1 and 1200),
  primary key (post_id, target)
);
create table village_private.translation_attempts (
  started_at timestamptz not null default clock_timestamp(),
  network text not null
);
alter table village_private.translations enable row level security;
alter table village_private.translation_attempts enable row level security;
revoke all on village_private.translations, village_private.translation_attempts from public, anon, authenticated;

create function village_private.clear_translations() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  delete from village_private.translations where post_id=old.id;
  return new;
end $$;
revoke all on function village_private.clear_translations() from public,anon,authenticated;
create trigger clear_translations after update of reason, locale, moderated on village_private.posts
for each row when (old.reason is distinct from new.reason or old.locale is distinct from new.locale
  or old.moderated is distinct from new.moderated)
execute function village_private.clear_translations();

-- The authenticated Edge gateway reserves a slot before contacting OpenAI.
-- Replies are committed only if the lease and the currently public text still match.
create function public.village_translate(
  p_id bigint, p_language text, p_hash text,
  p_lease uuid default null, p_text text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  hdr jsonb := current_setting('request.headers',true)::jsonb;
  net text := hdr->>'x-village-network';
  original text;
  cached village_private.translations%rowtype;
  stamp timestamptz;
begin
  if not exists(select from village_private.backend
      where released and digest=sha256(convert_to(hdr->>'x-village-service','UTF8')))
     or net is null or net !~ '^[0-9a-f]{64}$' then return null; end if;
  if p_language is null or p_language not in ('ko','en','ja','zh-TW') or
     p_hash is null or p_hash !~ '^[0-9a-f]{64}$' or
     (p_lease is null) <> (p_text is null) then return null; end if;
  if not exists(select from village_private.policy where mode in ('on','read_only'))
    then return jsonb_build_object('error','maintenance'); end if;

  select p.reason into original from village_private.posts p
    join village_private.profiles f on f.owner_id=p.owner_id
    where p.id=p_id and p.locale is not null and not p.moderated
      and village_private.visible_to(null,p.owner_id,p.id,p.moderated)
      and encode(sha256(convert_to(p.reason,'UTF8')),'hex')=p_hash for share of p;
  if not found then return jsonb_build_object('error','missing'); end if;

  if p_lease is not null then
    update village_private.translations set translation=p_text
      where post_id=p_id and target=p_language and lease=p_lease and translation is null;
    if not found then return jsonb_build_object('error','missing'); end if;
    return jsonb_build_object('text',p_text);
  end if;

  -- Serialize short reservation transactions across all Edge workers, never
  -- hold a database transaction open while waiting on the provider.
  perform pg_advisory_xact_lock(259440, 2);
  stamp := clock_timestamp();
  select * into cached from village_private.translations where post_id=p_id and target=p_language;
  if cached.translation is not null then return jsonb_build_object('text',cached.translation); end if;
  if cached.started_at > stamp - interval '30 seconds'
    then return jsonb_build_object('error','pending'); end if;

  delete from village_private.translation_attempts where started_at<=stamp-interval '24 hours';
  if (select count(*) from village_private.translation_attempts) >= 100 or
     (select count(*) from village_private.translation_attempts
        where network=net and started_at>stamp-interval '1 minute') >= 10 then
    return jsonb_build_object('error','limited');
  end if;
  insert into village_private.translation_attempts(network,started_at) values(net,stamp);
  insert into village_private.translations(post_id,target,started_at) values(p_id,p_language,stamp)
    on conflict (post_id,target) do update set lease=gen_random_uuid(),started_at=stamp
    returning * into cached;
  return jsonb_build_object('source',original,'lease',cached.lease);
end $$;
revoke all on function public.village_translate(bigint,text,text,uuid,text) from public,authenticated,anon;
grant execute on function public.village_translate(bigint,text,text,uuid,text) to anon;
