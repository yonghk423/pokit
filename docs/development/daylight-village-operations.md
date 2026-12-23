# Village 운영 절차

2026-12-23 운영 기준. 문의는 pokit.app.help@gmail.com에서 받으며 신고는 24시간 내 첫 검토를 목표로 한다. [운영 상태와 최초 개방 순서](daylight-village-stage4.md)를 먼저 확인한다.

## 권한과 시작

[안전 정책 마이그레이션](../../supabase/migrations/20261222230000_village_safety.sql)은 로그인할 수 없는 전용 역할 `village_moderator`를 만든다. 운영자별 DB 로그인에 그 역할만 부여하고, 해당 로그인의 libpq 서비스 이름을 `PGSERVICE`로 설정한다. 웹·iOS·일반 독자에게 관리자 키나 이 역할을 제공하지 않는다. 명령은 트랜잭션에서 해당 역할로 전환하고, 기록에는 실제 접속 계정이 남는다. CLI는 변경 명령을 바로 실행하므로 대기열에서 대상 번호를 먼저 확인한다.

프로젝트 루트에서 `node scripts/village-dev/moderate.mjs` 뒤에 아래 명령을 붙인다. 로컬 검증 전용 `--local`은 지정된 Docker 테스트 컨테이너만 사용한다. 일반 웹에는 관리 경로가 없다.

| 명령 | 효과 |
| --- | --- |
| `queue` | 미처리 신고를 위협·개인정보 우선, 오래된 순으로 100건까지 표시한다. ID, 원문 스냅샷, 사유와 처리 상태를 확인한다. 신고자 정보는 출력하지 않는다. |
| `hide 신고번호` / `restore 신고번호` | 공개 피드에서 해당 글을 제외하거나 복구한다. 작성자는 내 추천에서 상태를 확인하고 삭제할 수 있다. |
| `hide_post 글번호` / `restore_post 글번호` | 신고번호가 없어도 공개 글 번호로 조치한다. |
| `restrict_name 신고번호` / `release_name 신고번호` | 닉네임 표시를 익명으로 바꾸고 새 글과 이름 변경을 제한하거나 해제한다. |
| `suspend 신고번호` / `resume 신고번호` | 작성, 수정, 공감과 이름 변경을 중지하거나 다시 허용한다. 신고·차단·본인 글 삭제는 유지한다. |
| `resolve 신고번호` | 조치를 마친 신고를 대기열에서 제외한다. 자동 복구하지 않는다. |
| `restrictions` / `resume_id 제한번호` / `release_name_id 제한번호` | 신고가 만료된 뒤에도 제한 번호를 확인하고 해제한다. |
| `history` | 최근 100건의 작업 시각, 접속 계정과 대상 번호를 확인한다. |
| `mode read_only` | 읽기, 기기 담기, 안전 기능과 삭제는 허용하며 새 글·수정·공감·이름 변경은 중지한다. |
| `mode off` / `mode on` | 전체 점검으로 전환하거나 정상화한다. 적용 시점은 다음 요청이다. 점검 중에는 공개 목록도 닫고 기존 세션의 게시를 거부한다. 앱 설정의 계정 삭제는 독립적으로 작동한다. |
| `purge` | 만료된 신고·이력·사용량·재전송 기록·세션·입장권을 정리한다. |

## 운영 설정과 자료 처리

- 신고 대상 문구와 사유는 신고 시각부터 30일, 조치 이력은 90일, 사용량과 재전송 기록은 24시간 후 정리 대상으로 삼았다. 계정 삭제 시 신고자·작성자 연결을 끊고 보관 중인 신고 내용은 만료 때 삭제한다. 열람·복사 시 신고 문구 자체에 개인정보가 들어 있을 수 있음을 고려한다.
- pg_cron 사용이 가능한 환경에선 마이그레이션이 매시 17분에 `village-retention`을 등록한다. 배포 환경에서 `cron.job` 등록과 실행 성공을 확인한다. pg_cron이 없으면 별도 스케줄러에서 `purge`를 실행한다. 개발용 PGlite에는 예약 실행기가 없다.
- 계정별 한도에 더해 네트워크 단위로 분당 게시 60건, 공감 추가 600건을 적용한다. 개발 환경은 루프백을 사용한다. 운영 웹은 [Vercel의 x-vercel-forwarded-for](https://vercel.com/docs/headers/request-headers#x-vercel-forwarded-for)를 게이트웨이에 보내고, 게이트웨이는 단일 IP를 확인해 비밀 키로 네트워크 식별값을 계산한다. 원본 주소는 사용량 테이블에 저장하지 않는다. 유효한 헤더가 없으면 계정별 제한만 적용된다. 429 응답의 `Retry-After`는 초 단위다.
- 필터가 잡지 못하는 문맥과 우회 표현은 신고로 검토한다. 운영자가 대기열을 열어 확인해야 하며 외부 알림이나 신고 자동 제재는 없다. 위협과 개인정보 신고부터 검토하고 일반 신고는 24시간 내 첫 검토를 목표로 한다.

## 검증 재현

1. 테스트 전용 Supabase 프로젝트 `daylight-village-phase3`을 로컬 포트 56321에서 실행한다. 익명 가입을 허용하고 [연동 명세](daylight-library-notes-webview.md)의 5개 마이그레이션과 서버용 설정을 적용한다. 로컬 테스트 DB에만 backend의 released 값을 true로 설정한다. [격리 테스트](../../scripts/village-dev/verify-rollout.sql)는 최초 개방 전후와 테스트 그룹 격리를 검증하고 되돌린다. 실제 사용자 DB에는 테스트를 실행하지 않는다.
2. 해당 로컬 DB의 관리자 연결에서 `create role village_qa_operator nologin noinherit`와 `grant village_moderator to village_qa_operator`를 최초 한 번 실행한다. 전용 CLI가 이 역할로 세션을 낮춰 검증한다.
3. 같은 로컬 프로젝트 설정으로 pokit-web 개발 서버를 localhost 3107에서 시작하고 웹 저장소에서 `node tests/village-bridge.mjs`, `node tests/village-stage2.mjs`, `node tests/village-stage3.mjs`를 순서대로 실행한다. 3단계 테스트는 로컬 프로젝트의 모드를 바꾸고 테스트 계정을 제거하므로 단독으로 실행한다.
4. 앱 저장소에서 `docker exec -i supabase_db_daylight-village-phase3 psql -v ON_ERROR_STOP=1 -U postgres -d postgres < scripts/village-dev/verify-safety.sql`을 실행한다. 마지막으로 `node scripts/village-dev/moderate.mjs --local queue`에서 상태가 on이고 미처리 테스트 신고가 없는지 확인한다.
