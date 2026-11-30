alter table public.announcements
  drop constraint if exists announcements_locale_check;

alter table public.announcements
  add constraint announcements_locale_check
  check (locale in ('ko', 'en', 'ja', 'zh-TW'));
