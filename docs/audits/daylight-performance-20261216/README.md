# Daylight 성능 최적화 조사

2026-12-16 · 앱 `944367cd` · 서재 WebView `pokit-web 1b2facf` · [측정값과 전체 테스트 실패 목록](measurements.json)

이력서에는 **사진 필터 전환 후 첫 표시 시간 약 90% 단축**과 **iOS 번들 자산 64.3% 감소**를 우선 추천한다. 첫 수치는 iOS 시뮬레이터에서 측정한 중앙값이고, 두 번째는 동일한 환경에서 과거 두 커밋을 다시 내보낸 결과다. 설치 용량, 실제 메모리, 프레임 속도, API 청구액에 대해서는 전후 측정 자료가 부족하다.

## 1. 이력서에 사용할 문구

### iOS 번들 용량 최적화 및 캘린더 다운로드 구조 개선

유료 일러스트 캘린더 원본 320개가 앱에 포함되어 사용자가 선택하지 않은 테마까지 함께 배포되는 문제 발생

- Expo의 iOS 프로덕션 빌드 자산 목록을 비교해 용량 증가 원인을 파악하고, 캘린더 원본의 정적 참조를 제거해 Supabase에서 팩 단위로 내려받는 구조로 변경
- 변경 전후 iOS 번들에 포함된 정적 자산 용량을 124.32MB에서 44.34MB로 약 64.3% 절감
- 동일 팩 다운로드 요청을 하나의 작업으로 통합하고, 파일 교체 전 체크섬을 검증해 재다운로드 실패 시 기존 파일 보존

### 대량 일정 목록 가상화 및 탭 전환 최적화

일정 수에 비례해 화면 밖의 행까지 한꺼번에 생성하고 탭을 다시 열 때 목록을 재구성하는 문제 발생

- ScrollView에서 전체 일정을 순회하던 구조를 SectionList 기반 가상화 목록으로 전환하고, 날짜별 데이터와 일정 행을 메모이제이션
- 일정 1,000건을 입력한 컴포넌트 테스트에서 초기 렌더링된 일정 행을 1,000개에서 7개로 약 99.3% 축소
- 기록과 일정 탭을 세 차례 왕복하는 회귀 테스트로 동일한 목록 인스턴스와 섹션 데이터 재사용 확인

### 다이어리 사진의 반복 디코딩 및 동시 변환 최적화

여러 카드에 고해상도 사진을 표시할 때 동일한 원본을 반복해서 읽고 여러 장을 동시에 변환하는 부담 발생

- 사용자 원본과 긴 변 최대 512px의 WebP 미리보기를 분리하고, 동일 사진의 변환 요청을 통합해 사진별 순차 처리
- 사진 10장에 대해 100건의 동시 요청을 보낸 모의 테스트에서 변환 함수를 10회만 호출하고, 동일 요청 반복 시 캐시를 재사용해 추가 변환 없이 처리

### AI 추천 요청 중복 방지 및 동시 처리 제어

앱 시작 시 사전 조회와 추천 화면 진입이 겹치면서 같은 날의 추천을 중복 생성할 가능성 존재

- 날짜와 언어가 같은 진행 중 요청을 공유하고 결과를 로컬에 캐싱해 동시 요청 20건과 후속 조회 1건을 모의 테스트에서 Supabase Edge Function 호출 1회로 처리
- PostgreSQL에서 사용자·날짜·언어 조합에 고유 키를 적용해 일일 추천의 동시 생성을 제어하고, 일정별 추천은 앱에서 최대 3건까지 병렬 처리

### 사진 필터 선택 시 미리보기 응답성 개선

필터를 바꿀 때마다 고해상도 사진의 픽셀 연산과 PNG 인코딩이 끝날 때까지 새 효과를 확인하기 어려운 문제 발생

- 사진 편집기 진입 시 WebView의 Canvas에 입력 사진을 미리 준비하고, 필터 선택 시 긴 변 최대 600px의 미리보기를 먼저 표시한 뒤 최대 2,048px의 보정 결과로 교체
- 필터를 연속 변경할 때 처리 중인 작업이 끝나면 최신 설정만 반영하고, 최종 결과가 준비된 뒤에만 저장·공유하도록 구현
- iOS 시뮬레이터에서 1,536×2,048px 사진에 필터를 전환한 뒤 첫 보정 이미지가 표시되기까지 걸린 시간의 중앙값을 441ms에서 44ms로 약 90% 단축

## 2. 용량 비교 근거

모든 용량은 1MB = 1,000,000바이트 기준이다. 표의 합계는 각 시점의 Metro 출력 중 `dist/assets` 파일을 한 번씩 더한 값이다. Hermes 바이트코드와 네이티브 라이브러리, 위젯은 별도다. 시점별로 기능과 에셋 구성이 달라지므로 감소량을 합산하지 않는다.

| 변경 전 → 후 | 바뀐 내용 | 변경 전 | 변경 후 | 차이 |
|---|---|---:|---:|---:|
| `d047bab3 → ec09e3ea` | 활동 일러스트 WebP 77개 정리 | 85.39 MB | 71.37 MB | −14.02 MB |
| `ab80c7a5 → 533bde4b` | 도움말 영상 8개와 JPG 8개를 [앱 내 애니메이션](../../../src/pages/day-plan/ui/HeroAiVisualGuide.tsx)으로 대체 | 34.50 MB | 31.89 MB | −2.61 MB |
| `23b1641c → 1ccffc45` | 휴지통 이미지 4개를 PNG에서 WebP로 전환 | 45.90 MB | 43.85 MB | −2.06 MB |
| `9c688442 → 7b884d82` | 집게·휴지통·카메라 이미지 5개를 WebP로 전환 | 48.42 MB | 46.11 MB | −2.31 MB |
| `7b884d82 → df66e037` | 포토 캘린더 미리보기 5개 추가 | 46.11 MB | 46.13 MB | +0.02 MB |
| `df66e037 → 8df791bf` | 아이콘 폰트 18개와 이미지 1개 제외 | 46.13 MB | 42.40 MB | −3.73 MB |
| `18513ca7 → 344b6079` | 유료 일러스트 캘린더 원본 정적 참조 제거 | 124.32 MB | 44.34 MB | −79.98 MB |
| `944367cd` | 현재 브랜치, 1,234개 파일 | — | 48.01 MB | Hermes 별도 12.47 MB |

- **캘린더**. 정적 원본 320개 모두 변경 전 출력에서 확인했다. 이 중 8개는 스토어 표지와 내용이 같아 빌드 결과에서는 312개, 정확히 79,979,864바이트가 빠졌다. 현재도 [일러스트 카드](../../../src/pages/day-plan/ui/IllustrationThemeCard.tsx)는 설치 파일을 이용한다. 이 변경은 일러스트 팩에 해당하며 모든 캘린더 원본을 제거했다는 의미는 아니다. 네트워크와 최초 설치 비용 일부가 팩 다운로드 시점으로 이동한다.
- **아이콘 폰트**. 전체 진입점 참조를 제거한 변경 이후 `@expo/vector-icons` 폰트가 19종 4,076,840바이트에서 MaterialIcons 1종 356,840바이트로 91.2% 줄었다. 현재 출력에서도 1종이다. 전체 폰트 감소율과 구별해야 한다.
- **WebP 전환**. 두 차례에 걸쳐 교체한 PNG 9개만 비교하면 7,538,047 → 3,170,586바이트로 57.9% 감소했다. 손실 압축의 시각 품질이나 디코딩 시간은 별도로 측정하지 않았다.
- **미리보기**. 현재 [유료 포토 캘린더 7종](../../../src/pages/day-plan/model/freePhotoCalendars.ts)의 원본 872,070바이트와 긴 변 384px의 썸네일 25,382바이트를 비교하면 미리보기 파일 합계가 97.1% 작다. 픽셀 수 합계는 11,010,464 → 537,600이다. [작은 뷰](../../../src/pages/day-plan/ui/FreePhotoCalendarPaper.tsx)에서 쓸 파일을 분리한 사례로, 둘 다 번들에 남는다.
- **위젯**. `ec09e3ea`에서 iOS 위젯 카탈로그의 JPG 원본 462개, 51,500,727바이트를 삭제했다. [앱의 이미지 URI 전달](../../../src/pages/day-plan/lib/heroSceneWidgetSync.ts)과 [Swift의 App Group 파일 공유](../../../ios/Pokit/PokitWidgetSync.swift)를 이용한다. 이는 Git에서 삭제된 원본 합계이며 컴파일된 위젯의 실제 절감량은 별도 확인이 필요하다.
- **변경의 성격**. 11월 22일 `15c3a880`에서 화질 문제에 대응해 원본을 넣은 뒤 11월 23일 `344b6079`에서 번들 증가를 해소했다. 64.3%는 이 두 상태 사이의 개선치다. 일반적인 앱 전체의 지속적인 축소율로 확대 해석하지 않는다.

## 3. 렌더링과 입력

### 사진 필터 표시 시간

Apple M3 Pro의 iOS 27.0 시뮬레이터에서 동일한 사진과 세 버전의 필터 처리기를 사용했다. 필터 선택 상태를 바꾸기 직전부터 첫 보정 이미지의 `expo-image` 표시 이벤트까지 측정했다. 각 버전에서 처음 한 번 선택하는 실험을 6회, 다른 필터로 전환하는 실험을 30회 진행했다. 아래 값은 P95를 제외하고 모두 중앙값이다.

| 측정 구간 | 변경 전 `0a124c51` | 변경 직후 `1fa21ada` | 현재 `944367cd` | 변경 전 대비 현재 단축률 |
|---|---:|---:|---:|---:|
| 첫 선택 → 첫 보정 이미지 표시 | 1,688.7ms | 155.9ms | 161.2ms | 90.5% |
| **필터 전환 → 첫 보정 이미지 표시** | **440.9ms** | **42.5ms** | **44.2ms** | **90.0%** |
| 필터 전환 → 첫 보정 이미지 표시 P95 | 1,626.7ms | 64.0ms | 81.6ms | 95.0% |
| 필터 전환 → 고해상도 PNG 수신 | 256.2ms | 194.8ms | 197.3ms | 23.0% |
| 필터 전환 → 고해상도 이미지 표시 | 440.9ms | 356.8ms | 376.5ms | 14.6% |

변경 전에는 고해상도 이미지가 첫 결과였다. 변경 후에는 먼저 보여 주는 이미지가 1,536×2,048px에서 450×600px로 줄어 첫 결과에 필요한 픽셀 수가 91.4% 감소했다. 현재 버전의 필터 전환 시 첫 표시까지는 약 44ms, 최종 표시까지는 약 377ms가 걸렸다. 두 시간 모두 필터 선택부터 잰 값이다.

편집기를 연 뒤 3초 후 첫 필터를 선택해 변경 후 미리 준비하는 효과가 반영됐다. 이후 전환은 직전 고해상도 결과가 표시된 뒤 200ms 이상 기다렸다. 전체 편집기와 물리 터치, 파일 저장은 측정에서 제외했다. 사진 한 장으로 측정한 결과이므로 실기기 전체의 성능으로 일반화하기 어렵다. [측정 방법](filter-bench/method.md)과 [108회 기록](filter-bench/results.json), [검산 코드](filter-bench/summarize.py)를 함께 보관했다.

### 기능별 구현 근거

| 영역 | 현재 구현 및 확인한 결과 |
|---|---|
| [개인 일정](../../../src/pages/day-plan/ui/HeroCanvasNote.tsx) | 첫 표시를 유휴 시간까지 지연하고 날짜를 바꾸면 이전 작업을 취소한다. SectionList의 초기 항목과 추가 배치는 각각 8, windowSize는 5다. [기존 검사](../../../src/pages/day-plan/ui/HeroCanvasNote.performance.test.tsx)는 1,000건 중 최초 일정 행 8개 이하와 탭 3회 왕복을 검증한다. 별도 실험의 7은 제목이 있는 일정 행만 센 값이다. |
| [월별 일정 데이터](../../../src/pages/day-plan/model/heroCanvasEvents.ts) | useSyncExternalStore로 날짜 범위의 원시 값이 같으면 이전 참조를 반환한다. 월별 일정이 있는 날짜도 캐싱하고 변경된 월을 무효화한다. 모든 일정의 파싱과 정렬이 7건으로 줄어든 것은 아니다. |
| [외부 일정](../../../src/features/apple-calendar/readCalendarRange.ts) | 기기 일정, Google Calendar, Google Tasks를 병렬로 조회하고 Google의 중복 일정을 제거한다. [월별 캐시](../../../src/features/apple-calendar/useDeviceEvents.ts)에서 인접 월 결과를 재사용하며 연결 소스가 바뀌면 초기화한다. [연동 일정 목록](../../../src/pages/day-plan/ui/LinkedCalendarList.tsx)은 초기 항목 10개, 배치 8개의 SectionList다. |
| [다이어리](../../../src/pages/day-plan/ui/HeroDiaryLibrary.tsx) 및 [장면 선택](../../../src/pages/day-plan/ui/HeroScenePicker.tsx) | 다이어리는 날짜 그룹 단위로 가상화한다. 접힌 그룹은 미리보기 2개만 표시한다. 장면 선택 그리드와 [갤러리](../../../src/pages/day-plan/ui/HeroCharacterGalleryPage.tsx), [장면 순서 변경](../../../src/pages/day-plan/ui/HeroSceneSequence.tsx)에도 목록별 배치 크기를 설정했다. |
| [기록 편집기](../../../src/pages/day-plan/ui/HeroInlineNote.tsx) | 월간 기록에 미리보기를 먼저 표시하고 편집 요청 시 WebView를 마운트한다. [DocumentFragment](../../../src/pages/day-plan/lib/inlineNoteHtml.ts)로 본문을 한 번 교체한 뒤 중복 아이콘을 ID별로 한 번씩 불러온다. [변환 결과 공유](../../../src/pages/day-plan/ui/heroInlineAssets.ts)로 Base64 파일 읽기도 재사용한다. [약 10만 자 테스트](../../../src/pages/day-plan/lib/inlineNoteHtml.test.ts)에서 본문 보존·반복 그림 복원·재초기화 시 중복 방지를 확인했다. |
| [사진 필터 처리](../../../src/pages/day-plan/ui/HeroPolaroidProcessor.tsx) | `0a124c51 → 1fa21ada`에서 필터 선택 전부터 처리기를 마운트하고 기존 16ms 예약 대기를 제거했다. WebView의 Canvas 2D에서 미리보기와 최종본에 [같은 RGBA 연산](../../../src/pages/day-plan/ui/HeroPolaroidEffects.tsx)을 순차 적용한다. 필터 목록의 96×96px 썸네일은 별도다. |
| [필터 결과 표시](../../../src/pages/day-plan/ui/HeroPolaroidEditor.tsx) | 입력 사진과 작업용 픽셀 버퍼를 재사용한다. 설정 키가 달라진 결과는 무시하고, 진행 중인 작업을 강제로 취소하지는 않는다. 91.4%는 예시 해상도에서 첫 결과까지의 픽셀 수 차이다. 고해상도 처리도 이어지므로 총 연산량이나 사용자가 기다린 시간의 감소율로 해석할 수 없다. |
| [시간 다이얼](../../../src/pages/day-plan/ui/HeroMateTimeLayout.tsx) | Reanimated 공유 값으로 손잡이를 이동한다. 선택 값이 바뀌고 최소 24ms가 지난 경우에 JS로 미리보기를 전달하며 한 프레임에 여러 변경을 묶는다. 이미지 의존성을 대체한 테스트에서 드래그 중 상위 onChange 0회, 변경 후 놓을 때 1회를 확인했다. |
| [탭 전환](../../../app/%28tabs%29/_layout.tsx) | 기본 지연 마운트와 비활성 화면 분리를 사용한다. 캘린더 탭은 미리 마운트하며 [다시 열 때](../../../app/%28tabs%29/calendar.tsx) 200ms 후 유휴 시간에 다이어리를 읽고 ID와 수정 시각이 같으면 배열을 재사용한다. [목록 작업](../../../src/shared/lib/chunked-list-paint.ts)은 포커스를 잃으면 중단한다. |
| [첫 화면](../../../src/application/useAppBootstrap.ts) | 핵심 상태 복구와 RevenueCat·분석·Crashlytics 초기화를 분리했다. [루트](../../../app/_layout.tsx)에서 아이콘·질감 준비에 한해 대기를 2초로 제한한다. 앱 시작 전체 시간이 2초라는 뜻은 아니다. |

## 4. 이미지·저장 공간·위젯

| 영역 | 현재 구현 및 확인한 결과 |
|---|---|
| [사진 보존](../../../src/pages/day-plan/lib/heroOriginalPhoto.ts)과 [미리보기](../../../src/pages/day-plan/lib/heroPhotoPreview.ts) | 원본을 Documents에 보관하고 Caches에 긴 변 최대 512px, 품질 0.88 WebP를 생성한다. 크기와 URI가 같으면 Promise를 공유하고 다른 사진은 순차 변환한다. URI 매핑은 최대 256건이며 디스크는 오래된 파일부터 정리해 32MiB를 목표로 관리한다. 첫 저장 시에는 변환을 기다린다. |
| [카드](../../../src/pages/day-plan/ui/HeroSceneImage.tsx)·[캘린더](../../../src/pages/day-plan/ui/HeroCalendarPhoto.tsx) | 업로드 사진은 긴 변 400pt 이하의 카드에서 미리보기를 선택한다. 캘린더는 로컬 원본·AI 결과·표지·복원 사진에 미리보기를 활용한다. 캐시 누락 시 원본으로 대체하는 캘린더 테스트가 통과했다. 카드 이미지 테스트 일부는 실패했다. |
| [iOS 이미지 캐시](../../../src/application/imageCachePolicy.ts) | Expo Image의 디스크 50MiB, 메모리 비용 32MiB, 최대 80개를 설정한다. 이 값은 렌더러의 정리 정책이다. 썸네일 디렉터리와 앱 전체의 메모리 사용량은 따로 관리한다. |
| [아이콘](../../../src/shared/ui/icon-symbol/illustrationCache.ts)·[질감](../../../src/shared/ui/surface-texture/textureCache.ts)·[스토어](../../../src/pages/day-plan/lib/storeArtwork.ts) | 중복 소스를 제거한 아이콘을 최대 144×144px, 동시 작업 6개로 디코딩한다. 준비된 ImageRef와 작업을 공유한다. 스토어 일부 표지를 제외한 자산은 최대 768×768px로 읽는다. |
| [팩 다운로드](../../../src/pages/day-plan/lib/cityCalendarPack.ts)·[파일 검증](../../../src/pages/day-plan/lib/illustrationCalendarAssets.ts) | 팩·테마별 중복 다운로드를 합치고 같은 버전의 검증된 파일을 재사용한다. 임시 파일의 체크섬을 확인한 뒤 교체한다. [회귀 테스트](../../../src/pages/day-plan/lib/cityCalendarPack.test.ts)에서 같은 50종 팩에 대한 중복 요청 2건을 테마 다운로드 함수 50회로 처리했다. |
| [서재](../../../app/%28tabs%29/library.tsx)·[네이티브 캐시](../../../ios/Pokit/PokitWidgetSyncBridge.m) | 책 삭제 시 남은 책이 공유하는 표지는 유지하고, 더 이상 쓰지 않는 URL만 iOS의 NSURLCache와 SDImageCache에서 제거한다. |
| [저장 공간](../../../src/pages/settings/lib/storageUsage.ts)·[로컬 저장소](../../../src/shared/lib/storage/localStorageClient.ts) | AsyncStorage.multiGet으로 초기 데이터를 일괄 로드하고 메모리에서 조회한다. 저장 공간은 종류별로 병렬 집계한다. 사용자가 임시 캐시 정리를 실행하면 편집·공유용 폴더에서 24시간이 지난 파일을 대상으로 한다. |
| [Drive 백업](../../../src/features/drive-backup/drive.ts) | 날짜별 백업에서 같은 파일 URI를 Set으로 한 번만 수집한다. 파일을 바이너리로 전송하고 매니페스트에는 참조를 남긴다. 서로 다른 날짜 간 전역 중복 제거나 증분 백업까지 적용됐다는 의미는 아니다. |
| [위젯 캡처](../../../src/pages/day-plan/ui/HeroCalendarWidgetSync.tsx) | 변경 알림이 연달아 오면 400ms 동안 모아 캡처하며, 실행 중 중복 요청과 백그라운드 캡처를 막는다. [테스트](../../../src/pages/day-plan/ui/HeroCalendarWidgetSync.test.tsx)에서 첫 캡처 후 4초간 추가 캡처 0회, 일정 변경 후 1회를 확인했다. |
| [Swift 이미지 처리](../../../ios/Pokit/PokitWidgetSync.swift) | 별도 큐에서 ImageIO로 장면을 최대 720px JPEG로 만들고 URI 해시로 App Group 파일을 재사용한다. 캘린더 위젯은 [최대 1,038px](../../../ios/PokitShared/PokitAppGroup.swift), [Live Activity 사진](../../../ios/PokitLiveActivity/QuickMemoModeLiveActivityView.swift)은 표시 크기에 맞춰 다운샘플링한다. |
| [Live Activity 동기화](../../../src/features/live-activity-sync/model/useLiveActivitySync.ts) | 이전과 같은 직렬화 결과가 연속으로 들어오면 네이티브 갱신 호출을 생략한다. |

## 5. 네트워크와 외부 서비스

| 영역 | 현재 구현 및 확인한 결과 |
|---|---|
| [일일 추천](../../../src/features/daily-recommendation/requestDailyRecommendation.ts) | 캐시를 먼저 조회하고 같은 언어·날짜의 진행 중 요청을 공유한다. [기본 테스트](../../../src/features/daily-recommendation/requestDailyRecommendation.test.ts)에서 앱 진입과 추천 화면 동시 요청 2건 및 후속 조회 1건에 대해 함수 호출 1회가 확인됐다. |
| [사전 요청](../../../src/features/daily-recommendation/prefetch.ts) | 스플래시 종료 후 사전 조회한다. 중복 실행과 중복 타이머를 막고 최초 재시도에는 10분 대기 기준을 둔다. 서버에서 생성 중인 경우 별도 지연 재확인을 사용한다. |
| [서버 동시성 제어](../../../supabase/functions/daily-recommendation/index.ts) | [PostgreSQL 임시 점유 테이블](../../../supabase/migrations/20261204020000_daily_generation_leases.sql)의 복합 기본 키로 중복 생성을 제한한다. 완료 시 해제하며 만료 기준은 10분이다. 개인화와 일반 추천을 병렬로 구성하므로 함수 호출 1회에서 여러 외부 API 요청이 발생할 수 있다. |
| [일정별 추천](../../../src/features/daily-recommendation/planRefresh.ts) | 일정별로 진행 중 요청을 공유하며 최대 3건까지 동시에 처리한다. 변경된 항목에 집중하고 늦은 응답에 의한 덮어쓰기를 막는다. 서버도 [요청 ID](../../../supabase/migrations/20261210010000_plan_card_requests.sql)를 이용해 중복 처리를 방지한다. |
| [음악](../../../src/features/daily-recommendation/musicChart.ts)·[전시](../../../src/features/daily-recommendation/exhibitions.ts)·[영상](../../../src/features/daily-recommendation/netflixWatchlist.ts) | 음악은 언어와 차트 날짜, 전시는 지역과 날짜, 영상 추천은 주차를 기준으로 결과를 재사용한다. |
| [AI 이미지 업로드](../../../src/pages/day-plan/lib/heroAiClient.ts) | 입력을 너비 1,024px, 품질 0.82 JPEG로 변환하고 임시 파일을 정리한다. 실제 한 건당 전송량 감소는 원본 크기에 따라 달라진다. |
| 서재 WebView의 문의 채팅 | 메시지가 있을 때만 재조회한다. 변경이 없으면 15 → 30 → 60 → 120초로 간격을 늘리고, 마지막 메시지 ID가 같으면 본문 전송을 생략한다. 숨겨진 화면에서는 진행 중 요청과 타이머를 취소한다. 기본 간격 대비 최대 간격의 이론상 조회 빈도는 1/8이다. 실제 전체 트래픽 감소율은 측정하지 않았다. |
| 서재 WebView의 도서 조회 | 검색 조건 변경 시 이전 요청을 취소하고 보이지 않는 캐러셀의 자동 이동을 멈춘다. 한국어 도서 API의 성공한 비검색 응답에 공유 캐시 300초와 stale-while-revalidate 900초를 설정했다. 검색 결과는 저장하지 않는다. |

서재 웹 코드는 별도 저장소 `pokit-web`의 `src/app/[locale]/(site)/(pages)/app/library/{operator-chat,library-experience}.tsx`, `src/app/api/pokitstory-books/route.ts`, `supabase/migrations/202612140001_daylight_retention.sql`에서 확인했다. 이번 조사는 운영 DB나 실제 사용자 대화에 접근하지 않았다.

## 6. 검증 방법과 한계

- **번들**. 13개 시점의 앱 소스를 같은 로컬 의존성으로 iOS 프로덕션 export했다. 과거 스냅샷은 git archive로 분리하고 .env 자동 로딩을 껐다. 실제 출력 디렉터리의 파일을 합산하고 assetmap과 파일 해시를 대조했다. 같은 파일의 중복 경로가 있어 assetmap의 표시 크기만 단순 합산하면 오차가 난다. 당시 출시 파일을 복구한 값은 아니다.
- **목록**. `c37a0fa9`와 `944367cd`의 HeroCanvasNote에 동일 날짜, 제목이 서로 다른 일정 1,000건을 주입했다. react-test-renderer로 이벤트 탭을 열고 예약된 초기 작업을 처리한 직후, 스크롤 전 트리에서 서로 다른 일정 제목을 셌다. 이전 버전은 1,000개, 현재 버전은 7개였다. 각 버전의 저장소 읽기 방식과 화면 의존성에 맞게 모의 객체를 사용했다.
- **추가 실험**. 별도 임시 복사본에서 현재 코드의 4개 테스트 묶음 7건이 통과했다. 썸네일 모듈은 TypeScript로 CommonJS 변환 후 파일 시스템·크기 조회·인코더를 대체했다. 10개 URI를 10회씩 동시에 요청하자 변환 10회, 최대 동시 변환 1건, 같은 배치 반복 시 추가 변환 0회였다. AI 추천은 실제 외부 호출을 대체해 동시 20건과 캐시 재조회 1건을 확인했다. 다이얼은 장면 이미지를 대체해 상위 콜백 횟수를 확인했다. 이 실험은 실제 기기의 인코딩 처리 시간이나 서버 처리량을 재지 않는다.
- **기존 테스트**. 전체 Jest 실행 결과 411개 스위트 중 350개 통과, 61개 실패. 실행된 검사 2,280건 중 2,147건 통과, 133건 실패. 실패한 스위트 중 22개는 RevenueCat 의존성 구문 처리에서 막혔다. 그 외 카드 이미지 렌더링, 드래그 위치, 위젯 기본 이미지, 캘린더 접근 권한 등의 실패가 있다. 개별 최적화 검증 결과로 앱 전체 안정성을 판단할 수 없다.
- **필터 추가 검증**. 기본 Jest 설정에서 RevenueCat 파싱으로 막힌 편집기 검사를 포함해 실행 시에만 `@revenuecat`을 변환 대상에 추가했다. HeroPolaroid의 Editor·Effects·Export·Preview·Toolbox 5개 스위트 123건이 통과했다. [필터 전환 검사](../../../src/pages/day-plan/ui/HeroPolaroidEditor.test.tsx)는 처리기 콜백을 모의 실행해 미리보기와 최종본 교체 순서를 검증한다. 실제 iPhone에서 터치부터 화면 표시까지 걸린 시간은 측정하지 않았다.
- **기존 화면 검증**. 로컬 `output/calendar-scroll-qa-20261126.csv`에서 386개 캘린더의 계획·노트 왕복과 버튼 고정 검사가 모두 통과했고 최대 위치 오차는 0.15pt였다. 이는 과거의 화면 위치 검증이다. 스크롤 FPS나 최신 앱 실측으로 쓰지 않는다.
- **추가 측정 우선순위**. 같은 iPhone·릴리스 설정에서 첫 일정 표시까지의 시간, 사진 그리드 첫 진입과 재진입 시 최대 메모리, 스크롤 중 프레임 지연을 비교한다. 현재 번들 자산 중 글꼴은 26.42MB로 약 55%를 차지한다. 다국어 글리프와 위젯 호환성을 확인한 뒤 경량화 후보로 검토할 수 있다.
