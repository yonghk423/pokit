-- An unreleased deployment only admits explicitly enrolled QA accounts.
-- QA posts stay separate even if general availability changes mid-session.
alter table village_private.backend add column released boolean not null default false;
create table village_private.test_readers (
 owner_id uuid primary key references auth.users on delete cascade
);
alter table village_private.test_readers enable row level security;
revoke all on village_private.test_readers from public,anon,authenticated;
create function village_private.admitted(reader uuid)
returns boolean language sql stable set search_path='' as $$
 select exists(select from village_private.backend where released)
   or exists(select from village_private.test_readers where owner_id=reader)
$$;
revoke all on function village_private.admitted(uuid) from public,anon,authenticated;

create or replace function public.issue_village_ticket(document_id uuid) returns text
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); ticket text:=gen_random_uuid()::text || gen_random_uuid()::text;
begin
 if actor is null or not village_private.admitted(actor) or
    not exists(select from auth.users where id=actor and is_anonymous is true)
 then return null; end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text,0));
 delete from village_private.tickets where owner_id=actor and expires_at<=now();
 if (select count(*) from village_private.tickets where owner_id=actor)>=12 then return null; end if;
 insert into village_private.tickets values (sha256(convert_to(ticket,'UTF8')),document_id,actor,now()+interval '60 seconds',null);
 return ticket;
end $$;
create index on village_private.tickets(owner_id,expires_at);
create index on village_private.sessions(owner_id,expires_at);

create or replace function public.exchange_village_ticket(ticket text, doc uuid, session_hash text, csrf_hash text)
returns boolean language plpgsql security definer set search_path='' as $$
declare account uuid;
begin
 if not exists(select from village_private.backend where digest=sha256(convert_to(
   current_setting('request.headers',true)::jsonb->>'x-village-service','UTF8'))) then return false; end if;
 if not coalesce(length(ticket)=72 and session_hash ~ '^[a-f0-9]{64}$' and csrf_hash ~ '^[a-f0-9]{64}$',false)
 then return false; end if;
 update village_private.tickets set consumed_at=clock_timestamp()
 where digest=sha256(convert_to(ticket,'UTF8')) and document_id=doc and consumed_at is null
   and expires_at>clock_timestamp() and village_private.admitted(owner_id)
 returning owner_id into account;
 if not found then return false; end if;
 insert into village_private.sessions values(decode(session_hash,'hex'),doc,account,decode(csrf_hash,'hex'),now()+interval '30 minutes');
 return true;
end $$;
revoke all on function public.exchange_village_ticket(text,uuid,text,text), public.village_feed(text,jsonb,uuid,text,text) from authenticated;

create or replace function village_private.visible_to(reader uuid, author uuid, post bigint, moderated boolean)
returns boolean language sql stable set search_path='' as $$
 select (exists(select from village_private.test_readers where owner_id=reader)
       = exists(select from village_private.test_readers where owner_id=author))
   and (reader is not distinct from author or (
     not moderated and not exists(select from village_private.hidden where owner_id=reader and post_id=post)
     and not exists(select from village_private.blocks where owner_id=reader and blocked_id=author)
   ))
$$;

create or replace function public.delete_my_daylight_account(confirm_deletion boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if confirm_deletion is not true or actor is null or not village_private.admitted(actor) then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text,0));
 delete from auth.users where id=actor and is_anonymous is true;
 return found;
end $$;
