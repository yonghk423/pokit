-- Only the same-origin API can attest to a catalogue lookup. Provision a random
-- SHA-256 digest from VILLAGE_SERVICE_KEY separately. Empty = deny all.
create table village_private.backend (singleton boolean primary key default true check(singleton), digest bytea not null);
create table village_private.profiles (
 owner_id uuid primary key references auth.users on delete cascade,
 nickname text not null, consent_version int not null check(consent_version=1),
 consented_at timestamptz not null default now()
);
create table village_private.editions (
 source text not null, item_id bigint not null, book jsonb not null,
 checked_at timestamptz not null default now(), primary key(source,item_id)
);
create table village_private.requests (
 owner_id uuid references auth.users on delete cascade,
 operation text, request_key text, post_id bigint not null, created_at timestamptz not null default now(),
 primary key(owner_id,operation,request_key)
);
create index on village_private.requests(created_at);
alter table village_private.posts
 add column version integer not null default 1,
 add column locale text check(locale in ('ko','en','ja','zh-TW')),
 add column updated_at timestamptz not null default now(),
 drop constraint posts_reason_check, drop constraint posts_nickname_check,
 add check(length(reason) between 1 and 1024), add check(length(nickname) between 2 and 96);
-- Pre-consent/stage-one records stay private. They do not reserve the edition.
alter table village_private.posts drop constraint posts_owner_id_source_item_id_key;
create unique index active_edition on village_private.posts(owner_id,source,item_id) where locale is not null;
create index on village_private.posts(created_at desc,id desc) where locale is not null;
create index on village_private.posts(owner_id,created_at desc,id desc) where locale is not null;
alter table village_private.backend enable row level security;
alter table village_private.profiles enable row level security;
alter table village_private.editions enable row level security;
alter table village_private.requests enable row level security;
revoke all on all tables in schema village_private from public,anon,authenticated;

create or replace function public.village_feed(action text, data jsonb, doc uuid, token text, csrf text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid;
 nick text;
 src text:=data->'entry'->>'source';
 b jsonb:=data->'entry'->'book';
 item bigint;
 address text:=b->>'link';
 media text:=coalesce(b->>'coverUrl','');
 body text:=btrim(regexp_replace(data->>'reason','[[:space:]]+',' ','g'));
 post_key bigint;
 target village_private.posts%rowtype;
 req text:=data->>'key';
 cached boolean:=false;
 cards jsonb;
 cursor_at timestamptz:='infinity';
 cursor_id bigint:=9223372036854775807;
begin
 if not exists(select from village_private.backend where digest=sha256(convert_to(
   current_setting('request.headers',true)::jsonb->>'x-village-service','UTF8'))) then return null; end if;
 if action is null or action not in ('public','list','lookup','status','publish','edit','heart','remove','rename') then return null; end if;
 if action <> 'public' then
   select owner_id into actor from village_private.sessions
    where document_id=doc and digest=sha256(convert_to(token,'UTF8'))
      and csrf_digest=sha256(convert_to(csrf,'UTF8')) and expires_at>clock_timestamp();
   if actor is null then return null; end if;
   if action in ('publish','edit','heart','remove','rename') then
     -- Serialize a reader's retries, including concurrent first publications.
     perform pg_advisory_xact_lock(hashtextextended(actor::text,0));
   end if;
   select nickname into nick from village_private.profiles where owner_id=actor;
 end if;
 if action in ('publish','edit','heart','remove','status') then
   if coalesce(req,'') !~ '^[0-9a-f]{32}$' then return jsonb_build_object('error','invalid'); end if;
   select post_id into post_key from village_private.requests
    where owner_id=actor and operation=case when action='status' then data->>'operation' else action end
    and request_key=req and created_at>now()-interval '24 hours';
   cached:=found;
   if action='status' and not cached then return jsonb_build_object('pending',true); end if;
   if cached and action='remove' then return jsonb_build_object('removed',post_key::text); end if;
 end if;
 if not cached and action in ('publish','edit') and
   (coalesce(body,'')='' or body ~ '[[:cntrl:]]' or body ~* '(https?://|www[.]|[^ ]+@[^ ]+[.][a-z]+)')
   then return jsonb_build_object('error','invalid'); end if;
 if not cached and ((action='publish' and nick is null) or action='rename') then
   if action='rename' and nick is null then return jsonb_build_object('error','forbidden'); end if;
   if action='publish' and (data->'consent' is distinct from 'true'::jsonb or data->>'consentVersion' is distinct from '1')
     then return jsonb_build_object('error','consent'); end if;
   nick:=btrim(data->>'nickname');
   if coalesce(length(nick),0)<2 or nick ~* '([[:cntrl:]@/]|admin|moderator|daylight|운영자|관리자|管理員|管理者|運営|데이라이트)'
     then return jsonb_build_object('error','invalid'); end if;
   if action='rename' then
     update village_private.profiles set nickname=nick where owner_id=actor;
     update village_private.posts set nickname=nick where owner_id=actor and locale is not null;
     return jsonb_build_object('nickname',nick);
   end if;
 end if;
 if not cached and action='publish' then
   item:=(b->>'itemId')::bigint;
   if coalesce(data->>'locale','') not in ('ko','en','ja','zh-TW') or item is null
      or coalesce(length(trim(b->>'title')),0) not between 1 and 500
      or length(b->>'author')>300 or length(address)>2048 or length(media)>2048
      or not coalesce(
        (src='yes24' and address ~* ('^https://([a-z0-9-]+[.])*yes24[.]com/product/goods/'||item||'/?([?#].*)?$')
         and (media='' or media ~ '^https://([a-zA-Z0-9-]+[.])*yes24[.]com/'))
        or (src='apple-books' and address ~ ('^https://books[.]apple[.]com/(us|jp|tw)/book/([^?#]*/)?id'||item||'/?([?#].*)?$')
         and (media='' or media ~ '^https://([a-zA-Z0-9-]+[.])*mzstatic[.]com/')),false)
   then return jsonb_build_object('error','invalid'); end if;
   if exists(select from village_private.posts where owner_id=actor and source=src and item_id=item and locale is not null)
    then return jsonb_build_object('error','duplicate'); end if;
   b:=jsonb_strip_nulls(jsonb_build_object('title',b->>'title','itemId',item,
      'author',coalesce(b->>'author',''),'coverUrl',media,'link',address,
      'totalPages',case when b->>'totalPages' ~ '^[1-9][0-9]{0,6}$' then (b->>'totalPages')::int end));
   insert into village_private.profiles(owner_id,nickname,consent_version) values(actor,nick,1) on conflict do nothing;
   insert into village_private.editions(source,item_id,book) values(src,item,b)
    on conflict(source,item_id) do update set book=excluded.book,checked_at=now();
   insert into village_private.posts(owner_id,source,item_id,book,nickname,reason,locale)
    values(actor,src,item,b,nick,body,data->>'locale') returning id into post_key;
 elsif not cached and action in ('edit','heart','remove') then
   post_key:=(data->>'id')::bigint;
   select * into target from village_private.posts where id=post_key and locale is not null for update;
   if not found then return jsonb_build_object('error','missing'); end if;
   if (target.owner_id=actor)=(action='heart') then return jsonb_build_object('error','forbidden'); end if;
   if action='heart' then
     if data->'liked'='true'::jsonb then
       insert into village_private.hearts values(post_key,actor) on conflict do nothing;
     elsif data->'liked'='false'::jsonb then
       delete from village_private.hearts where post_id=post_key and owner_id=actor;
     else return jsonb_build_object('error','invalid'); end if;
   elsif target.version is distinct from (data->>'version')::integer then
     return jsonb_build_object('error','conflict');
   elsif action='edit' then
     update village_private.posts set reason=body,version=version+1,updated_at=now() where id=post_key;
   else
     delete from village_private.posts where id=post_key;
   end if;
 elsif action='lookup' then
   select id into post_key from village_private.posts where owner_id=actor and locale is not null
     and source=data->>'source' and item_id=(data->>'itemId')::bigint;
   if not found then return jsonb_build_object('posts','[]'::jsonb,'nickname',nick); end if;
 elsif action in ('list','public') and data->>'before' is not null then
   cursor_at:=(data->'before'->>'time')::timestamptz;
   cursor_id:=(data->'before'->>'id')::bigint;
   if cursor_at is null or cursor_id is null then return jsonb_build_object('error','invalid'); end if;
 end if;
 if not cached and action in ('publish','edit','remove','heart') then
   delete from village_private.requests where created_at<=now()-interval '24 hours';
   insert into village_private.requests(owner_id,operation,request_key,post_id) values(actor,action,req,post_key);
   if action='remove' then return jsonb_build_object('removed',post_key::text); end if;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object(
    'id',p.id::text,'nickname',p.nickname,'reason',p.reason,'createdAt',p.created_at,'locale',p.locale,
    'entry',jsonb_build_object('source',p.source,'book',p.book),
    'likes',(select count(*) from village_private.hearts h where h.post_id=p.id))
    || case when actor is null then '{}'::jsonb else jsonb_build_object(
    'liked',exists(select 1 from village_private.hearts h where h.post_id=p.id and h.owner_id=actor),
    'mine',p.owner_id=actor,'version',p.version) end order by p.created_at desc,p.id desc),'[]'::jsonb) into cards
 from (select * from village_private.posts where locale is not null
   and (post_key is null or id=post_key)
   and (action<>'list' or data->>'scope' is distinct from 'mine' or owner_id=actor)
   and (created_at,id)<(cursor_at,cursor_id) order by created_at desc,id desc limit 21) p;
 if post_key is not null and jsonb_array_length(cards)=0 then return jsonb_build_object('error','missing'); end if;
 return jsonb_build_object('posts',cards-20,'hasMore',jsonb_array_length(cards)>20)
   || case when actor is null then '{}'::jsonb else jsonb_build_object('nickname',nick) end;
exception when data_exception or integrity_constraint_violation then
 return jsonb_build_object('error','invalid');
end $$;

-- A web message alone must not be able to unlock drafts for arbitrary editions.
-- Called from iOS only for edits entered directly from the reader's own card.
create function public.village_edit_edition(post_id bigint) returns text
language sql security definer set search_path='' as $$
 select source || ':' || item_id::text from village_private.posts
 where owner_id=auth.uid() and id=post_id and locale is not null
$$;
revoke all on function public.village_edit_edition(bigint) from public,anon;
grant execute on function public.village_edit_edition(bigint) to authenticated;
