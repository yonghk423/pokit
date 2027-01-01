# iOS 앱에 구글 애드몹 광고 달기 ① 가입부터 app-ads.txt 인증 문제를 추적한 과정까지

설정 화면에 작은 배너 하나를 넣으려고 시작한 일이었어요. 광고 단위를 만드는 데까지는 어렵지 않았습니다. 그런데 제일 오래 들여다본 화면은 앱 코드도, 광고 설정도 아닌 **App Store Connect의 비어 있는 ‘마케팅 URL’ 칸**이었어요.

제가 만드는 [Daylight](https://www.pokitstory.com/ko/app)는 사진 다이어리 앱이에요. 카페에서 책을 다 읽은 날, 창가 사진에 짧은 일기를 남기고 마음에 든 문장은 내 서재에 모아둡니다. 그 책이 유독 좋았다면 Village에서 이웃에게 추천할 수도 있어요.

이런 순간에 광고가 끼어들면 어떨까요? 사진을 고르거나 한참 글을 쓰는 도중에는 흐름을 끊고 싶지 않았어요. 그래서 첫 광고는 **설정 페이지에 배너 한 개**만 넣기로 했습니다.

이 글은 광고를 처음 신청한 날의 작업 기록입니다. 가입과 배너 생성, iOS 코드 연결, 홈페이지 인증 파일 배포까지 마쳤고, **AdMob 앱 인증과 실제 광고 노출은 아직 확인하지 못했습니다.** 처음 해보는 분들이 저와 같은 곳에서 헤매지 않도록 진행 순서와 오류를 함께 남겨봅니다.

> 앱 등록과 배너 설정 화면은 설명을 위해 실제 AdMob에서 다시 열어 촬영했습니다. 인증 오류와 마케팅 URL은 작업 당시의 관리 화면입니다. 가입과 지급 정보 입력은 글로만 정리했습니다.

## 1. 광고를 신청하면 내가 돈을 내야 할까?

처음에 가장 헷갈린 건 비용이었어요. 가입하자마자 결제 국가를 고르고 지급 정보까지 입력하라는 화면이 나오거든요.

내 앱을 다른 사람에게 홍보하려고 광고비를 쓰는 서비스는 Google Ads입니다. 이번에 가입한 **Google AdMob은 내 앱에 광고를 게재하고 수익을 받을 수 있는 무료 서비스**예요. 이번 가입과 앱 등록, 배너 생성에 든 비용은 0원이었습니다. 지급 정보는 광고 수익을 받을 사람을 확인하고 정산을 준비하는 과정에서 입력했습니다. [Google의 AdMob 작동 방식 안내](https://support.google.com/admob/answer/7356092?hl=ko)

## 2. Google AdMob 계정 만들기

[AdMob 홈페이지](https://admob.google.com/)에서 ‘시작하기’를 누르고 광고 수익을 관리할 Google 계정으로 로그인했습니다. 제 화면은 영어로 표시돼서 실제로 본 메뉴 이름도 같이 적어둘게요.

| 가입 화면 | 제가 선택한 내용 |
|---|---|
| Get more out of AdMob | 맞춤 도움말과 실적 제안 수신 여부입니다. 저는 No를 선택했어요. |
| Your payment country/territory | South Korea로 표시된 것을 확인했습니다. |
| Our terms and conditions | 약관을 확인하고 동의란에 체크했습니다. |
| Start using AdMob | 가입을 제출했습니다. |

여기서 가장 주의할 건 **지급 국가**입니다. 가입 화면에는 나중에 변경할 수 없다는 안내가 있었어요. 자동으로 선택된 국가가 실제 지급 정보를 등록할 국가와 맞는지 먼저 확인하세요.

가입 직후에는 ‘We're reviewing your info’가 표시됐습니다. ‘Continue to AdMob’을 눌러 관리 화면으로 들어갔어요. 이때부터 앱을 등록할 수 있었지만 계정 설정은 아직 남아 있었습니다.

## 3. 이미 출시한 iOS 앱 등록하기

제가 등록할 앱은 이미 App Store에서 배포 중이라 아래 순서로 진행했습니다.

1. 왼쪽 메뉴에서 **Apps → Add app**을 엽니다.
2. 플랫폼에서 **iOS**를 선택합니다.
3. 지원되는 앱 스토어에 등록된 앱인지 묻는 항목에서 **Yes**를 선택합니다.
4. **Continue**를 누르고 App Store의 숫자 ID 또는 앱 링크를 입력합니다.
5. 검색 결과에서 앱 이름, 개발자 이름, App Store 링크를 확인하고 **Add**를 누릅니다.
6. **Continue → Add app**을 눌러 등록을 마칩니다.

![AdMob 앱 추가 화면에서 iOS와 Yes를 선택한 모습](admob-ios/01-ios.jpg)

*그림 1. 이미 출시한 앱이라 iOS와 Yes를 선택했습니다. 출시 전이라면 등록 상태에 맞춰 선택하세요.*

저는 [Daylight의 App Store 주소](https://apps.apple.com/kr/app/id6762331629) 끝에 있는 숫자 `6762331629`로 검색했어요. 검색 결과가 딱 하나 나와서 같은 이름의 다른 앱과 헷갈릴 일이 없었습니다.

![App Store 숫자 ID를 입력한 검색창](admob-ios/02-search.jpg)

*그림 2. 앱 주소 끝의 숫자만 넣고 Search를 누르면 됩니다.*

‘App added successfully’가 떴는데, 앱 목록에는 ‘Requires review’와 ‘Limited ad serving’이 함께 표시됐어요. **등록은 끝났지만 광고 게재에는 아직 제한이 있는 상태**였습니다. [AdMob 앱 등록 안내](https://support.google.com/admob/answer/9989980?hl=ko)

## 4. 설정 화면에 넣을 배너 광고 만들기

등록한 앱의 **App overview → Add ad unit → Banner**로 들어갔습니다. 광고 단위는 앱에서 광고를 요청할 위치와 형식을 관리하는 단위예요.

![AdMob 광고 형식 선택 화면](admob-ios/03-banner.jpg)

*그림 3. 맨 왼쪽 Banner 카드 아래의 Select를 선택합니다.*

나중에 광고 목록만 보고도 위치를 알아볼 수 있게 앱 이름, 플랫폼, 화면, 광고 형식을 차례로 붙였습니다.

`Daylight_iOS_Settings_Banner`

다른 미디에이션 플랫폼의 실시간 입찰에 쓰는지 묻는 ‘Partner bidding’은 선택하지 않았습니다. 이번에는 AdMob에서 직접 설정한 배너를 사용할 예정이거든요. 나머지는 기본값을 유지하고 **Create ad unit**을 눌렀습니다.

![배너 광고 단위 이름과 파트너 입찰 설정](admob-ios/03b-name.jpg)

*그림 4. 화면에는 짧은 예시 이름 Settings_Banner를 입력했습니다. 실제 등록한 이름은 Daylight_iOS_Settings_Banner입니다.*

생성 완료 화면에서 모양이 비슷한 ID 두 개를 받았습니다. 아래는 실제 번호를 가린 예시예요.

| 구분 | 예시 | 사용한 곳 |
|---|---|---|
| AdMob 앱 ID | `ca-app-pub-XXXXXXXXXXXXXXXX~XXXXXXXXXX` | iOS 앱의 광고 SDK 설정 |
| 배너 광고 단위 ID | `ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX` | 설정 화면에서 배너를 요청하는 코드 |

가운데 있는 **물결표(~)는 앱, 슬래시(/)는 광고 단위**라고 기억하면 편합니다. 앞에서 앱을 검색할 때 쓴 App Store 숫자 ID와도 용도가 달라요. [Google 배너 광고 단위 만들기](https://support.google.com/admob/answer/7311346?hl=ko)

## 5. 지급 정보 입력란은 어디에 있을까?

저도 여기서 잠깐 멈췄습니다. 홈에서 **Add payment details**를 눌렀는데 이름도 주소도 입력할 수 없었거든요. 지급 정보 안내 화면에서 버튼을 한 번 더 눌러야 했습니다.

**Home → Add payment details → Payments information → Add payments account**

여기까지 들어가니 ‘Add payment information’ 양식이 열렸습니다. 화면에서 요청하는 이름과 주소 등 지급 프로필 정보를 입력하고 **Submit**을 눌렀습니다.

제출 직후에도 상단에는 ‘Payment setup incomplete’라는 알림이 남아 있었어요. 지급 정보를 다시 입력하기 전에 홈으로 돌아가 새로고침했습니다. 그제야 미완료 알림이 사라지고 다음 할 일로 ‘Verify app’이 나타났습니다.

## 6. React Native와 Expo로 만든 앱에 광고 연결하기

Daylight는 React Native와 Expo로 개발하고 있어요. 이번에는 [react-native-google-mobile-ads](https://docs.page/invertase/react-native-google-mobile-ads)를 사용했습니다. 저처럼 iOS 네이티브 프로젝트를 저장소에서 직접 관리하는 경우를 기준으로 적었습니다.

```sh
npm install react-native-google-mobile-ads
cd ios
pod install
```

설치 후 Expo 설정 플러그인의 `iosAppId`와 iOS의 `Info.plist`에 있는 `GADApplicationIdentifier`에 같은 AdMob 앱 ID를 연결했습니다. 배너 광고 단위 ID는 설정 화면에서 따로 읽어오도록 했습니다.

개발 중에는 실수로 운영 광고를 누르지 않도록 빌드별로 요청을 나눴어요. 아래는 앱에서 광고 단위 ID를 고르는 부분을 간단히 옮긴 코드입니다.

```tsx
const useTestBanner =
  __DEV__ || process.env.EXPO_PUBLIC_DOWNLOAD_ENVIRONMENT === 'Sandbox';

const unitId = useTestBanner
  ? TestIds.BANNER
  : process.env.EXPO_PUBLIC_ADMOB_SETTINGS_BANNER_IOS;
```

여기서 `Sandbox`는 Daylight의 TestFlight 빌드 설정에 직접 지정한 값입니다. 다른 프로젝트에서는 해당 프로젝트의 빌드 설정에 맞춰야 합니다.

광고 요청 전에는 동의 상태를 확인하고, 요청이 가능한 경우에만 SDK를 초기화하도록 했습니다. 배너는 비개인 맞춤 광고로 요청하고, 불러오지 못하면 설정 화면에 빈 광고 자리가 남지 않게 했어요. 운영용 ID가 없는 배포 빌드에서도 광고를 요청하지 않도록 했습니다.

설정 화면과 배너 관련 자동 테스트 3개는 통과했습니다. 실제 기기에서 배너가 보이는지는 네이티브 빌드를 설치한 뒤 확인할 항목으로 남겨뒀어요. [Google의 iOS 테스트 광고 안내](https://developers.google.com/admob/ios/test-ads?hl=ko)

## 7. 첫 번째 인증 실패, 홈페이지에서 파일을 찾을 수 없었다

AdMob 홈에서 **Verify app**을 누르고 앱 목록에서 Daylight 옆의 **Verify app**을 다시 눌렀습니다. 잠시 후 ‘Verification issues’가 떴습니다. 인증 파일의 내용과 AdMob 계정 정보가 일치하지 않을 수 있다는 안내였어요.

![AdMob에서 Daylight 앱 인증에 실패한 화면](admob-ios/04-verification.jpg)

*그림 5. What happened에서 원인을 읽고, 파일을 수정한 뒤 Check for updates로 다시 확인합니다.*

먼저 브라우저에서 홈페이지의 `/app-ads.txt` 주소를 열었습니다. 결과는 **404**였습니다. 개발 폴더에는 파일을 만들어 뒀지만 실제 홈페이지에 배포하지 않은 상태였어요.

`app-ads.txt`는 내 앱의 광고 인벤토리를 판매하도록 허용한 사업자를 공개하는 텍스트 파일입니다. AdMob의 **App-ads.txt setup instructions**를 열면 내 계정에 맞는 한 줄을 복사할 수 있어요. [Google의 앱 인증 안내](https://support.google.com/admob/answer/14538460?hl=ko)

```text
google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0
```

위 줄은 형식 예시입니다. 실제 파일에는 **본인 AdMob 계정에서 복사한 전체 문구**를 사용하세요. 이때 들어가는 게시자 ID는 `pub-`로 시작합니다. 앞에서 발급받은 배너 ID를 붙여 넣는 자리가 아니에요.

Daylight 홈페이지는 Next.js로 만들었기 때문에 `public/app-ads.txt`에 저장하고 Vercel로 배포했습니다. 기존 웹 광고용 `ads.txt`는 그대로 두었습니다.

| 배포 후 확인한 주소 | 결과 |
|---|---|
| [pokitstory.com/app-ads.txt](https://pokitstory.com/app-ads.txt) | www 주소로 이동한 뒤 HTTP 200 |
| [www.pokitstory.com/app-ads.txt](https://www.pokitstory.com/app-ads.txt) | HTTP 200, AdMob에서 받은 내용과 일치 |

여기서 중요한 건 주소의 위치입니다. 한국어 앱 소개 페이지는 `/ko/app`에 있지만 인증 파일은 도메인 바로 아래인 `/app-ads.txt`에 둡니다. 브라우저에서 열었을 때 홈페이지나 오류 화면 대신 게시자 정보 한 줄이 나오는지도 확인했습니다.

## 8. 파일이 정상인데 왜 인증은 또 실패했을까?

배포 후 AdMob으로 돌아가 **Check for updates**를 눌렀습니다. 이번에도 인증을 통과하지 못했어요.

이번에는 Google이 어느 홈페이지를 찾아가야 하는지 어떻게 알 수 있는지부터 다시 살펴봤습니다. [Google 공식 설정 안내](https://support.google.com/admob/answer/9363762?hl=ko)에 따르면 iOS 앱은 App Store 등록 정보의 **마케팅 URL**에 개발자 웹사이트를 등록해야 합니다.

App Store Connect에서 당시 출시 중이던 2.6.7 버전을 열어 보니 한국어와 미국 영어 모두 지원 URL에는 주소가 있었고 마케팅 URL은 비어 있었습니다. 앱 지원 페이지를 이미 연결해 둬서 홈페이지 등록도 끝난 줄 알았던 부분이에요.

출시된 버전의 마케팅 URL은 수정할 수 없었습니다. 그래서 **App Store Connect → 나의 앱 → Daylight → iOS 앱 버전 2.7.0 → 마케팅 URL**에서 제출 준비 중인 초안에 주소를 저장했습니다.

| App Store 언어 | 등록한 마케팅 URL |
|---|---|
| 한국어 | [www.pokitstory.com/ko/app](https://www.pokitstory.com/ko/app) |
| 영어 미국·영국·호주·캐나다 | [www.pokitstory.com/en/app](https://www.pokitstory.com/en/app) |
| 일본어 | [www.pokitstory.com/ja/app](https://www.pokitstory.com/ja/app) |
| 중국어 번체 | [www.pokitstory.com/zh-TW/app](https://www.pokitstory.com/zh-TW/app) |

![App Store Connect 한국어 지원 URL과 마케팅 URL](admob-ios/05-marketing.jpg)

*그림 6. 위쪽은 고객 문의용 지원 URL, 아래쪽은 앱 소개 페이지를 등록한 마케팅 URL입니다.*

네 주소가 모두 정상적으로 열리는 걸 확인한 후 7개 지역 설정에 저장했습니다. 아직 2.7.0을 심사에 제출하거나 출시하지 않았기 때문에 공개 App Store에 반영되지는 않았어요. 마케팅 URL 누락은 확인한 문제 중 하나이고, 이것만으로 인증 실패 원인을 확정할 수는 없습니다.

## 9. 다음 업데이트에서 확인할 것

- [ ] 2.7.0을 실기기에 설치해 설정 화면의 테스트 배너와 광고 동의 화면을 확인한다.
- [ ] 출시 전 개인정보 처리방침과 App Store의 개인정보 공개 항목이 실제 SDK 동작과 맞는지 확인한다.
- [ ] 2.7.0 출시 후 공개 App Store에서 ‘개발자 웹사이트’ 링크를 눌러 실제 연결 주소를 확인한다.
- [ ] 해당 도메인의 `/app-ads.txt`를 다시 열어 게시자 정보가 맞는지 확인한다.
- [ ] AdMob에서 **Check for updates**를 실행하고 앱 인증 결과와 광고 게재 제한 상태를 각각 확인한다.

처음부터 다시 한다면 광고 SDK를 설치하기 전에 두 곳부터 열어볼 것 같아요. **공개 App Store의 ‘개발자 웹사이트’ 링크와 그 홈페이지의 `/app-ads.txt` 주소**입니다. 특히 이미 출시한 앱이라면 다음 버전을 준비할 때 마케팅 URL도 함께 확인해 보세요. 저는 배너를 만들고 나서야 그 빈칸을 발견했습니다.
