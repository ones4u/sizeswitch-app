# SizeSwitch — 나라별 신발·의류·반지·종이·요리 단위 변환기 (웹 테스트판)

- 라이브: https://ones4u.github.io/sizeswitch-app/
- 개인정보처리방침: https://ones4u.github.io/sizeswitch-app/privacy.html
- 기획서: `plans/new-ad-apps-v1/03-size-unit-converter.md`
- 데이터 확인일: **2026-12-22** (`checked: 2026-12-22`)

## 무엇을 하나

| 탭 | 내용 |
| --- | --- |
| **Convert** | 신발(남/여/키즈, US·UK·EU·JP cm·KR mm·CN mm) · 의류(상의/하의) · 반지(안쪽 둘레·지름·US·UK·EU/ISO·JP·KR·CN) · 종이(A/B/C·US·사진) · 온도(℃↔℉·가스마크·컨벡션) · 키/몸무게(cm↔ft/in, kg↔lb) — **입력 즉시** 결과, 최근 변환 5개 저장 |
| **Charts** | 신발·의류·브라·반지·종이 전체 표. 내 사이즈 프로필 행 강조 |
| **Cooking** | 부피(US cup 236.588 / 영양표시 240 / 미터컵 250 mL, US·UK·호주 tbsp, tsp, fl oz, pint) · 무게 · 오븐 온도·가스마크 표 · 재료별 컵→그램 **참고 범위** |
| **My Sizes** | 내/가족 프로필 최대 6명 저장·수정·삭제·조회 (`localStorage` 전용, 서버 전송 없음) |

공통: 오프라인 PWA(`sw.js` + `manifest.webmanifest`, 모든 데이터 번들) · 다크 모드(시스템 자동 + 수동 토글) · 영어/한국어 전환 · cm/in 토글 · 하단 고정 배너 광고 **자리**만 표시(전면·리워드 없음, 실제 광고 요청 없음).

## 폴더 구조

```
www/                 웹 테스트판 소스 (GitHub Pages는 docs/ 를 서빙)
  index.html  privacy.html  sw.js  manifest.webmanifest  icon.svg
  css/app.css
  js/size-core.js    표준 상수·변환·보간 엔진 (브라우저/Node 겸용)
  js/app.js          UI 컨트롤러
  data/sizes.json    사이즈 차트·요리 밀도·가스마크·출처 (checked 2026-12-22)
tests/size-core.test.js   Node 단위 테스트 (외부 의존성 없음)
docs/                www/ 빌드 복사본 + .nojekyll (GitHub Pages branch main /docs)
```

## 데이터 검증 원칙

- **표준 상수(정확값)**: 1 in = 2.54 cm, 1 oz = 28.349523125 g, 1 lb = 453.59237 g, US cup 236.5882365 mL, US tbsp 14.78676478125 mL, US tsp 4.92892159375 mL, UK tbsp 15 mL, AU tbsp 20 mL.
- **반지**: US 둘레 = 36.537 + 2.5535 × US (mm), EU/ISO = 안쪽 둘레(mm), JP/KR = 3 × 지름 − 38, UK는 0.64 mm 반스텝 레터. US 7 = UK N½ = EU 54 = 54.4 mm = JP/KR 14 로 교차 확인.
- **종이**: ISO 216 A0–A10(841×1189 / 210×297 …), ISO 269 C4–C6, US Letter 8.5×11 in (216×279 mm), Legal, Tabloid, 사진 4×6·5×7·8×10.
- **브랜드 편차**: 모든 차트에 "브랜드·모델·계량법에 따라 다름" 문구 고정. 재료 밀도는 단일값이 아니라 **범위**(예: 밀가루 120–130 g/US cup)와 계량법 메모로 표시.
- 출처는 `data/sizes.json`의 `sources[]` 및 각 차트 `source`/`note` 필드.

## 테스트

```bash
node tests/size-core.test.js   # 36 tests
```

검증 범위: 표준 상수 왕복, 컵·tbsp·tsp 교차(1 cup = 16 tbsp = 48 tsp), 지역 tbsp 차이, 온도 왕복·가스마크, 재료 밀도 범위, 신발 차트 정렬·보간·범위 밖 처리, 의류·브라 변환, 반지 공식·보간·역방향, 종이 규격, 데이터 확인일/출처, 프로필 하이라이트.

## 배포

GitHub Pages: `ones4u/sizeswitch-app` → branch `main`, folder `/docs`. `www/` 수정 후 `docs/`에 복사해 커밋한다.

## 다음 단계 (이번 범위 밖)

- Android Kotlin WebView 래퍼(`WebViewAssetLoader`), AdMob 배너(전면 없음)·UMP 동의, `app-ads.txt`, 스토어 자산.
- 브랜드별 사이즈 차트(Nike·adidas·Uniqlo 등), 레시피 인분 환산(Wave 2).
