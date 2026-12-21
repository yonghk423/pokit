# Daylight 웹 문의와 워크스페이스 운영

웹과 앱의 문의는 포킷스토리의 `/api/library-chat`을 거친다. 웹 운영 서버는 Daylight의 `pokit-workspace` 함수만 호출한다. 앱의 인증 설정이나 기존 API 주소는 이 전환과 무관하다.

## 배포 설정

| 위치 | 변수 | 용도 |
| --- | --- | --- |
| Vercel Production | `WORKSPACE_SUPABASE_URL`, `DAYLIGHT_CHAT_URL` | 둘 다 Daylight 프로젝트의 `/functions/v1/pokit-workspace`까지 포함한 전체 주소. 끝에 슬래시를 붙이지 않는다. |
| Vercel Production | `WORKSPACE_SUPABASE_SERVICE_KEY` | 웹 전용 무작위 토큰. 이 이름은 기존 웹 코드와의 호환을 위해 유지한다. 앱 DB의 관리자 키를 여기에 넣지 않는다. |
| Daylight 함수 | `POKIT_WEB_TOKEN_SHA256` | 위 웹 전용 토큰의 SHA-256 소문자 16진수 해시 |
| Vercel Production, Daylight 함수 | `DAYLIGHT_CHAT_KEY`, `DAYLIGHT_PRODUCTION_CHAT_KEY` | 각각 동일한 운영용 문의 키를 저장한다. 이 키를 교체하면 기존 쿠키로 이전 대화를 찾을 수 없다. 웹 전용 토큰과 독립적으로 유지한다. |
| 로컬 웹과 Daylight 함수 | `DAYLIGHT_CHAT_KEY` | 개발 서버용 별도 문의 키. 로컬 `DAYLIGHT_CHAT_URL`도 운영 전환 후 새 함수 주소에 맞춘다. |
| Daylight 함수 | `DAYLIGHT_SLACK_TEAM`, `DAYLIGHT_SLACK_CHANNEL`, `DAYLIGHT_SLACK_BOT_TOKEN`, `DAYLIGHT_SLACK_SIGNING_SECRET` | 기존 Daylight Feedback 앱 및 비공개 문의 채널과 연결한다. |

## 전환 및 검증

1. [통합 SQL](../supabase/migrations/20261221234000_daylight_web_workspace.sql)로 추가한 웹 테이블 3개와 함수 7개는 일반 앱 이용자에게 직접 접근을 허용하지 않는다. 기존 웹 저장소의 초기 SQL을 Daylight에 다시 적용하지 않는다.
2. [함수 테스트](../supabase/functions/pokit-workspace/workspace.test.ts)를 `deno test --no-lock supabase/functions/pokit-workspace/workspace.test.ts`로 실행한다. 배포 대상은 `pokit-workspace` 한 개다. 웹의 REST 요청은 허용 목록으로 제한하며, 문의 요청은 전용 키, Slack 이벤트는 서명과 시각을 검증한다.
3. 기존 운영 버전을 새 Production 설정으로 재배포하고 배포 상태와 도메인 할당을 확인한다. Slack의 Daylight Feedback 앱에서 Event Subscriptions의 Request URL을 새 함수 주소 뒤에 `/events`를 붙인 값으로 지정한다. Verified 표시와 저장 결과를 확인한다.
4. 전환 직전과 직후에 `pokit_workspace_events`, `pokit_workspace_quota`, `daylight_chat_messages`를 기본 키별로 대조한다. 양쪽에서 변경된 행은 건별로 확인한다. 이미 만료된 대화는 복원하지 않는다. 대화 보관 기간은 7일이다.
5. 빈 문의 세션과 기존 대화 조회, 웹 운영 기록 조회, 서명 없는 이벤트 거부, 앱 스키마와 접근 정책을 점검한다. 실제 문의나 Slack 메시지를 테스트용으로 보내지 않는다.
6. 문제가 있을 때는 이전 Vercel 배포로 도메인을 되돌리고 Slack의 기존 수신 주소를 복원한다. 변경 이후의 신규 문의와 웹 기록은 원본과 대조해 보존한다. 원본 프로젝트는 별도 폐기 결정 전까지 보존한다.
