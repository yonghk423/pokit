-- Transport replays share one request ID. No calendar content is stored here.
create table public.plan_card_requests (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, request_id)
);
create index plan_card_requests_created_at on public.plan_card_requests (created_at);
alter table public.plan_card_requests enable row level security;
revoke all on public.plan_card_requests from public, anon, authenticated;
grant select, insert, delete on public.plan_card_requests to service_role;

create function public.claim_plan_card_request(p_user uuid, p_request uuid)
returns boolean language plpgsql set search_path = '' as $$
begin
  delete from public.plan_card_requests where created_at < now() - interval '8 days';
  insert into public.plan_card_requests (user_id, request_id) values (p_user, p_request)
    on conflict do nothing;
  return found;
end;
$$;
revoke all on function public.claim_plan_card_request(uuid, uuid) from public, anon, authenticated;
grant execute on function public.claim_plan_card_request(uuid, uuid) to service_role;
