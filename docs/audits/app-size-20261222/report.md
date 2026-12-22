# Daylight 앱 용량 전수조사 (2026-12-22)

## 1. 조사 기준

- 실제 iOS 출시 아카이브: 2.5.49 (201), 2026-12-22 11:04, Xcode Archives 내 `Pokit.app`.
- 직전 아카이브: 2.5.48 (200), 2026-12-22 00:59.
- 현재 작업 트리: iOS와 Android 프로덕션 Expo export를 모두 완료. `CI=1 EXPO_OFFLINE=1 node_modules/.bin/expo export --platform ios --platform android --dump-assetmap --output-dir /tmp/daylight-size-audit-20261222 --max-workers 2`.
- 과거 비교: 2026-11-20의 `docs/audits/build-assets-20261120/ios-bundled-assets.json`.
- 모든 MB는 1,000,000바이트 기준. 아카이브는 압축하지 않은 앱 내 파일 합계이며 App Store의 기종별 다운로드 용량 및 설치 디스크 사용량과 차이가 있다. Android APK/AAB는 이번에 빌드하지 않았다. 파일별 재인코딩은 시험 계산만 진행했다. 제품 소스 및 제품 에셋은 변경하거나 삭제하지 않았다.

## 2. 현재 용량

| iOS 2.5.49 아카이브 | MB |
|---|---:|
| Metro 자산 | 48.13 |
| 앱 실행 파일 | 25.83 |
| 위젯·공유 확장 | 21.40 |
| 네이티브 프레임워크 | 19.06 |
| Hermes JS | 12.86 |
| Assets.car | 4.13 |
| 기타 (서명·번들·리소스) | 1.24 |
| **합계** | **132.64** |

이전 2.5.48은 132.63MB로 두 아카이브 간 차이는 10,011바이트다. 더 오래된 전체 아카이브가 로컬에 남아 있지 않아 과거 IPA의 총량 변화는 확인할 수 없다.

| 현재 작업 트리 export | iOS | Android |
|---|---:|---:|
| 자산 (출력 해시 기준 개수) | 1,256 | 1,260 |
| 자산 용량 | 48.15MB | 49.12MB |
| Hermes JS | 12.87MB | 13.07MB |
| 합계 | 61.02MB | 62.20MB |

Android는 Material Symbols 폰트 약 0.97MB가 추가로 포함된다. 플랫폼별 JS와 네이티브 크기는 별개다.

현재 작업 트리의 저장소 `assets/`에는 1,369개 파일(66.72MB, .DS_Store 제외)이 있다. 이 중 Expo export에 포함되는 원본은 1,229개(35.13MB)이며, 나머지는 140개(31.59MB)다. Metro 총량에는 저장소 외부의 npm 폰트 등도 포함된다. 파일별 명세는 아래 CSV에 수록했다.

## 3. 증가 원인 (11월 20일 → 오늘 출시 빌드)

11월 20일 Metro 자산 46.11MB에서 오늘 아카이브의 48.13MB로 약 2.02MB 증가했다. 과거 export 원본과 현재 iOS 아카이브의 Metro 리소스를 비교한 수치다.

| 주요 자산 그룹 | 증감 |
|---|---:|
| 스토어 표지 | +1.98MB |
| 노트 색상 아이콘 (257개) | +1.11MB |
| Pro 소개 | +0.99MB |
| 위젯 달력 (24개) | +0.73MB |
| 손그림 스토어 미리보기 | +0.60MB |
| 질감 | +0.58MB |
| 조작 일러스트 | +0.45MB |
| 아이콘 글꼴 | −3.72MB |
| 이전 유료 달력 썸네일 | −1.81MB |

나머지 소규모 그룹 변동도 총합에 포함돼 있다. 이전 조사에서 확인한 vector-icons 전체 폰트 포함 문제는 이미 해결됐다. iOS 아카이브에는 Material Icons 한 종(0.36MB)만 존재한다.

이번에 추가한 손그림 휴지통 21개는 합계 97,118바이트이며 모두 높이 128px의 투명 WebP다.

## 4. 파일 최적화 우선순위

### A. 이미지 (시험 결과 기반)

| 후보 | 현행 원본 | 시험 최적화 | 절감 |
|---|---:|---:|---:|
| `assets/textures/polaroid-stock-v1.png` | 1.991MB | 0.062MB (WebP Q90) | 1.929MB |
| `assets/textures/polaroid-handled-v1.png` | 2.245MB | 0.138MB (WebP Q90) | 2.107MB |
| `assets/pro-introduction/reading.png` | 0.951MB | 0.060MB (WebP Q90) | 0.892MB |
| `assets/basic-store-thumbs/` (실제 번들 22개) | 1.499MB | 0.163MB (128~320px, Q85) | 1.336MB |
| **합계** | **6.686MB** | **0.423MB** | **6.263MB** |

시험은 sharp로 메모리 안에서 인코딩했다. PNG 두 장은 기존 픽셀 크기를 유지했다. 두 폴라로이드 파일을 무손실 WebP로 바꾸는 경우에는 4.236MB → 2.523MB(1.713MB 절감)로 계산됐다. Q90 및 축소는 실기기에서 인쇄 질감, 투명 경계, 저장 이미지, 스토어의 고밀도 화면을 확인한 뒤 적용해야 한다. 폴라로이드 PNG 두 장은 11월 조사에도 지적됐고 현행에도 포함된다.

추가 해상도 검토 대상 (변환 시험 합계에 미포함).

| 파일 | 픽셀 | 현행 크기 |
|---|---:|---:|
| `control-illustrations/mesh-trash-bin.webp` | 768×1048 | 0.518MB |
| `control-illustrations/mesh-trash-bin-paper.webp` | 768×1048 | 0.440MB |
| `control-illustrations/rose-pink-bookmark.webp` | 845×1862 | 0.451MB |
| `control-illustrations/personal-camera-hands.webp` | 1254×1254 | 0.393MB |
| `textures/library-book-slip.webp` | 2172×724 | 0.436MB |
| `classic-diary/classic-pocket-3d.webp` | 894×900 | 0.283MB |
| `classic-diary/classic-corner-3d.webp` | 900×897 | 0.216MB |

런타임에서 쓰는 자산이므로 실제 렌더링 최대 크기(태블릿 포함)와 내보내기 해상도를 먼저 확인한다. 전체 export에서 PNG 43개(5.37MB), WebP 1,215개(16.34MB)가 확인됐고 이미지 메타데이터 검사 1,258개 모두 읽기에 성공했다. 나머지 폰트 및 비이미지 자산은 별도다. 각 이미지의 밀도, 형식, 투명도, 크기를 CSV로 제공한다. 스토어 달력 표지는 서버 원본과 동일해야 하는 기존 정책이 있으므로 다운사이징 시 원본과 별개인 전용 미리보기 도입이 필요하다.

Pro 사진 달력 7종의 로컬 배경 원본 0.872MB도 Supabase 다운로드와 중복된 배포 경로에 있다. `freePhotoCalendars.ts`는 다운로드 파일이 없는 경우 로컬 원본을 fallback으로 사용한다. 썸네일·다운로드·오프라인·위젯 fallback 요구사항을 확인한 뒤 원본 제외를 검토할 수 있다.

### B. 폰트 (용량 영향 최대)

아카이브 내 폰트 합계 46.68MB로 앱 원본 크기의 약 35.2%다. 본 앱과 LiveActivity/위젯에 다음 네 폰트가 SHA-256까지 동일하게 복사돼 있다.

| 폰트 | 한 파일 | 두 복사본 |
|---|---:|---:|
| HiMelody | 12.622MB | 25.245MB |
| Cafe24 Shiningstar | 3.928MB | 7.856MB |
| Cafe24 Syongsyong | 1.953MB | 3.905MB |
| Ownglyph Corncorn | 1.597MB | 3.194MB |
| **합계** | **20.100MB** | **40.200MB** |

HiMelody 단일 파일은 glyph 12,103개이며 glyf 테이블이 12.52MB다. 데이터 중복을 줄이거나 위젯용 글꼴 배포 구조를 재설계할 경우 중복 사본 기준 최대 20.10MB가 후보지만, 실제 구현/절감량은 아직 검증되지 않았다. `useCityPopFonts.ts`는 본 앱의 폰트를 제공하고 `ComicSceneWidget.swift`는 확장에서 폰트를 등록하고 사용자 작성 텍스트에 적용한다. 언어별 문자, 사용자 선택, 오프라인 위젯 및 설치 직후 동작을 보존해야 한다. 글꼴 로딩 시점만 늦추는 방식은 정적 require 자산의 설치 용량을 줄이지 못한다.

### C. 네이티브 및 Android

- `expo-video`: 앱 소스에서 import/VideoView/useVideoPlayer 참조가 발견되지 않았으나 dependencies와 app.json plugin 및 iOS Podfile.lock에 존재한다. 네이티브 모듈 자동 등록 및 출시 빌드에서의 실제 링크 여부와 삭제 전후 크기를 확인할 우선 후보.
- `expo-dev-client`, `expo-dev-menu`: 개발 메뉴 기능에서 쓰고 있고 iOS Pod 설정에도 포함된다. 출시 아카이브에서 코드가 얼마나 남는지는 링크맵/Release 비교 빌드로 산정해야 한다. 개발 빌드 기능을 유지한 상태에서 Release 링크 범위를 확인한다.
- Android의 release minify(R8)와 resource shrink 기본값이 false이며 app.json의 expo-build-properties에도 활성화 설정이 없다. 양쪽 활성화 후 로그인·결제·위젯·공유·백그라운드 기능을 릴리스 빌드로 테스트하면 추가 절감 가능성이 있다. 현재 APK/AAB 실측값이 없어서 MB를 추정하지 않았다.
- Hermes JS 12.86MB, POKIT 실행 파일 25.83MB, React 12.13MB, Hermes VM 5.12MB는 실제 아카이브에서 확인했다. React, Hermes, 결제, Firebase 등의 런타임 의존성은 기능별 검증 없이 제거할 수 없다. 소스맵/링크맵을 이용한 모듈별 크기 분석은 후속 최적화 단계다.

## 5. 저장소 파일 정리 후보

Expo export에 포함되지 않은 31.59MB의 원본 중 아래 항목은 용도별로 분리했다.

| 항목 | 용량 | 판단 |
|---|---:|---|
| `assets/store-previews/`의 PNG 작업 이미지 6개 | 14.57MB | 앱·네이티브·스크립트 등에서 직접 파일명 참조 없음. 홍보/디자인 원본 보존 여부 확인 후 이동·정리 후보 |
| `assets/illustration-store-previews/`의 미포함 자산 38개 | 5.89MB | 구형 아틀라스와 관련 코드/제작 참조 존재. 유지/정리 검토 |
| 폰트 미포함 라이선스 등 | 3.99MB | 라이선스 문서 보존 |
| `assets/pro-photo-walls/` 원본 11개 | 3.67MB | 서버 배포 및 제작 원본으로 사용 가능. 용도 확인 후 이동 가능 |
| 앱 런처 아이콘 원본 | 1.61MB | 앱 설정에서 참조. 네이티브 Assets.car 생성에 필요 |
| 기타 미포함 이미지·리소스 | 약 1.86MB | CSV의 참조 후보와 제작 용도 확인 |

직접 파일명 참조를 발견하지 못한 10개 파일은 14.71MB다. 여섯 PNG 외에 `store-previews/daylight-store-counter.webp`, `store-previews/daylight-store-counter-color.webp`, `store-previews/ivory-oak-photo-wall.webp`, `control-illustrations/ivory-oak-photo-wall.webp`가 있다. 동적 경로, 외부 사용, 저장소 외부 제작 작업까지는 파일명 검색만으로 판별할 수 없다. 이들의 정리는 저장소 공간 절감 효과가 있으며 현재 배포 자산 크기에는 직접 영향이 없다.

로컬 개발용 폴더 관측 크기: `ios/Pods` 1.3G, `node_modules` 1.1G, `output` 660M, `ios/build` 619M, `outputs` 176M. 로컬 디스크 공간과 앱 배포 용량은 별도 관리 대상이다.

## 6. 실행 순서 및 상세 명세

1. 폴라로이드 질감 PNG, Pro 소개 PNG, 기본 스토어 썸네일 최적화 및 화면·사진 저장 비교. 측정된 원본 절감 후보 합계 6.26MB.
2. 휴지통·책갈피 등 고해상도 UI 소스의 실제 최대 사용 크기에 맞춘 재배포. 유료 달력 fallback 및 스토어 표지 구조 검토.
3. 글꼴 중복 사본과 선택 폰트의 배포 구조를 설계하고 위젯·오프라인·언어별 검증. 중복 실측값 20.10MB를 기준으로 판단.
4. 불필요 네이티브 모듈과 Android R8 검증, iOS/Android 출시 빌드에서 실제 절감량 비교.
5. 홍보·제작 원본을 별도 작업 경로로 분리할지 결정. 재사용 및 라이선스 파일 보존.

원본 파일별 조사 자료.

- [asset-inventory.csv](asset-inventory.csv) — 저장소 assets 및 export 의존성 자산 1,410행, 파일별 용량/플랫폼 포함 여부/직접 참조 후보
- [exported-image-dimensions.csv](exported-image-dimensions.csv) — export PNG/WebP 1,258개 형식/해상도/투명도/bytes
- [ios-archive-inventory.csv](ios-archive-inventory.csv) — 오늘 iOS 아카이브 파일 1,454개 및 폰트 중복 확인용 해시

