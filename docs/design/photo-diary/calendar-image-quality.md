# 캘린더 이미지: Supabase 원본 그대로 사용

스토어는 시리즈별 대표 표지를 보여준다. 사용자가 시리즈 다운로드를 선택하면 Supabase에서 각 캘린더 원본을 받아 기기에 저장한다. 개별 카드와 적용 화면은 저장된 원본을 사용한다.

- 대표 이미지는 Supabase WebP를 바이트 그대로 복사한다.
- 개별 캘린더 원본과 여러 장을 모은 미리보기 시트는 앱 번들에서 제외한다.
- 일러스트 캘린더의 휴지통은 선택한 시리즈를 삭제한다. 설정의 저장 관리는 다운로드한 시리즈별 용량을 표시하고, 선택한 시리즈의 일러스트를 한 묶음으로 삭제한다. 봄·여름·가을·겨울은 각각 별도 시리즈다. 다시 받을 때는 일러스트 캘린더에서 시리즈를 다운로드한다.

```sh
# 원본 폴더는 audit의 remotePath 구조를 그대로 유지한다.
node scripts/build-paid-thumbnails.cjs --source-root output/calendar-quality-repair/server-originals
python3 scripts/test-calendar-quality-assets.py
```

기존 명령 이름은 호환성을 위해 남겼지만 더 이상 썸네일을 만들지 않는다. 실행 정책은 `calendar-image-quality.json`, 파일별 SHA-256·크기 검증 기록은 `docs/audits/calendar-quality-repair-20261122.json`이다. 테마 적용용 원본은 시리즈 다운로드로 제공한다.

새 고해상도 다운로드 제작이 필요할 때만 별도 원본 manifest를 아래 명령에 전달한다. 가로 1290px 미만 원본은 거절하고 확대하지 않으며 lossless WebP를 별도 버전 폴더에 생성한다. 이 명령은 업로드하지 않는다. 신규 그림의 시각·공통 좌표·7개 뷰포트 검수와 스토리지 readback이 별도로 필요하다.

```sh
python3 scripts/build-calendar-quality-assets.py --download-manifest masters.json --download-output output/calendar-hd-new-revision
```
