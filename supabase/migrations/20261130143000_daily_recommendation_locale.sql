alter table public.daily_recommendations
  add column locale text not null default 'ko' check (locale in ('ko', 'en', 'ja', 'zh-TW')),
  drop constraint daily_recommendations_pkey,
  add primary key (user_id, day, locale);
