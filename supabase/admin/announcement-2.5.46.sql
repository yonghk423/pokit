-- Daylight 2.5.46 update notice.
-- Paste into the Supabase SQL Editor after 2.5.46 is available in the store.
-- Home nudge: title must contain 2.5.46, priority important/force, version higher than the installed app.
-- Safe to re-run: same locale + title updates the existing row.

insert into public.announcements (locale, title, body, priority, is_active, published_at)
values
  (
    'ko',
    'Daylight 2.5.46 업데이트',
    $body$• 설정에서 Daylight 챗봇을 열어 앱 사용법을 보고, 운영자에게 피드백을 보낼 수 있어요.
• 달력은 처음에 2주 보기로 열려요.
• 날씨 요약이 달력 위쪽 도구 줄에 보여요.
• 다이어리 비서 아이콘이 전구로 바뀌었고, 이번 주 일정이 있으면 불이 켜져요.
• 하루 준비 알림이 매일 같은 시간에 다시 울려요.
• 처음 설치하면 노트와 계획을 여는 방법, 기간 보기와 일정 추가를 안내해요.$body$,
    'important',
    true,
    now()
  ),
  (
    'en',
    'Daylight 2.5.46 update',
    $body$• Open the Daylight chat assistant in Settings to learn the app and send feedback to the team.
• The calendar now opens in a two-week view.
• The weather summary appears in the calendar toolbar.
• The diary assistant icon is now a light bulb that lights up when this week has plans.
• The daily planning reminder repeats at the same time each day.
• On first install, the app shows how to open notes and plans, change the calendar range, and add an event.$body$,
    'important',
    true,
    now()
  ),
  (
    'ja',
    'Daylight 2.5.46 アップデート',
    $body$• 設定からDaylightチャットボットを開き、使い方を確認して運営にフィードバックを送れます。
• カレンダーは最初に2週間表示で開きます。
• 天気の要約がカレンダー上部のツールバーに表示されます。
• ダイアリーアシスタントのアイコンが電球になり、今週の予定があると点灯します。
• 一日の準備リマインダーが、毎日同じ時刻に繰り返し届きます。
• 初めてインストールすると、ノートと計画の開き方、期間表示、予定の追加を案内します。$body$,
    'important',
    true,
    now()
  ),
  (
    'zh-TW',
    'Daylight 2.5.46 更新',
    $body$• 可以在設定開啟 Daylight 聊天助手，查看使用方式並向團隊傳送意見。
• 日曆開啟時會先顯示兩週。
• 天氣摘要會出現在日曆上方的工具列。
• 日記助理圖示改成燈泡，本週有行程時會亮起。
• 每日準備提醒會在每天同一時間再次響起。
• 首次安裝時，會說明如何打開筆記與計畫、切換期間顯示，以及新增行程。$body$,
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
