-- Daylight 2.5.50 update notice.
-- Paste into the Supabase SQL Editor. 2.5.50 is already available in the App Store.
-- Home nudge: title must contain 2.5.50, priority important/force, and the version must be higher than the installed app.
-- Users already on 2.5.50 or later will not see the home nudge.
-- Safe to re-run: the same locale and title update the existing row.

insert into public.announcements (locale, title, body, priority, is_active, published_at)
values
  (
    'ko',
    'Daylight 2.5.50 업데이트',
    $body$• 이번 주에 일정이 몇 개 있는지 주요 일정, Google 캘린더, Apple 캘린더 탭에서 각각 확인할 수 있어요.
• 앱을 완전히 종료한 뒤 다시 열면 연결한 캘린더의 일정이 보이지 않던 문제를 고쳤어요. 이제 한쪽 캘린더의 응답이 늦어져도 먼저 불러온 일정부터 보여 드려요.
• 한 주가 두 달에 걸쳐 있을 때 일정 수가 잠시 적게 표시되던 문제를 고쳤어요.$body$,
    'important',
    true,
    now()
  ),
  (
    'en',
    'Daylight 2.5.50 update',
    $body$• See how many events you have this week on each tab, with separate counts for important events, Google Calendar, and Apple Calendar.
• We fixed an issue that could keep events from appearing after you closed and reopened Daylight. Events from one calendar now appear even if the other is still loading.
• We fixed an issue that briefly showed too few events in the weekly count when a week spanned two months.$body$,
    'important',
    true,
    now()
  ),
  (
    'ja',
    'Daylight 2.5.50 アップデート',
    $body$• 今週の予定の件数を、重要な予定、Google カレンダー、Appleカレンダーの各タブで確認できるようになりました。
• アプリを終了してから開き直すと、連携したカレンダーの予定が表示されないことがある問題を修正しました。片方のカレンダーの読み込みに時間がかかっても、もう片方の予定は先に表示されます。
• 月をまたぐ週に、予定の件数が一時的に少なく表示される問題を修正しました。$body$,
    'important',
    true,
    now()
  ),
  (
    'zh-TW',
    'Daylight 2.5.50 更新',
    $body$• 現在可以直接在重要行程、Google 日曆和 Apple 行事曆的分頁上，分別查看本週的行程數量。
• 修正了關閉 Daylight 後重新開啟時，已連結的行事曆有時無法顯示行程的問題。即使其中一個行事曆還在載入，也能先查看另一個行事曆的行程。
• 修正了同一週橫跨兩個月份時，行程數量暫時少於實際數量的問題。$body$,
    'important',
    true,
    now()
  )
on conflict (locale, title) do update
set
  body = excluded.body,
  priority = excluded.priority,
  is_active = true,
  published_at = now(),
  expires_at = null;
