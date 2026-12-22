-- Staging only. PostgREST validates the app JWT before issue_village_ticket.
create schema if not exists village_private;
revoke all on schema village_private from public, anon, authenticated;
create table village_private.tickets (
 digest bytea primary key, document_id uuid not null, owner_id uuid not null references auth.users on delete cascade,
 expires_at timestamptz not null, consumed_at timestamptz
);
create index on village_private.tickets(expires_at);
create table village_private.sessions (
 digest bytea primary key, document_id uuid not null, owner_id uuid not null references auth.users on delete cascade,
 csrf_digest bytea not null, expires_at timestamptz not null
);
create index on village_private.sessions(expires_at);
alter table village_private.tickets enable row level security;
alter table village_private.sessions enable row level security;

create function public.issue_village_ticket(document_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare ticket text := gen_random_uuid()::text || gen_random_uuid()::text;
begin
 if auth.uid() is null then raise exception 'unauthorized'; end if;
 delete from village_private.tickets where expires_at < now();
 delete from village_private.sessions where expires_at < now();
 insert into village_private.tickets values (sha256(convert_to(ticket,'UTF8')),document_id,auth.uid(),now()+interval '60 seconds',null);
 return ticket;
end $$;
revoke all on function public.issue_village_ticket(uuid) from public, anon;
grant execute on function public.issue_village_ticket(uuid) to authenticated;

create function public.exchange_village_ticket(ticket text, doc uuid, session_hash text, csrf_hash text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare account uuid;
begin
 if length(ticket)<>72 or session_hash !~ '^[a-f0-9]{64}$' or csrf_hash !~ '^[a-f0-9]{64}$' then return false; end if;
 update village_private.tickets set consumed_at=clock_timestamp()
 where digest=sha256(convert_to(ticket,'UTF8')) and document_id=doc and consumed_at is null and expires_at>clock_timestamp()
 returning owner_id into account;
 if not found then return false; end if;
 insert into village_private.sessions values(decode(session_hash,'hex'),doc,account,decode(csrf_hash,'hex'),now()+interval '30 minutes');
 return true;
end $$;
revoke all on function public.exchange_village_ticket(text,uuid,text,text) from public;
grant execute on function public.exchange_village_ticket(text,uuid,text,text) to anon;
