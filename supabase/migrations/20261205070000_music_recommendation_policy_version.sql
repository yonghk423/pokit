alter table public.music_recommendation_cache
  add column if not exists policy_version integer not null default 1;
