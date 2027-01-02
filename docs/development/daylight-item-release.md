# Daylight iOS 개별 구매 출시 점검

## 2.7.0 상품 구성

[App Store Connect 등록 목록](daylight-item-products.csv)은 비소모성 상품 215개다. 달력 13개, 계절별 일러스트 팩 4개, 필름 12개, 다이어리 소품 186개로 구성된다. 포스터 컬렉션과 캐릭터 5팩은 구매 없이 이용한다.

- 목록은 상품명, 미리보기, 가격 순으로 표시한다. 미구매 상품은 손그림 동전 옆에 App Store에서 받은 현지 가격을 표시한다. 결제 직전에 가격을 다시 조회한다. 앱 언어로 통화를 추정하지 않는다. 한국 기준가는 상품당 500원이다. 가격 정보가 없거나 원화 가격, 상품 ID 또는 종류가 일치하지 않으면 결제하지 않는다.
- 앱과 다운로드 서버는 [공통 매핑](../../supabase/functions/_shared/itemProduct.ts)을 사용한다. 파일 ID의 하이픈은 유지하고 상품 ID에서만 밑줄로 바꾼다. 예를 들어 `film-rose`의 상품 ID는 `daylight.item.film_rose`다. 계절 팩은 그 계절에 속한 그림을 모두 포함한다.
- 개별 상품 또는 해당 계절 팩의 구매만 인정한다. 월간·연간 구독과 평생권, 테스트용 Pro 권한은 상품을 열지 않는다. Apple의 구독 관리와 자동 갱신은 별개다.
- 같은 Apple 계정에서 구매가 유효한 동안 삭제한 상품을 횟수 제한이나 추가 결제 없이 다시 받는다. 기기 변경 뒤 보유 표시가 없으면 설정에서 구매를 복원한다. 서버는 다운로드마다 최신 거래를 확인하고 새 임시 링크를 발급한다.
- 앱은 RevenueCat SDK로 상품 ID를 조회하고 결제한다. 소유 여부는 [StoreKit의 현재 거래](https://developer.apple.com/documentation/storekit/transaction/currententitlements) 중 검증된 비소모성 상품으로 확인한다. 앱 실행, 포그라운드 복귀, 결제, 설정의 구매 복원 시 갱신한다. 환불된 과거 구매 이력만으로는 상품을 열지 않는다.
- [RevenueCat의 상품 안내](https://www.revenuecat.com/docs/offerings/products-overview)에 따르면 카탈로그에 없는 상품도 첫 거래 시 자동 등록된다. 이 버전은 각 상품에 별도 RevenueCat 권한을 미리 연결할 필요가 없다. 상품을 가져오는 경우에도 구독용 Offering은 그대로 둔다.

## 2026년 12월 31일 등록 결과

- Apple에서 215개 모두 `READY_TO_SUBMIT`으로 확인했다. 한국 기준가, 앱의 174개 판매 지역, 한국어·영어 표시명과 설명을 대조하고 각 상품에 심사용 화면을 첨부했다. 한 화면에 여러 상품이 온전히 보일 때는 같은 이미지를 사용했다.
- RevenueCat의 Daylight iOS 앱에 100개, 100개, 15개씩 가져왔다. 기존 월간·연간 구독 설정은 유지했다.
- 2.7.0 초안의 7개 언어·지역 설명, 업데이트 안내와 심사 메모를 수정했다. 등록 당시 출시 중인 2.6.7에는 이 변경이 적용되지 않았다.
- 운영 및 Sandbox 다운로드 함수에 배포했다. iOS 2.7.0 빌드 215 아카이브와 자동 검사는 완료했다. 실제 Apple 테스트 계정의 결제 및 다른 기기 복원은 별도의 검증이 필요하다.

## 2027년 1월 1일 개별 구매 권한 변경

- 운영과 Sandbox 각각 5개 다운로드 함수에서 개별 구매만 인정하도록 변경했다. 두 환경에서 각각 HTTP 검사 27건을 통과했다. 무료 파일과 구매 증명이 없는 요청의 처리를 확인했다.
- Xcode 로컬 StoreKit에서 한국 상품 215개의 가격과 유형, 4개 상품의 구매·복원·환불, 취소 시 미지급을 확인했다. 별도 미국 스토어 시뮬레이터에서는 유료 달력의 가격이 $0.29로 표시됐다.
- 기존 빌드 215 아카이브를 만든 뒤 상품명과 가격 위치, 구매 권한, 네이티브 구매 증명 처리를 변경했다. 제출 시 변경 사항을 포함한 새 빌드와 개별 구매 정책에 맞는 심사 메모를 사용한다. 실제 Apple Sandbox 계정으로 유료 파일 재다운로드와 기기 간 복원은 아직 확인하지 않았다.

## 2027년 1월 2일 iOS 2.7.2 (217) 심사 준비

- Xcode에서 직접 보관한 216의 JavaScript 번들에 설정 배너 ID가 누락됐다. 217부터 [Xcode 환경 설정](../../ios/.xcode.env)에서 Release 빌드에 EAS 운영 프로필과 동일한 공개 ID를 제공한다. 서명한 결과물의 앱 ID와 배너 ID를 함께 검사한다.
- App Store Connect에서 217이 유효한 빌드로 처리됐고 2.7.2에 연결됐다. 1차 초안에 앱과 상품 199개, 2차 초안에 손그림 휴지통 소품 16개를 담았다. 상품 ID, 한국어·영어 상품 정보, 심사 스크린샷, 가격표 및 판매 지역 연결을 확인했다. 두 초안 모두 심사 제출 전이다.
- [Apple의 제출 기준](https://developer.apple.com/kr/help/app-store-connect/manage-submissions-to-app-review/submit-an-in-app-purchase/)에 따라 첫 비소모성 상품이 승인된 뒤 2차 초안을 상품만으로 제출할 수 있다. 2차 승인 전까지 해당 상품에서 가격을 받지 못할 수 있다.
- AdMob에서 Daylight iOS의 유럽과 미국 개인정보 메시지를 게시했다. 유럽은 유럽경제지역·영국·스위스, 미국은 Google이 지원하는 현행 및 향후 주를 대상으로 한다. 앱 인증 재확인 시 게재 제한은 유지됐다. 공개 `app-ads.txt`의 게시자 정보가 일치해도 [앱 인증 및 준비 상태 검토](https://support.google.com/admob/answer/14538460?hl=ko)는 별도로 확인한다.
- 제출 전에 App Store의 개인정보 표시를 실제 데이터 사용 및 SDK 명세와 대조한다. 실기기에서 배너 요청, 개인정보 선택 재진입, 구매 및 복원을 확인한다.

## 등록 정보 확인

Node.js 24 이상에서 아래 명령을 실행한다. 첫 명령은 로컬 CSV를 검사한다. Apple 조회에는 `ASC_ISSUER_ID`와 `ASC_KEY_FILE` 환경 변수가 필요하다. 키 파일은 프로젝트 밖에 보관하고 앱에 포함하지 않는다.

```sh
node scripts/daylight-item-appstore.mjs --check
node scripts/daylight-item-appstore.mjs --audit
node scripts/verify-subscription-server.cjs
```

`--audit`는 상품 종류, 한영 표시명과 설명, 한국 기준 가격 및 판매 지역을 대조하고 심사 상태를 출력한다. 마지막 인자로 상품 ID 하나를 지정할 수 있다. `--register`는 등록이 확정된 ID에 한해 누락된 상품, 현지화, 가격, 판매 지역을 생성한다. 기존 상품을 수정하거나 심사에 제출하지 않는다. Apple에서 한 번 사용한 상품 ID는 재사용하지 않는다.

## 시뮬레이터에서 결제 테스트

1. 프로젝트 루트에서 `npx expo start --dev-client --localhost --port 8081`로 개발 서버를 시작한다. 같은 프로젝트의 서버가 이미 이 포트에서 실행 중이면 그대로 사용한다.
2. [Pokit 워크스페이스](../../ios/Pokit.xcworkspace)를 Xcode로 열고 **Daylight-StoreKit** 스킴과 iOS 17 이상 시뮬레이터를 선택한다. 이 Mac에서는 **Daylight StoreKit** 기기를 별도로 만들었다.
3. **⌘R**로 실행한다. 스토어에서 동전이 붙은 상품을 누르고 가격과 이름을 확인한다. 결제 시트가 Xcode 테스트 환경인지 확인하고 Apple 계정 로그인이 뜨면 취소한다. 필름은 미리 보기 후 저장할 때 구매를 확인한다.
4. **⌘U**로 [StoreKit 테스트](../../ios/StoreKit/DaylightStoreKitTests.swift)를 실행한다. 전용 기기가 있으면 터미널에서 `npm run test:storekit`으로도 실행할 수 있다. 테스트는 로컬 거래만 사용한다. 이미 예시 상품을 소유한 시뮬레이터에서는 해당 구매 테스트를 건너뛴다.

자동 검사는 215개 상품의 ID·유형·한국 가격을 확인한다. 달력, 계절 팩, 필름, 소품을 하나씩 구매하고 같은 기기에서 동기화한 뒤, 하나씩 환불할 때 해당 상품의 권한만 사라지는지 확인한다. 포스터 컬렉션은 무료이므로 상품 목록에 포함하지 않는다.

iOS 27 시뮬레이터에서 구매 취소를 주입했을 때 StoreKit이 `unknown`을 반환하는 경우가 있었다. 이 검사는 새 거래와 권한이 생기지 않는지 확인한다. RevenueCat이 `userCancelled`를 전달하면 앱이 오류 알림을 띄우지 않는지는 [별도 단위 테스트](../../src/features/subscriptions/lib/itemPurchase.test.ts)에서 검증한다.

상품 CSV를 바꾸면 `node scripts/daylight-storekit.mjs --write`로 [로컬 상품 설정](../../ios/StoreKit/Daylight.storekit)을 갱신한다. 인자 없이 실행하면 일치 여부만 검사한다.

[Xcode의 로컬 결제](https://developer.apple.com/documentation/xcode/setting-up-storekit-testing-in-xcode)는 실제로 청구되지 않는다. 일반 Pokit 스킴과 출시 빌드는 로컬 상품 설정을 사용하지 않는다. [RevenueCat의 Xcode 거래 처리](https://www.revenuecat.com/docs/test-and-launch/sandbox/apple-app-store)에는 별도의 테스트 사용자 제한이 있을 수 있다. Daylight 다운로드 서버는 Xcode 거래를 구매 증명으로 인정하지 않는다. 서버 다운로드와 기기 간 복원은 Apple Sandbox 또는 TestFlight에서 별도로 검증한다.

## 출시 전 검증

1. `calendar-store`, `calendar-theme`, `calendar-artwork-download`, `character-pack`, `store-download` 및 각각의 `-sandbox` 함수에 같은 정책을 적용한다. [서버 검증 절차](subscription-download-verification.md)를 따른다.
2. 새 StoreKit 모듈이 포함된 iOS 네이티브 빌드를 사용한다. 기존 설치본에는 JS 업데이트만 배포하지 않는다. TestFlight에서 기존 구독이 없는 계정으로 개별 구매, 취소, 앱 재실행, 같은 Apple 계정의 다른 기기에서 복원, 환불 후 접근 차단을 확인한다. 계절 팩 하나를 구입한 뒤 다른 계절은 잠겨 있는지 확인한다. 무료 포스터와 캐릭터, 필름 저장, 구독 만료 후에도 따로 구입한 상품이 남는지도 확인한다.
3. 앱 버전의 7개 지역 설명과 업데이트 안내, 각 상품의 심사 스크린샷 및 상태를 확인한다. [Apple 심사 제출 안내](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-in-app-purchase)에 따라 첫 비소모성 상품을 새 버전과 함께 제출한다. `READY_TO_SUBMIT`은 제출 전 상태다. 공개할 빌드에는 운영 설정을 사용한다.
4. 설정 배너는 iOS 전용이다. 개발 및 TestFlight 전용 프로필에서는 테스트 배너를 사용한다. 운영 아카이브에서 아래 검사를 실행해 앱과 확장 버전, 서명, AdMob ID와 구매 모듈을 확인한다. AdMob 개인정보 메시지와 동의 상태에 따른 광고 요청도 점검한다. 운영 ID 미설정, SDK 미포함, 광고 로드 실패 시에는 배너를 표시하지 않는다.

```sh
node scripts/verify-ios-store-archive.cjs outputs/ios/Daylight-2.7.2-217.xcarchive
```
