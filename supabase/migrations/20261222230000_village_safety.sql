-- Moderation is restricted to a dedicated database role, never to an app JWT.
create table village_private.policy (
 singleton boolean primary key default true check(singleton),
 mode text not null default 'on' check(mode in ('on','read_only','off'))
);
insert into village_private.policy default values;
alter table village_private.posts add column moderated boolean not null default false;
alter table village_private.profiles add column author_key uuid unique not null default gen_random_uuid();
create table village_private.restrictions (
 id bigint generated always as identity unique,
 owner_id uuid primary key references auth.users on delete cascade,
 writing boolean not null default false, nickname boolean not null default false
);
create table village_private.blocks (
 owner_id uuid references auth.users on delete cascade,
 blocked_id uuid references auth.users on delete cascade,
 id uuid unique not null default gen_random_uuid(), created_at timestamptz not null default now(),
 primary key(owner_id,blocked_id), check(owner_id<>blocked_id)
);
create index on village_private.blocks(blocked_id);
create table village_private.hidden (
 owner_id uuid references auth.users on delete cascade,
 post_id bigint references village_private.posts on delete cascade,
 primary key(owner_id,post_id)
);
create index on village_private.hidden(post_id);
create table village_private.reports (
 id bigint generated always as identity primary key,
 post_id bigint not null,
 author_id uuid references auth.users on delete set null,
 reporter_id uuid references auth.users on delete set null,
 kind text not null check(kind in ('post','nickname')),
 reason text not null check(reason in ('abuse','spam','personal','threat','other')),
 snapshot text not null,
 created_at timestamptz not null default now(), resolved_at timestamptz,
 unique(reporter_id,post_id,kind)
);
create index on village_private.reports(created_at);
create index on village_private.reports(author_id);
create index on village_private.reports(reporter_id);
create table village_private.audit (
 id bigint generated always as identity primary key,
 occurred_at timestamptz not null default now(), operator_name text not null,
 operation text not null, report_id bigint, post_id bigint, mode text, restriction_id bigint
);
create index on village_private.audit(occurred_at);
create table village_private.events (
 owner_id uuid references auth.users on delete cascade, network text,
 operation text not null, at_time timestamptz not null default clock_timestamp()
);
create index on village_private.events(owner_id,operation,at_time);
create index on village_private.events(network,operation,at_time);
create index on village_private.events(at_time);
alter table village_private.policy enable row level security;
alter table village_private.restrictions enable row level security;
alter table village_private.blocks enable row level security;
alter table village_private.hidden enable row level security;
alter table village_private.reports enable row level security;
alter table village_private.audit enable row level security;
alter table village_private.events enable row level security;
revoke all on all tables in schema village_private from public,anon,authenticated;

create function village_private.purge_expired() returns void language plpgsql set search_path='' as $$
begin
 delete from village_private.reports where created_at < now()-interval '30 days';
 delete from village_private.audit where occurred_at < now()-interval '90 days';
 delete from village_private.events where at_time < now()-interval '24 hours';
 delete from village_private.requests where created_at < now()-interval '24 hours';
 delete from village_private.sessions where expires_at<=now();
 delete from village_private.tickets where expires_at<=now();
end $$;
-- Server-managed installs can run this hourly. Local PGlite has no job runner.
do $$
begin
 if exists(select 1 from pg_available_extensions where name='pg_cron') and
    position('pg_cron' in current_setting('shared_preload_libraries',true))>0 then
   create extension if not exists pg_cron;
 end if;
 if exists(select 1 from pg_extension where extname='pg_cron') then
   perform cron.schedule('village-retention','17 * * * *','select village_private.purge_expired()');
 end if;
end $$;

create function village_private.visible_to(reader uuid, author uuid, post bigint, moderated boolean)
returns boolean language sql stable set search_path='' as $$
 select reader is not distinct from author or (
   not moderated and not exists(select from village_private.hidden where owner_id=reader and post_id=post)
   and not exists(select from village_private.blocks where owner_id=reader and blocked_id=author)
 )
$$;
-- Called under the reader lock. Only successful actions are recorded. Trusted
-- proxy IP tags are supplied by the web server, never taken from JSON input.
create function village_private.wait_seconds(reader uuid, op text, net text) returns integer
language plpgsql set search_path='' as $$
declare until_time timestamptz; day_time timestamptz; network_time timestamptz;
begin
 select at_time+interval '1 minute' into until_time from village_private.events
 where owner_id=reader and operation=op and at_time>clock_timestamp()-interval '1 minute'
 order by at_time desc offset (case op when 'publish' then 1 when 'heart' then 29 else 9 end) limit 1;
 if op='publish' then
   select at_time+interval '24 hours' into day_time from village_private.events
   where owner_id=reader and operation=op and at_time>clock_timestamp()-interval '24 hours'
   order by at_time desc offset 9 limit 1;
 end if;
 if net is not null then
   perform pg_advisory_xact_lock(hashtextextended(net,1));
   select at_time+interval '1 minute' into network_time from village_private.events
   where network=net and operation=op and at_time>clock_timestamp()-interval '1 minute'
   order by at_time desc offset (case op when 'publish' then 59 when 'heart' then 599 else 199 end) limit 1;
 end if;
 return greatest(0,ceil(extract(epoch from (greatest(until_time,day_time,network_time)-clock_timestamp())))::integer);
end $$;
revoke all on all functions in schema village_private from public,anon,authenticated;

-- Account deletion never accepts an arbitrary user id or a web ticket.
create function public.delete_my_daylight_account(confirm_deletion boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if confirm_deletion is not true or actor is null then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text,0));
 delete from auth.users where id=actor and is_anonymous is true;
 return found;
end $$;
revoke all on function public.delete_my_daylight_account(boolean) from public,anon;
grant execute on function public.delete_my_daylight_account(boolean) to authenticated;

create schema village_ops;
revoke all on schema village_ops from public,anon,authenticated;
do $$ begin
 if not exists(select from pg_roles where rolname='village_moderator') then
   create role village_moderator nologin noinherit;
 end if;
end $$;
grant usage on schema village_ops to village_moderator;
create function village_ops.manage(op text, ticket bigint default null, value text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r village_private.reports%rowtype; rows jsonb; post bigint; author uuid;
begin
 perform village_private.purge_expired();
 if op='queue' then
   select coalesce(jsonb_agg(to_jsonb(x)),'[]') into rows from (
     select a.id,a.post_id,a.kind,a.reason,a.snapshot,a.created_at,
       coalesce(p.moderated,false) as removed, p.id is null as deleted,
       coalesce(s.writing,false) as writing_limited,coalesce(s.nickname,false) as name_limited
     from village_private.reports a left join village_private.posts p on p.id=a.post_id
     left join village_private.restrictions s on s.owner_id=a.author_id
     where a.resolved_at is null
     order by (a.reason in ('threat','personal')) desc,a.created_at,a.id limit 100
   ) x;
   return jsonb_build_object('mode',(select mode from village_private.policy),'reports',rows);
 elsif op='restrictions' then
   return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'writing',writing,'nickname',nickname)),'[]')
    from village_private.restrictions where writing or nickname);
 elsif op in ('resume_id','release_name_id') then
   update village_private.restrictions set writing=writing and op<>'resume_id',nickname=nickname and op<>'release_name_id' where id=ticket;
   if not found then raise exception 'restriction unavailable'; end if;
 elsif op='history' then
   return (select coalesce(jsonb_agg(to_jsonb(x)),'[]') from
     (select * from village_private.audit order by id desc limit 100) x);
 elsif op='mode' then
   if value is null or value not in ('on','read_only','off') then raise exception 'invalid mode'; end if;
   update village_private.policy set mode=value;
 elsif op='purge' then return '{"ok":true}';
 else
   if op in ('hide_post','restore_post') then
     post:=ticket;
   else
     select * into strict r from village_private.reports where id=ticket for update;
     post:=r.post_id; author:=r.author_id;
   end if;
   if op in ('hide','restore','hide_post','restore_post') then
     update village_private.posts set moderated=op in ('hide','hide_post') where id=post;
     if not found then raise exception 'post unavailable'; end if;
   elsif op in ('suspend','resume','restrict_name','release_name') and author is not null then
     insert into village_private.restrictions(owner_id) values(author) on conflict do nothing;
     update village_private.restrictions set
       writing=case when op in ('suspend','resume') then op='suspend' else writing end,
       nickname=case when op in ('restrict_name','release_name') then op='restrict_name' else nickname end
       where owner_id=author;
   elsif op='resolve' then
     update village_private.reports set resolved_at=clock_timestamp() where id=ticket;
   else raise exception 'invalid operation or unavailable author'; end if;
 end if;
 insert into village_private.audit(operator_name,operation,report_id,post_id,mode,restriction_id)
 values(session_user,op,r.id,post,case when op='mode' then value end,
 case when op in ('resume_id','release_name_id') then ticket else (select id from village_private.restrictions where owner_id=author) end);
 return '{"ok":true}';
end $$;
revoke all on function village_ops.manage(text,bigint,text) from public,anon,authenticated;
grant execute on function village_ops.manage(text,bigint,text) to village_moderator;
-- Replace the v2 RPC atomically so every entry point uses the same visibility and policy checks.
create or replace function public.village_feed(action text, data jsonb, doc uuid, token text, csrf text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid;
 current_mode text;
 restrictions village_private.restrictions%rowtype;
 net text:=current_setting('request.headers',true)::jsonb->>'x-village-network';
 wait_for int;
 counted boolean:=false;
 name_limited boolean:=false;
 scope_id uuid;
 result jsonb;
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
 if action is null or action not in ('public','list','lookup','status','publish','edit','heart','remove','rename','hide','report','block','blocks','unblock','activity') then return null; end if;
 if net !~ '^[0-9a-f]{64}$' then net:=null; end if;
 select mode into strict current_mode from village_private.policy for share;
 if current_mode='off' and action<>'activity' then return jsonb_build_object('error','maintenance','mode','off'); end if;
 if action <> 'public' then
   select owner_id into actor from village_private.sessions
    where document_id=doc and digest=sha256(convert_to(token,'UTF8'))
      and csrf_digest=sha256(convert_to(csrf,'UTF8')) and expires_at>clock_timestamp();
   if actor is null then return null; end if;
   if action not in ('list','lookup','blocks','status') then
     -- Serialize a reader's retries, including concurrent first publications.
     perform pg_advisory_xact_lock(hashtextextended(actor::text,0));
   end if;
   -- A blocked concurrent write cannot outlive an activity wipe.
   if not exists(select from village_private.sessions where digest=sha256(convert_to(token,'UTF8'))
     and owner_id=actor and expires_at>clock_timestamp()) then return null; end if;
   select * into restrictions from village_private.restrictions where owner_id=actor;
   name_limited:=coalesce(restrictions.nickname,false);
   select nickname into nick from village_private.profiles where owner_id=actor;
 end if;
 if action='activity' then
   if data->'confirm' is distinct from 'true'::jsonb then return jsonb_build_object('error','invalid'); end if;
   delete from village_private.posts where owner_id=actor;
   delete from village_private.hearts where owner_id=actor;
   delete from village_private.profiles where owner_id=actor;
   delete from village_private.requests where owner_id=actor;
   delete from village_private.sessions where owner_id=actor;
   delete from village_private.tickets where owner_id=actor;
   return jsonb_build_object('erased',true);
 end if;
 if action in ('report','hide','block') then
   post_key:=(data->>'id')::bigint;
   select * into target from village_private.posts where id=post_key and locale is not null and not moderated for share;
   if not found then return jsonb_build_object('error','missing'); end if;
   if target.owner_id=actor then return jsonb_build_object('error','forbidden'); end if;
   if action='block' then
     insert into village_private.blocks(owner_id,blocked_id) values(actor,target.owner_id) on conflict do nothing;
     select author_key into scope_id from village_private.profiles where owner_id=target.owner_id;
     return jsonb_build_object('blocked',scope_id);
   end if;
   if action='report' then
     if coalesce(data->>'kind','') not in ('post','nickname') or coalesce(data->>'reason','') not in ('abuse','spam','personal','threat','other')
        then return jsonb_build_object('error','invalid'); end if;
     perform village_private.purge_expired();
     insert into village_private.reports(post_id,reporter_id,author_id,kind,reason,snapshot)
     values(post_key,actor,target.owner_id,data->>'kind',data->>'reason',
       case when data->>'kind'='nickname' then target.nickname else target.reason end) on conflict do nothing;
   end if;
   insert into village_private.hidden values(actor,post_key) on conflict do nothing;
   return jsonb_build_object('hidden',post_key::text);
 elsif action in ('blocks','unblock') then
   if action='unblock' then
     delete from village_private.blocks where owner_id=actor and id=(data->>'blockId')::uuid;
   end if;
   select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'nickname',
      case when not coalesce(s.nickname,false) then f.nickname end) order by x.created_at desc),'[]') into result
   from village_private.blocks x left join village_private.profiles f on f.owner_id=x.blocked_id
    left join village_private.restrictions s on s.owner_id=x.blocked_id where x.owner_id=actor;
   return jsonb_build_object('blocks',result);
 end if;
 if action in ('publish','edit','heart','remove','status') then
   if coalesce(req,'') !~ '^[0-9a-f]{32}$' then return jsonb_build_object('error','invalid'); end if;
   select post_id into post_key from village_private.requests
    where owner_id=actor and operation=case when action='status' then data->>'operation' else action end
    and request_key=req and created_at>now()-interval '24 hours';
   cached:=found;
   if action='status' and not cached then
     -- Stop before the external catalogue request. The write checks again under lock.
     if data->>'operation'='publish' and data->'preflight'='true'::jsonb then
       if current_mode='read_only' then return jsonb_build_object('error','readOnly','mode',current_mode); end if;
       if restrictions.writing or name_limited then return jsonb_build_object('error','restricted'); end if;
       if exists(select from village_private.posts where owner_id=actor and source=data->>'source'
         and item_id=(data->>'itemId')::bigint and locale is not null) then return jsonb_build_object('error','duplicate'); end if;
       wait_for:=village_private.wait_seconds(actor,'publish',net);
       if wait_for>0 then return jsonb_build_object('error','limited','retryAfter',wait_for); end if;
     end if;
     return jsonb_build_object('pending',true);
   end if;
   if cached and action='remove' then return jsonb_build_object('removed',post_key::text); end if;
 end if;
 if not cached and action in ('publish','edit','heart','rename') then
   if current_mode='read_only' then return jsonb_build_object('error','readOnly','mode',current_mode); end if;
   if restrictions.writing or (name_limited and action in ('rename','publish')) then
     return jsonb_build_object('error','restricted');
   end if;
   if action in ('rename','edit') then
     wait_for:=village_private.wait_seconds(actor,action,net);
     if wait_for>0 then return jsonb_build_object('error','limited','retryAfter',wait_for); end if;
     counted:=true;
   end if;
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
     insert into village_private.events(owner_id,operation,network) values(actor,action,net);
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
   wait_for:=village_private.wait_seconds(actor,action,net);
   if wait_for>0 then return jsonb_build_object('error','limited','retryAfter',wait_for); end if;
   counted:=true;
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
   if action='edit' and target.moderated then return jsonb_build_object('error','restricted'); end if;
   if action='heart' then
     if not village_private.visible_to(actor,target.owner_id,post_key,target.moderated)
       then return jsonb_build_object('error','missing'); end if;
     if data->'liked'='true'::jsonb then
       if not exists(select from village_private.hearts where post_id=post_key and owner_id=actor) then
         wait_for:=village_private.wait_seconds(actor,action,net);
         if wait_for>0 then return jsonb_build_object('error','limited','retryAfter',wait_for); end if;
         counted:=true;
       end if;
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
 if counted then
   delete from village_private.events where at_time<now()-interval '24 hours';
   insert into village_private.events(owner_id,operation,network) values(actor,action,net);
 end if;
 if not cached and action in ('publish','edit','remove','heart') then
   delete from village_private.requests where created_at<=now()-interval '24 hours';
   insert into village_private.requests(owner_id,operation,request_key,post_id) values(actor,action,req,post_key);
   if action='remove' then return jsonb_build_object('removed',post_key::text); end if;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object(
    'id',p.id::text,'nickname',case when coalesce(s.nickname,false) then null else p.nickname end,'reason',p.reason,'createdAt',p.created_at,'locale',p.locale,
    'entry',jsonb_build_object('source',p.source,'book',p.book),
    'likes',(select count(*) from village_private.hearts h where h.post_id=p.id))
    || case when actor is null then '{}'::jsonb else jsonb_build_object(
    'liked',exists(select 1 from village_private.hearts h where h.post_id=p.id and h.owner_id=actor),
    'mine',p.owner_id=actor,'version',p.version,'authorKey',f.author_key,'moderated',p.moderated) end order by p.created_at desc,p.id desc),'[]'::jsonb) into cards
 from (select * from village_private.posts where locale is not null
   and village_private.visible_to(actor,owner_id,id,moderated)
   and (post_key is null or id=post_key)
   and (action<>'list' or data->>'scope' is distinct from 'mine' or owner_id=actor)
   and (created_at,id)<(cursor_at,cursor_id) order by created_at desc,id desc limit 21) p
 join village_private.profiles f on f.owner_id=p.owner_id
 left join village_private.restrictions s on s.owner_id=p.owner_id;
 if post_key is not null and jsonb_array_length(cards)=0 then return jsonb_build_object('error','missing'); end if;
 return jsonb_build_object('mode',current_mode,'posts',cards-20,'hasMore',jsonb_array_length(cards)>20)
   || case when actor is null then '{}'::jsonb else jsonb_build_object('nickname',nick,'restricted',coalesce(restrictions.writing,false),'nameLimited',name_limited) end;
exception when data_exception or integrity_constraint_violation then
 return jsonb_build_object('error','invalid');
end $$;
