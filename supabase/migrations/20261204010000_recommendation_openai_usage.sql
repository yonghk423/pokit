create table public.daylight_recommendation_openai_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  used_at timestamptz not null,
  feature text not null,
  model text,
  openai_request_id text,
  openai_response_id text unique,
  input_tokens integer,
  cached_input_tokens integer,
  output_tokens integer,
  web_search_calls integer
);
alter table public.daylight_recommendation_openai_usage enable row level security;
revoke all on public.daylight_recommendation_openai_usage from public, anon, authenticated;
grant select, insert on public.daylight_recommendation_openai_usage to service_role;
