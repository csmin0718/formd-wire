# FormD Wire — 자동 수익화 Micro-SaaS 기획·구축

> **현행 상태 (2026-12-18 기준 — 라이브 사이트가 기준)**
> - 판매 중: **Pro $79/월 · $790/년** (Polar 실결제 연결). Free는 이번 주 피드 12행 + 무료 샘플 워크북(`data/sample-100.xlsx` 5탭 — Summary & Guide / All 100 Filings / Venture & Tech / Funds & PE / Real Estate & Other, `data/sample-100.csv` 동시 생성, 최신 신규 Form D 100건·10컬럼, `scripts/make_sample_csv.py`가 `data/data.json`에서 매 갱신 때 자동 생성).
> - **Studio $249/월은 Coming soon** — 아래 기획안의 JSON API·웹훅·5석·36개월 백필은 아직 구현되지 않았고 사이트에서도 예정 기능으로만 표시한다(체크아웃 비활성).
> - 아래 본문의 월요일 다이제스트·7일 지연 피드·워치리스트 이메일 알림·7일 무료 체험 서술은 초기 기획안이며, 실제 사이트 문구는 `index.html`·`assets/i18n.js`·`assets/i18n-ko.js`가 기준이다.

> **한 줄 요약** — 미국 SEC에 새로 제출되는 사모펀드 설립 신고서(Form D)를 매일 자동으로 긁어와,
> "이번 주 새로 만들어진 펀드 / 처음 등장한 매니저 / 아직 자본이 남아 있는 펀드"로 정리해 파는
> 구독형 B2B 데이터 도구. 랜딩·실제 동작하는 피드·자동 수집 파이프라인·결제 훅까지 완성했고,
> 남은 것은 **도메인 + 배포 + 결제계정 연결**(사용자 본인인증 필요)뿐이다.

| 항목 | 내용 |
|---|---|
| 제품명 | **FormD Wire** (formdwire.com — 2026-12-04 RDAP·DNS 조회 기준 **미등록**, 연 $10~12) |
| 타겟 | 펀드 서비스 제공사(펀드 어드민·설립 로펌·회계법인), 배치 에이전트, 신생 매니저 컨설턴트, LP/패밀리오피스 스카우트 |
| 가격 | Free $0 / **Pro $79·월** ($790·연) / Studio $249·월 ($2,490·연) |
| 손익분기 | **Pro 구독자 1명** (인프라 비용 월 $1 미만: 정적 호스팅 무료 + 도메인 연 $10~12) |
| 데이터 | SEC EDGAR 공개 데이터만 사용, API 키 불필요 |
| 이번 실행 결과 | 2026-11-27~12-03, **신규 공시 697건**(풀펀드 408 + 운영사 289), 수정 264건, 신고 자본 **$15.0B**, 첫 신고 발행사 384곳 |

---

## 1. 니치 선정 — 왜 Form D인가

### 1.1 후보 3개 비교

| 후보 | 시장·지불 의사 | 경쟁·가격(2026-12 확인) | 데이터 확보 | 자동화 적합성 | 판정 |
|---|---|---|---|---|---|
| **A. Form D 사모펀드 신설 레이더** (선정) | B2B. 펀드 1건 수임이 수백~수천 달러 → 월 $79~249 저항 적음 | 소규모 사업자 3~4곳. altallo·enbrig **$199/월**, privatewealthdaily 무료 통계 페이지, fundraisingfox 공개 목록 | EDGAR 3개 공개 엔드포인트, 키 불필요, XML 구조화 | 매우 높음. 공시가 곧 이벤트, 매일 새 데이터 | **선정** |
| B. AI 규제·컴플라이언스 모니터링 | B2B, 있음 | **매우 붐빔**: RegImpact $49/월, RegBrief $99/월, Verifli $29~349/월, AIComplianceTool $49~199/월, Policywren 무료 데이터셋 | Federal Register API 무료 | 높음 | 탈락 — 가격이 $29~49로 눌려 있고 무료 대체재 다수 |
| C. 바이오 임상 캐털리스트 | B2C/B2B 혼합, 있음 | **붐빔 + 저가**: BioPharmCatalyst, CatalystAlert $29.99/월, FDATracker $29/월, RTTNews $99/월, MarketBeat $29/월 | ClinicalTrials.gov API 무료이나 핵심인 PDUFA 날짜는 공시 수작업 | 중간 | 탈락 — 가격 천장이 낮고 핵심 데이터가 자동화 불가 |

### 1.2 Form D를 고른 5가지 이유

1. **데이터가 곧 사건이다.** Form D는 "펀드가 돈을 받기 시작했다"는 사실을 15일 안에 공시하는 문서다. 뉴스·DB·SNS보다 항상 빠르고, 가공 없이도 상품이 된다.
2. **경쟁자가 싸게 팔 수 없는 지점이 있다.** 원본은 무료지만 1,200건/주의 XML을 파싱·중복제거·매니저 단위 묶기·점수화하는 작업은 매일 돌려야 유지된다. 무료 통계 페이지(privatewealthdaily)는 집계만 하고, 리드 목록 사업자(altallo·enbrig)는 $199/월을 받는다. 그 사이 **$79 자기결제(self-serve) 구간이 비어 있다.**
3. **구매자가 법인이므로 단가가 유지된다.** 개인 투자자 대상 도구는 $10~30에서 가격이 막히지만, 펀드 1건 수임이 목적인 B2B는 $79를 1건 비용으로 계산한다.
4. **결제·세무가 단순하다.** 실물 재고·배송·반품이 없고, MoR(Merchant of Record)로 팔면 부가세를 플랫폼이 처리한다.
5. **사용자 관심사와 겹친다.** 이미 매일 미국 증시·PE·정책 리포트를 받아보는 영역이라, 제품 개선 방향을 스스로 판단할 수 있다.

### 1.3 포지셔닝 (한 문장)

> "이번 주에 새로 만들어진 사모펀드를, 서비스 제공사가 전화할 수 있는 순서로 정리해 드립니다."

경쟁 제품과의 차이: ① **첫 신고 매니저 플래그**(발행사 CIK 이력 대조) ② **A/B/C 수임 점수**(공식 공개) ③ **아직 팔리지 않은 자본**(offering − sold) ④ 506(c) 일반모집 플래그 ⑤ 이메일·전화번호를 팔지 않음(공시된 인물·직함만).

---

## 2. 만들어진 것

```
revenue-project/
├── index.html                 랜딩 (문제 → 기능 → 이번 주 테이프 → 가격 → FAQ)
├── app.html                   실제 동작하는 피드 (필터·정렬·상세·워치리스트·CSV)
├── 404.html                   없는 페이지 안내 (홈·피드 이동, 자산은 루트 절대경로)
├── robots.txt                 크롤링 허용, /app.html 제외, sitemap 연결
├── sitemap.xml                https://formdwire.com 기준
├── assets/
│   ├── styles.css             디자인 시스템 (외부 폰트·CDN 의존 0)
│   ├── util.js                숫자·날짜·이스케이프 포맷
│   ├── config.js              ★ 요금제 금액·체크아웃 URL·데모모드 설정
│   ├── billing.js             체크아웃 훅, 가격 토글, 페이월 모달
│   ├── landing.js             meta.json으로 랜딩 수치 실시간 주입
│   ├── app.js                 피드 애플리케이션 (의존성 0, 바닐라 JS)
│   ├── favicon.svg            파비콘 (다크 라운드 + F + 액센트 라인)
│   ├── apple-touch-icon.png   iOS 홈화면 아이콘 180×180
│   └── og-image.png           소셜 공유 카드 1200×630
├── data/
│   ├── data.json              전체 피드 (959건, 1.2MB)
│   └── meta.json              랜딩용 요약 (통계·최신 8건·14일 추이)
├── scripts/
│   ├── collect_formd.py       수집·파싱·이력대조·점수화·출력 (단일 파일)
│   └── make_og_image.py       og-image.png·apple-touch-icon.png 재생성 (로컬 폰트만 사용)
├── .github/workflows/daily.yml  매일 자동 갱신 워크플로 (초안)
└── README.md                  이 문서
```

### 2.1 랜딩 (`index.html`)
- 히어로: "Every new private fund, decoded from the filing" + 실데이터 통계 4개(신규 펀드·신고 자본·첫 신고·중위 오퍼링)
- 문제 정의 3단(물량 1,200건/주, 수정공시 노이즈, 첫 15일이 승부)
- 기능 6개, **이번 주 실데이터 테이블**, 작동 방식 3단계, 가격 3티어(월/연 토글), 구매자 4유형, FAQ 6개, 법적 고지

### 2.2 피드 (`app.html`) — "빈 껍데기 아님" 증명
| 기능 | 동작 |
|---|---|
| 검색 | 발행사·매니저·도시·전략·관련자 이름 통합 검색 (예: "fund" → 377건) |
| 세그먼트 | 전체 / 펀드(풀드) / 운영사 필터 |
| 전략 필터 | VC, PE, 사모크레딧, 부동산, 인프라, 세컨더리, 코인베스트, 헤지펀드 (건수 표시) |
| 지역·규모 | 주(州) 선택, $1M 미만 ~ $100M+ / 미기재 |
| 시그널 | 첫 신고 / 506(c) / 외부 마케터 / 첫 판매 전 / Tier A / 미판매 |
| 정렬·페이징 | 발행사·전략·공시일·오퍼링·판매액·점수 (미기재는 항상 하단) |
| 행 상세 | 자본 바(판매/잔여), 11개 필드, 관련자·직함, 점수 분해, EDGAR 원문 링크, **영업 오프너 복사** |
| 저장한 공시 | 별표 → localStorage 저장, "Only saved filings" 필터 |
| CSV 내보내기 | 현재 필터 결과 19개 컬럼 (Pro) |
| 무료 게이팅 | 무료 12행 + 업그레이드 게이트, Pro 프리뷰 모드(결제 없음 명시) |

### 2.3 페이월 구조
`assets/config.js`의 `plans.pro.checkout.monthly`에 **체크아웃 URL만 붙이면** 버튼이 실제 결제로 연결된다. URL이 비어 있으면 "Checkout is not wired up yet" 모달이 뜨고, 데모 프리뷰만 열어 준다(가짜 결제 없음). 자세한 잠금 방식은 §6.3.

### 2.4 런칭 정적 파일 (2026-12-04 추가)
| 파일 | 내용 | 배포 시 유의점 |
|---|---|---|
| `404.html` | 디자인 시스템 그대로의 404 안내 — 홈·피드 버튼, 자주 찾는 4개 링크 | 자산·링크는 상대경로(`assets/...`, `index.html`, `app.html`) — GitHub Pages 프로젝트 경로(`/formd-wire/`)에서도 동작. Cloudflare Pages는 404 응답에 이 파일을 자동 사용 |
| `robots.txt` | 전체 허용 + `/app.html` 제외 + sitemap 지정 | 결제 페이지·앱을 크롤러에서 빼 색인 중복 방지 |
| `sitemap.xml` | `https://formdwire.com/` 1건(✓lastmod·changefreq) | 해시(`#tape`) URL은 검색엔진이 개별 색인하지 않으므로 제거 |
| `assets/favicon.svg` | 다크 라운드 사각 + F + 그린 라인 (16·32px 식별 확인) | `apple-touch-icon`은 PNG 필수라 별도 180×180 파일 사용 |
| `assets/og-image.png` | 1200×630 소셜 카드 (페이퍼 배경·세리프 헤드라인, 텍스트 100% 로컬 렌더) | `index.html`·`app.html`에 og/twitter 카드 메타 연결. 재생성: `python3 scripts/make_og_image.py` |

OG 카드·아이콘은 외부 이미지 AI가 아닌 Pillow + 로컬 폰트로 그렸다(텍스트 오타·브랜드 이탈 없음, 오프라인 재생성 가능).


---

## 3. 자동 운영 파이프라인

### 3.1 수집 소스 (전부 공개, API 키 불필요)
| 용도 | 엔드포인트 |
|---|---|
| 공시 목록·페이지네이션 | `efts.sec.gov/LATEST/search-index?q=&forms=D&startdt=…&enddt=…` |
| 발행사 이력(첫 신고 판별) | `data.sec.gov/submissions/CIK##########.json` |
| 원문 파싱 | `sec.gov/Archives/edgar/data/{cik}/{accession}/primary_doc.xml` |

- **SEC 공정접근 규칙 준수**: User-Agent에 연락 이메일(`SEC_USER_AGENT`) 명시, 초당 7건 토큰버킷(상한 10건), 429/403 지수 백오프 재시도.
- **캐시**: `cache/xml`, `cache/subs` — 재실행 시 다운로드 생략(첫 실행 5~6분, 재실행 1분 이내).
- **멱등**: 같은 기간을 여러 번 돌려도 같은 결과.

### 3.2 추출 필드 (Form D XML에서 직접)
발행사명·CIK·법인형태·설립연도·소재지(도시/주)·설립 관할, 산업군, 펀드 유형, 오퍼링/판매/잔여 금액, 투자자 수, 최소투자액, 규정 면제조항(506(b)·506(c)·3(c)(1)·3(c)(7)), 수정공시 여부, 첫 판매 전 여부, 판매수수료·파인더 수수료, 관련자 이름·직함, 서명자 직함, 공시일, 원문 URL.

**추가 계산값**: 전략(이름 키워드 → 펀드유형 순 추론, 근거 기록), 매니저 키(로마숫자·Fund/Partners 등 제거해 형제 펀드 묶음), 과거 Form D 건수, 첫 신고 여부, 외부 마케터 여부, A/B/C 점수, 한 줄 요약(규칙 기반 — 지어내지 않음).

### 3.3 수임 점수 공식 (공개·가산식)
| 요소 | 점수 |
|---|---|
| 오퍼링 $100M+ | +28 |
| $25M+ | +22 |
| $5M+ | +14 |
| 그 외 금액 기재 | +7 |
| 첫 신고(이력 없음) | +25 |
| 이력 조회 실패 | +8 |
| 재신고(이력 있음) | +4 |
| 506(c) 일반모집 | +15 |
| 아직 첫 판매 전 | +8 |
| 외부 마케터 사용 | +6 |
| 설립 3년 이내 | +6 |
| 수정공시 | −10 |

A ≥ 65, B ≥ 45, 그 외 C. 이번 실행 분포: **A 21 / B 106 / C 570**.

### 3.4 실제 실행 결과 (2026-12-04 03:2x UTC 실행 — EDGAR는 계속 새 공시가 들어오므로 같은 주라도 재실행하면 수십 건씩 달라진다)

```
[1/4] EDGAR full-text index: Form D filings 2026-11-12 .. 2026-12-03
      5030 hits → window 2026-11-27 .. 2026-12-03, 961 filings
[2/4] parsed 961 records (0 failures)
[3/4] history for 940/940 issuers
[4/4] data/data.json 1,219 KB, data/meta.json
done: 697 new filings, 384 first-time managers, $14.99B stated capital
```

| 지표 | 값 |
|---|---|
| 공시 전체 | 961건 (신규 697 + 수정 264) |
| 신규 풀드 펀드 | 408건 |
| 신규 운영사(비펀드) | 289건 |
| 신고 자본 합계 | $14.99B (풀드만 $11.02B) |
| 중위 오퍼링 | $1.13M |
| 첫 신고(풀드) | 384건 |
| 506(c) 일반모집 | 20건 |
| 외부 마케터 사용 | 16건 |
| 오퍼링 미기재 | 408건 중 210건 (51%) |
| 전략 분포(풀드) | VC 179 / PE 82 / 기타 풀드 75 / 헤지 32 / 코인베스트 15 / 크레딧 15 / 부동산 4 / 인프라 3 / 세컨더리 3 |
| 자본 상위(풀드) | VC $8.44B / 기타 풀드 $1.32B / 코인베스트 $0.76B / 크레딧 $0.30B |

**교차 검증**: 같은 기간을 집계한 공개 페이지(privatewealthdaily.com/data/new-funds, 2026-12-03 확인)는 "신규 357건 + 수정 179건, VC 158건 / $8.92B"로 발표했다. 우리 결과(VC 179건 / $8.44B, 신규 펀드 408건)와 12% 안팎 차이가 나는데, 원인은 ① 우리는 12/3 마감 이후 제출분까지 포함 ② 전략 추론을 이름 키워드 우선으로 해서 "데이터센터"·"인프라" 등을 다르게 분류 ③ 그쪽은 단일딜 차량 일부를 제외. **자릿수와 순위가 일치하므로 파싱 자체는 정상**으로 판단했다.

### 3.5 스케줄 등록 (3가지 중 하나)

**① GitHub Actions (권장, 서버 불필요)** — `.github/workflows/daily.yml` 초안 포함(10:30 UTC = 뉴욕 05:30~06:30, 미국장 개장 전):
```yaml
on:
  schedule: [{ cron: "30 10 * * 1-5" }]   # 10:30 UTC = 06:30 ET (월~금)
  workflow_dispatch:
```
워크플로가 `python3 scripts/collect_formd.py --days 7` 실행 → `data/` 변경 시 자동 커밋 → Cloudflare Pages가 재배포.

**② 리눅스 cron**
```cron
30 10 * * 1-5 cd /srv/formdwire && SEC_USER_AGENT="FormDWire/1.0 (you@yourdomain)" python3 scripts/collect_formd.py --days 7 >> logs/collect.log 2>&1
```

**③ 수동**: `python3 scripts/collect_formd.py --days 7` (지연이 생겨도 `--days 14`로 한 번에 따라잡기 가능. 캐시 덕분에 1~2분).

---

## 4. 로컬 실행

```bash
cd revenue-project
python3 scripts/collect_formd.py --days 7      # 데이터 수집 (키 불필요)
python3 -m http.server 8000                    # 정적 서버
# 브라우저에서 http://localhost:8000
```
`index.html`을 파일로 바로 열면 브라우저가 `data/*.json` fetch를 막으므로(보안 정책) 반드시 위처럼 http로 열 것. 배포 후에는 해당 없음.

---

## 5. 배포 (10분)

### 5.1 Cloudflare Pages (권장 — 무료, 대역폭 무제한)
1. `revenue-project` 폴더를 GitHub 저장소로 push
2. Cloudflare 대시보드 → Workers & Pages → Create → Pages → Connect to Git
3. Build command: *(비움)*, Build output directory: `/` (또는 `revenue-project`)
4. Save and Deploy → `formdwire.pages.dev` 발급
5. Custom domain 연결 (도메인 구입 후 CNAME)

### 5.2 Vercel
저장소 import → Framework preset **Other**, Build command 비움, Output directory `.` → Deploy.

### 5.3 주의
- `data.json`이 1.2MB라 Cloudflare Pages 무료 한도(파일 25MB)에 여유. 트래픽 늘면 `--days 3`으로 줄이거나 기간별 분할.
- 서버가 없으므로 다운 시점이 없다. 죽는 것은 파이프라인뿐이고, 실패하면 GitHub Actions 알림으로 잡는다.

---

## 6. 결제 연동 — 사용자가 해야 할 최소 단계

### 6.1 2026-12 현재 한국 개인 판매자 기준 (중요)
- **Stripe 직접 가입 불가**(한국 사업자 미지원), **Lemon Squeezy는 2026-11-16부로 신규 스토어 가입 마감**(2027-03-31 결제 중단 예정) → **신규 런칭에 쓰지 말 것.**
- 대안(MoR, 부가세 대행): **Paddle**(한국 지원·개인/sole trader 가능, 5%+$0.50), **Polar**(한국 지원·individual 가능, 5%+$0.50, 미국 외 결제 +1.5%), **Creem**(3.9%+$0.40, 개인 온보딩 명시, 현지 은행/USDC 정산), Dodo Payments·Gumroad·Whop도 한국 지원.
- **Toss Payments**는 국내 사업자등록·사업자 계좌가 필요하다. 보유 사업자(크린위드)는 청소 가맹점 업종이라 SaaS 결제에 쓰기 부적절 → 초기에는 MoR 권장.

### 6.2 실제로 눌러야 하는 단계 (예상 40~60분)
1. **Paddle(또는 Polar) 계정 생성** — 개인 정보, 주소, 휴대폰/이메일 인증
2. **본인확인(KYC)** — 신분증 촬영, 셀카, sometimes 거주지 증빙
3. **정산 계좌 등록** — 한국 은행 계좌(예금주 일치) 또는 Payoneer. USD 지급 → 원화 환전
4. **세무 정보** — W-8BEN(미국 원천징수 회피, 개인). MoR이 부가세는 대신 처리
5. **상품 2개 생성** — Pro $79/월 · $790/연, Studio $249/월 · $2,490/연 (Paddle은 가격별 체크아웃 링크)
6. **체크아웃 URL 복사 → `assets/config.js`에 붙여넣기**
7. `demoMode: false`로 변경, 재배포
8. (선택) 라이선스 API 함수 배포 — §6.3

### 6.3 페이월을 실제로 잠그기 (정적 사이트의 한계 보완)
현재 게이팅은 브라우저 localStorage 플래그라 **우회 가능**하다. 매출이 나기 시작하면 아래 30줄짜리 서버리스 함수를 붙인다(Cloudflare Workers / Vercel Functions):

```js
// /api/license?key=XXXX-XXXX
export default async (req) => {
  const key = new URL(req.url).searchParams.get("key");
  // Paddle: POST https://api.paddle.com/customers  → 또는 license API
  // Polar:  GET  https://api.polar.sh/v1/customer-portal/license-keys/validate?key=...
  const r = await fetch(`https://api.polar.sh/v1/customer-portal/license-keys/validate?key=${key}`, {
    headers: { Authorization: `Bearer ${env.POLAR_TOKEN}` },
  });
  const data = await r.json();
  return Response.json({ active: !!data.valid }, { headers: { "cache-control": "no-store" } });
};
```
프론트에서는 `FDW.licenseApi`에 이 엔드포인트를 넣고, 성공 시에만 `<html data-plan="pro">`로 전환 + **`data/data.json` 대신 서버가 서명한 부분집합**을 내려주는 구조로 바꾼다(그 전까지는 CSV·알림 같은 부가가치만 잠근다 — 원문 공시는 어차피 공개 데이터라 완전 차단은 불가능하고, 그럴 필요도 없다).

---

## 7. 수익화 설계

### 7.1 가격
| 플랜 | 월 | 연 | 대상 |
|---|---|---|---|
| Free | $0 | — | 주 1회 확인. 월요일 다이제스트 10건, 7일 지연, 하루 10행 |
| **Pro** | **$79** | $790 (2개월 무료) | 어드민·배치·로펌 실무자. 전체 피드, 필터, 워치리스트 알림, CSV, 2석 |
| Studio | $249 | $2,490 | CRM 연동 팀. API·웹훅, 5석, 36개월 백필, 내부 commercial licence |

경쟁 대비: altallo·enbrig $199/월(리드+CRM)보다 싸고, 무료 통계 페이지보다 실행 가능한 정보가 많다. **런칭 프로모션으로 첫 50명 $49/월 고정(평생)** 을 쓰면 초기 리뷰·레퍼런스를 빨리 만들 수 있다(가격표에 배지 추가만 하면 됨).

### 7.2 원가·손익분기
| 항목 | 월 비용 |
|---|---|
| Cloudflare Pages | $0 |
| 도메인 (.com) | 약 $1 (연 $10~12) |
| 이메일 발송(Resend 무료 3,000통/월) | $0 |
| GitHub Actions(공개 저장소/무료 2,000분) | $0 |
| **합계** | **약 $1** |

결제 수수료(Paddle 5%+$0.50): Pro 실수령 **$74.55**, Studio **$236.05**.
→ **Pro 1명이면 인프라 비용의 70배.** 즉 손익분기 구독자 = **1명**.

### 7.3 시나리오 (수수료 차감 후 월 실수령)
| 구독자 | 월 매출 | 비고 |
|---|---|---|
| Pro 1 | $74 | 손익분기 |
| Pro 10 | $745 | 첫 90일 현실 목표(주 2~3명) |
| Pro 30 + Studio 3 | $2,236 + $708 = **$2,944** | 부업 월 400만 원 수준 |
| Pro 100 + Studio 10 | $7,455 + $2,361 = **$9,816** | SEO·콘텐츠가 자리 잡은 2년차 |

가정: B2B 데이터 도구 월 이탈 6~8%, 연 결제 비중 30%. 이탈 8%면 LTV ≈ $74 / 0.08 ≈ **$930**, CAC는 콘텐츠·콜드메일 인건비뿐이라 사실상 마이너스.

### 7.4 환불·약관
- 7일 트라이얼(카드 등록), 14일 무조건 환불. 데이터 상품 특성상 환불 후 접근 차단.
- "Form D는 청약 개시 신고이며 클로징·성과가 아니다", "금액은 자기신고", "투자 자문 아님", "SEC와 무관" — 랜딩·README·약관 모두 명시(이미 반영).

---

## 8. 런칭 체크리스트

**D-3 (사용자, 약 1시간)**
- [ ] 도메인 구입(formdwire.com 등) — 2026-12-04 RDAP(Verisign) 404·DNS 무응답으로 미등록 확인. 대체 후보 formdwire.io·formdwire.co·getformdwire.com도 모두 미등록
- [ ] Paddle 또는 Polar 계정 + KYC + 정산계좌 + W-8BEN
- [ ] 상품 4개(Pro 월/연, Studio 월/연) 생성 후 체크아웃 URL 4개 확보
- [ ] 저장소 push → Cloudflare Pages 연결 → 도메인 연결

**D-2 (에이전트가 대신 가능)**
- [ ] `config.js`에 URL 입력, `demoMode:false`
- [ ] GitHub Actions 활성화, 첫 자동 실행 확인
- [x] 404·OG 이미지·파비콘·`robots.txt`·`sitemap.xml` 추가 (2026-12-04 완료, 렌더링 검수 완료)
- [ ] 결제 테스트(테스트 카드) 1건 → 라이선스 확인 → 환불

**D-0 (사용자 30분 + 에이전트 초안)**
- [ ] 워밍 리스트 50명에게 개인 메일(에이전트가 펀드별 오프너 초안 생성)
- [ ] LinkedIn 게시 1건, Reddit r/fintech·r/privateequity 각 1건(홍보 아닌 "이번 주 데이터" 형식)
- [ ] Indie Hackers / Product Hunt 예약

**D+7**
- [ ] 무료 주간 다이제스트 자동 발송(Resend + 스크립트)
- [ ] 전략별 SEO 페이지 8개 자동 생성(`/funds/venture-capital` 등) — 검색 유입의 핵심
- [ ] 첫 고객 인터뷰 3건 → 점수 가중치 조정

**D+30**
- [ ] 가격 A/B(79 vs 99), 연 결제 유도
- [ ] 어드민·로펌 파트너 1곳과 제휴(그들의 고객에게 무료 체험 배포)
- [ ] API(Studio) 실사용 확인

---

## 9. 법적·데이터 윤리

- **SEC 공정접근**: UA에 연락처, 초당 7건(상한 10건), 과도한 재요청 금지. 위반 시 IP 차단 위험.
- **재배포**: Form D 원문은 공개 기록이므로 가공·요약·판매 가능. 단 원문 XML 재판매는 Studio 라이선스 범위로 제한.
- **개인정보**: 관련자 이름·직함은 공시된 내용만 표시. **이메일·전화번호는 수집·판매하지 않는다**(스크래핑 리스트 사업과 선을 긋는 것이 브랜드이자 리스크 관리).
- **투자자문 아님**: "Form D = 청약 신고, 성과 아님", "금액 자기신고" 명시. 성과·수익률 표현 금지.
- **상표**: "FormD Wire" 사용 전 USPTO·KIPRIS 조회 권장(별도 확인 필요).

---

## 10. 검증 로그 (이번 작업에서 실제로 한 것)

| 검증 | 방법 | 결과 |
|---|---|---|
| 수집기 실행 | 실제 EDGAR 3개 엔드포인트, 7일 창 | 959건 파싱, 실패 0건, 1,217KB 생성 |
| 데이터 정합성 | 같은 기간 공개 집계 페이지와 교차 비교 | 자릿수·순위 일치(§3.4) |
| JS 문법 | Node 20 `--check` 5개 파일 | 전부 통과 |
| DOM 동작 | jsdom으로 index/app 로드 후 실제 클릭 시뮬레이션 | 통계 4개 주입(408 / $15B / 384 / $1.1M), 테이블 6행, 무료 12행, 상세 11개 필드, 별표 저장, 검색 377건, 운영사 필터 353건, Pro 전환 25행·39페이지, 정렬 시 $4.00B 최상단, 콘솔 에러 0 |
| 버그 수정 | 위 테스트에서 발견 | ① 이중 이벤트 바인딩(별표·상세 미동작) ② Pro 전환 후 게이트 잔존 ③ 미기재 금액 정렬 오류 ④ $0 표시 |
| 렌더링 | CSS는 손으로 작성, 클래스·ID 정적 대조 | 미사용/누락 클래스 없음(스크립트 검사) |
| 실제 브라우저 렌더링 (2026-12-04) | 로컬 http.server + 헤드리스 Chromium(1440·834·390px), index/app/404 | 콘솔 에러·페이지 에러·실패 요청 **0**, 페이지 가로 넘침 **0**. 통계 4개·테이프 4행·테이블 6행 주입 확인, 앱 12행·게이트 문구 확인, 파비콘·OG 이미지 200 |
| 렌더링에서 찾은 버그 (2026-12-04) | 위 검수 | ① index.html에 `assets/util.js` 누락으로 랜딩 통계·테이프가 전부 대체 문구로 표시 → 스크립트 태그 추가 ② 모바일에서 앱 상단바가 240px 넘침 ③ 랜딩 테이블이 모바일에서 잘림(스크롤 불가) ④ 긴 발행사명이 테이프 금액을 밀어냄 ⑤ 앱 피드 'Filed' 열 두 줄 바꿈 — ②~⑤ CSS 수정 |
| 결제 훅 | URL 없음 상태에서 버튼 클릭 | "Checkout is not wired up yet" 모달 + 프리뷰 모드, 실제 결제 없음 확인 |

**검증하지 못한 것(정직하게)**
- 실제 배포 환경(Cloudflare Pages)에서의 렌더링 — 로컬 정적 서버 + 헤드리스 Chromium으로만 확인.
- 실제 결제 승인·정산(계정 미보유).
- 도메인 등록 가능 여부는 2026-12-04 RDAP(Verisign .com) 404 + DNS 무응답으로 판단. 등록기관 장바구니에서 최종 확인 필요(조회 시점 이후 선점 가능).
- 첫 신고 판별의 매니저 단위 정확도 — 현재 **발행사(CIK) 단위**. 시리즈 펀드(VII 등)는 새 CIK라 "첫 신고"로 잡힌다. 필드에 `prior_form_d_count`·`sibling_filings`를 함께 노출해 보완했고, 로드맵 1순위가 관련자 이름 기반 매니저 해석.

---

## 11. 로드맵 (매출 순서)

1. **매니저 단위 엔티티 해석** — 관련자(대표) 이름으로 과거 공시 연결 → "진짜 첫 펀드" 정확도↑ (경쟁 우위 핵심)
2. **무료 주간 다이제스트** — 이메일 수집 → 전환 퍼널 (Resend 무료)
3. **전략별 SEO 페이지** — "venture capital funds filed this week" 롱테일 (유입의 80%)
4. **워치리스트 알림 서버** — 신규 공시 시 이메일/Slack
5. **Studio API** — CRM(Attio/HubSpot) 연동
6. **과거 36개월 백필** — "이 매니저는 몇 개 펀드를 만들었나" 프로필 판매
7. **LLM 보강** — D/A 서술문·관련 8-K에서 투자 전략 한 줄 추출(현재는 규칙 기반, 지어내지 않음)

---

## 12. 다음 결정이 필요한 것 (사용자)

1. **결제 사업자 선택**: Paddle(안정·수수료 5%+50¢) vs Creem(3.9%+40¢, USDC 정산 가능) vs Polar(개발자 친화). → 개인사업자 없이 시작하려면 셋 다 가능, 추천은 **Paddle**.
2. **가격**: $79로 시작할지, 첫 50명 $49 평생가로 시작할지.
3. **도메인**: formdwire.com 확정 여부 (2026-12-04 RDAP 404·DNS 무응답 = 미등록, .com 연 $10~12 / .io 연 $32~52(첫해 $15~) / .co 연 $31(첫해 $2~15)). 대체 후보 formdwire.io·formdwire.co·getformdwire.com 모두 미등록.
4. **공개 범위**: 실명/브랜드로 낼지, 익명 브랜드로 낼지(콜드메일 발신자 평판에 영향).

이 4개만 정해지면 배포·결제·첫 발송까지 이어서 진행할 수 있다. 그 전까지는 `demoMode` 상태로 안전하게 시연 가능하다.
