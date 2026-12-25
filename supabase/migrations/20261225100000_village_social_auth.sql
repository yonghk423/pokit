-- A linked anonymous user keeps the same auth.users.id. No posts, profiles or
-- bookmarks are copied. Pre-upgrade Village cookies cannot gain write access.
alter table village_private.tickets add column login_session uuid;
alter table village_private.sessions add column login_session uuid;

create function village_private.signed_in(reader uuid, sid uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select village_private.admitted(reader) and exists (
    select from auth.users u
    join auth.sessions s on s.user_id=u.id and s.id=sid
    join auth.identities i on i.user_id=u.id
    where u.id=reader and u.is_anonymous is false
      and i.provider in ('google','apple','kakao')
      and (s.not_after is null or s.not_after > now())
      and (u.banned_until is null or u.banned_until <= now())
  )
$$;
revoke all on function village_private.signed_in(uuid,uuid) from public, anon, authenticated;

create or replace function public.issue_village_ticket(document_id uuid) returns text
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); sid uuid:=(auth.jwt()->>'session_id')::uuid;
 ticket text:=gen_random_uuid()::text || gen_random_uuid()::text;
begin
 if actor is null or document_id is null or not village_private.admitted(actor) then return null; end if;
 -- Older builds expect a string at startup. This sentinel only opens the public feed.
 if exists(select from auth.users where id=actor and is_anonymous is true) then return 'guest'; end if;
 if auth.jwt()->>'is_anonymous' is distinct from 'false'
    or not village_private.signed_in(actor,sid) then return null; end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text,0));
 delete from village_private.tickets where owner_id=actor and expires_at<=now();
 if (select count(*) from village_private.tickets where owner_id=actor)>=12 then return null; end if;
 insert into village_private.tickets(digest,document_id,owner_id,expires_at,login_session)
 values(sha256(convert_to(ticket,'UTF8')),document_id,actor,now()+interval '60 seconds',sid);
 return ticket;
end $$;

create or replace function public.exchange_village_ticket(ticket text, doc uuid, session_hash text, csrf_hash text)
returns boolean language plpgsql security definer set search_path='' as $$
declare account uuid; sid uuid;
begin
 if not exists(select from village_private.backend where digest=sha256(convert_to(
   current_setting('request.headers',true)::jsonb->>'x-village-service','UTF8'))) then return false; end if;
 if not coalesce(length(ticket)=72 and session_hash ~ '^[a-f0-9]{64}$' and csrf_hash ~ '^[a-f0-9]{64}$',false)
 then return false; end if;
 update village_private.tickets set consumed_at=clock_timestamp()
 where digest=sha256(convert_to(ticket,'UTF8')) and document_id=doc and consumed_at is null
   and expires_at>clock_timestamp() and village_private.signed_in(owner_id,login_session)
 returning owner_id,login_session into account,sid;
 if not found then return false; end if;
 insert into village_private.sessions(digest,document_id,owner_id,csrf_digest,expires_at,login_session)
 values(decode(session_hash,'hex'),doc,account,decode(csrf_hash,'hex'),now()+interval '30 minutes',sid);
 return true;
end $$;

-- Keep the current moderation, visibility, admission and quota rules intact.
do $migration$
declare
 definition text := pg_get_functiondef('public.village_feed(text,jsonb,uuid,text,text)'::regprocedure);
 guard text := 'and owner_id=actor and expires_at>clock_timestamp()) then return null;';
begin
 if position(guard in definition)=0 then raise exception 'Unexpected village_feed session guard'; end if;
 execute replace(definition,guard,
  'and owner_id=actor and expires_at>clock_timestamp()
    and village_private.signed_in(owner_id,login_session)) then return null;');
end $migration$;

create or replace function public.village_edit_edition(post_id bigint) returns text
language sql security definer set search_path='' as $$
 select source || ':' || item_id::text from village_private.posts
 where owner_id=auth.uid() and id=post_id and locale is not null
 and auth.jwt()->>'is_anonymous'='false'
 and village_private.signed_in(auth.uid(),(auth.jwt()->>'session_id')::uuid)
$$;

create or replace function public.delete_my_daylight_account(confirm_deletion boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); sid uuid:=(auth.jwt()->>'session_id')::uuid;
begin
 if confirm_deletion is not true or actor is null or not village_private.admitted(actor) then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text,0));
 delete from auth.users where id=actor and (is_anonymous is true or
    (auth.jwt()->>'is_anonymous'='false' and village_private.signed_in(actor,sid)));
 return found;
end $$;
