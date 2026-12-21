-- Web workspace and operator support, consolidated from pokit-web migrations
-- 202612130001 through 202612140001. No app table, app policy or auth changes.
-- Abort if the cleanup job name is already in use.
set local lock_timeout = '2s';
do $guard$
begin
  if exists (select 1 from cron.job where jobname = 'daylight-chat-retention') then
    raise exception 'daylight-chat-retention already exists';
  end if;
end
$guard$;

-- No raw requests or generated documents. Only the Next.js server can access events.
create table public.pokit_workspace_events (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('generation','feedback')),
  mode text not null check (mode in ('sample','ai','template','imported','shared')),
  duration_ms integer,
  rating smallint check (rating between 1 and 5),
  role text,
  comment text
);
create index pokit_workspace_time on public.pokit_workspace_events (created_at desc);
alter table public.pokit_workspace_events enable row level security;
revoke all on public.pokit_workspace_events from public, anon, authenticated;
grant select, insert on public.pokit_workspace_events to service_role;

create table public.pokit_workspace_quota (
  day date primary key,
  requests integer not null
);
alter table public.pokit_workspace_quota enable row level security;
revoke all on public.pokit_workspace_quota from public, anon, authenticated;
grant insert, update, select on public.pokit_workspace_quota to service_role;
create function public.pokit_reserve_generation(daily_limit integer)
returns boolean language sql security invoker set search_path = '' as $$
  with reserved as (
    insert into public.pokit_workspace_quota as q (day, requests)
    select (now() at time zone 'UTC')::date, 1 where daily_limit > 0
    on conflict (day) do update set requests = q.requests + 1
    where q.requests < daily_limit returning 1
  ) select exists (select 1 from reserved);
$$;
revoke execute on function public.pokit_reserve_generation(integer) from public, anon, authenticated;
grant execute on function public.pokit_reserve_generation(integer) to service_role;

-- An n8n retry job can recover notifications without reading any feedback body.
alter table public.pokit_workspace_events
  add column slack_due_at timestamptz,
  add column slack_attempts smallint not null default 0;
create index pokit_workspace_pending on public.pokit_workspace_events (slack_due_at)
  where slack_due_at is not null;
grant update (slack_due_at, slack_attempts) on public.pokit_workspace_events to service_role;

create function public.pokit_claim_notification()
returns table(id uuid, rating smallint, role text, mode text)
language sql security invoker set search_path = '' as $$
  with pending as (
    select e.id from public.pokit_workspace_events e
    where e.kind = 'feedback' and e.slack_due_at <= now() and e.slack_attempts < 5
    order by e.slack_due_at limit 1 for update skip locked
  )
  update public.pokit_workspace_events as event
    set slack_attempts = event.slack_attempts + 1,
        slack_due_at = now() + interval '5 minutes' * (event.slack_attempts + 1)
  from pending where event.id = pending.id
  returning event.id, event.rating, event.role, event.mode;
$$;
revoke execute on function public.pokit_claim_notification() from public, anon, authenticated;
grant execute on function public.pokit_claim_notification() to service_role;

alter table public.pokit_workspace_events
  add column review_target text check (char_length(review_target) between 1 and 96),
  add column review_status text check (review_status in ('received','reviewing','resolved'));
grant update (review_status) on public.pokit_workspace_events to service_role;

alter table public.pokit_workspace_events
  add column share_suggestion boolean not null default false
  check (not share_suggestion or (kind='feedback' and rating is null and mode='shared' and review_target is not null and comment is not null));

-- Keep the original lease and retry semantics. Only disclosed suggestions carry text.
create function public.pokit_claim_notification_v2()
returns table(id uuid, rating smallint, role text, mode text, review_target text, suggestion text)
language sql security invoker set search_path = '' as $$
  select n.id, n.rating, n.role, n.mode, e.review_target,
    case when e.share_suggestion and n.rating is null then e.comment end
  from public.pokit_claim_notification() n
  join public.pokit_workspace_events e on e.id=n.id;
$$;
revoke execute on function public.pokit_claim_notification_v2() from public, anon, authenticated;
grant execute on function public.pokit_claim_notification_v2() to service_role;

alter table public.pokit_workspace_events add column suggestion_document text
 check(suggestion_document is null or (share_suggestion and char_length(suggestion_document) between 1 and 1800));
create function public.pokit_claim_notification_v3()
returns table(id uuid, rating smallint, role text, mode text, review_target text, suggestion text, document text)
language sql security invoker set search_path = '' as $$
  select n.*, case when n.suggestion is not null then e.suggestion_document end
  from public.pokit_claim_notification_v2() n
  join public.pokit_workspace_events e on e.id=n.id;
$$;
revoke execute on function public.pokit_claim_notification_v3() from public, anon, authenticated;
grant execute on function public.pokit_claim_notification_v3() to service_role;

create table public.daylight_chat_messages (
  id uuid primary key default gen_random_uuid(),
  owner_hash text not null check (owner_hash ~ '^[a-f0-9]{64}$'),
  network_hash text,
  client_id uuid,
  sender text not null check (sender in ('visitor', 'operator')),
  body text not null check (char_length(body) between 1 and 40000),
  created_at timestamptz not null default now(),
  thread_ts text,
  slack_ts text unique,
  unique (owner_hash, client_id)
);
create index daylight_chat_history on public.daylight_chat_messages(owner_hash, created_at);
create index daylight_chat_rate on public.daylight_chat_messages(network_hash, created_at);
create index daylight_chat_expiry on public.daylight_chat_messages(created_at);
alter table public.daylight_chat_messages enable row level security;
revoke all on public.daylight_chat_messages from public, anon, authenticated;
grant select,insert,update,delete on public.daylight_chat_messages to service_role;

-- One opaque browser session per inquiry. Reserve before sending to Slack so
-- double clicks and concurrent initial messages cannot create competing roots.

create function public.daylight_chat_reserve(
  p_owner text, p_network text, p_client uuid, p_body text, p_first boolean
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  prior public.daylight_chat_messages;
  root_ts text;
  reservation uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('daylight_chat_send', 0));
  delete from public.daylight_chat_messages where owner_hash=p_owner and created_at <= now() - interval '7 days';
  select * into prior from public.daylight_chat_messages where owner_hash=p_owner and client_id=p_client;
  if found and prior.slack_ts is not null then
    return jsonb_build_object('status', case when prior.body=p_body then 'delivered' else 'conflict' end);
  end if;
  if exists(select from public.daylight_chat_messages where owner_hash=p_owner
    and slack_ts is null and created_at > now()-interval '25 seconds') then
    return '{"status":"busy"}';
  end if;
  select thread_ts into root_ts from public.daylight_chat_messages where owner_hash=p_owner and slack_ts is not null limit 1;
  if (root_ts is null) <> p_first then return '{"status":"conflict"}'; end if;
  if (select count(*) from public.daylight_chat_messages where network_hash=p_network and created_at > now()-interval '1 minute') >= 12
    or (p_first and (select count(*) from public.daylight_chat_messages where network_hash=p_network and thread_ts=slack_ts and created_at > now()-interval '1 hour') >= 8)
    or (select count(*) from public.daylight_chat_messages where sender='visitor' and created_at > now()-interval '1 minute') >= 50 then
    return '{"status":"limited"}';
  end if;
  delete from public.daylight_chat_messages where owner_hash=p_owner and slack_ts is null;
  insert into public.daylight_chat_messages(owner_hash,network_hash,client_id,sender,body,thread_ts)
    values(p_owner,p_network,p_client,'visitor',p_body,root_ts) returning id into reservation;
  return jsonb_build_object('status','send','id',reservation,'thread',root_ts);
end
$$;

-- Keep an active thread reachable even after its first message has expired.
create index daylight_chat_thread on public.daylight_chat_messages(thread_ts, created_at);
create function public.daylight_chat_reply(p_thread text, p_ts text, p_body text)
returns void language sql security invoker set search_path = '' as $$
  insert into public.daylight_chat_messages(owner_hash,sender,body,thread_ts,slack_ts)
    select owner_hash,'operator',p_body,p_thread,p_ts from public.daylight_chat_messages
    where thread_ts=p_thread and slack_ts is not null
      and created_at > now() - interval '7 days'
    order by created_at desc limit 1
    on conflict (slack_ts) do nothing;
$$;

-- Avoid re-sending the entire thread on idle polls.
create function public.daylight_chat_history_if_changed(p_owner text, p_latest uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  with recent as (
    select id,sender,body,created_at,slack_ts from public.daylight_chat_messages
    where owner_hash=p_owner and slack_ts is not null and created_at > now()-interval '7 days'
    order by slack_ts desc limit 100
  )
  select case when (select id from recent order by slack_ts desc limit 1) = p_latest
    then '{"unchanged":true}'::jsonb
    else jsonb_build_object('messages',coalesce(
      (select jsonb_agg(to_jsonb(r)-'slack_ts' order by slack_ts) from recent r), '[]'::jsonb))
    end;
$$;
revoke execute on function public.daylight_chat_history_if_changed(text,uuid) from public,anon,authenticated;
grant execute on function public.daylight_chat_history_if_changed(text,uuid) to service_role;

select cron.schedule('daylight-chat-retention', '17 * * * *',
  $job$delete from public.daylight_chat_messages where created_at <= now()-interval '7 days'$job$);

revoke execute on function public.daylight_chat_reserve(text,text,uuid,text,boolean), public.daylight_chat_reply(text,text,text) from public, anon, authenticated;
grant execute on function public.daylight_chat_reserve(text,text,uuid,text,boolean), public.daylight_chat_reply(text,text,text) to service_role;

notify pgrst, 'reload schema';
