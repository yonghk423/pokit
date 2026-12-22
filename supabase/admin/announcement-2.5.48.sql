-- Daylight 2.5.48 update notice.
-- Paste into the Supabase SQL Editor after 2.5.48 is available in the store.
-- Home nudge: title must contain 2.5.48, priority important/force, and the version must be higher than the installed app.
-- Safe to re-run: the same locale and title update the existing row.

insert into public.announcements (locale, title, body, priority, is_active, published_at)
values
  (
    'ko',
    'Daylight 2.5.48 업데이트',
    $body$• Store에 겨울 카페 달력 ‘따뜻한 겨울 너와’가 추가됐어요. Daylight Pro에서 받을 수 있어요.
• 연결한 Apple·Google 일정이 다이어리와 위젯에서 같이 보이고, 앱으로 돌아오면 다시 맞춰져요.
• 새소식을 누르면 본문을 따로 읽을 수 있어요.$body$,
    'important',
    true,
    now()
  ),
  (
    'en',
    'Daylight 2.5.48 update',
    $body$• A winter café calendar is now in the Store. It is available with Daylight Pro.
• Connected Apple and Google events appear together in the diary and widget, and refresh when you return to the app.
• Tap a notice to read the full message.$body$,
    'important',
    true,
    now()
  ),
  (
    'ja',
    'Daylight 2.5.48 アップデート',
    $body$• ストアに冬のカフェカレンダーが追加されました。Daylight Proで利用できます。
• 接続したApple・Googleの予定がダイアリーとウィジェットで共有され、アプリに戻ると更新されます。
• お知らせを開くと本文を読めます。$body$,
    'important',
    true,
    now()
  ),
  (
    'zh-TW',
    'Daylight 2.5.48 更新',
    $body$• 商店新增了冬季咖啡廳日曆，可在 Daylight Pro 中使用。
• 已連結的 Apple 與 Google 行程會一起顯示在日記和小工具中，回到 App 時會再更新。
• 點開最新消息即可閱讀完整內容。$body$,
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
