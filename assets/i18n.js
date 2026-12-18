/* ==========================================================================
   FormD Wire — English (default) / Korean language switcher.
   Static page text: English lives in the HTML, Korean lives in i18n-ko.js
   (window.FDW_STATIC_KO) keyed by data-i18n attributes.
   Dynamic JS text: DYN below holds both English and Korean strings.
   ========================================================================== */
(function () {
  const KEY = "fdw:lang";
  const STATIC_KO = window.FDW_STATIC_KO || {};

  const DYN = {
    en: {
      // landing.js
      "landing.heroUpdated": "Last {days} days · {start} – {end}",
      "landing.firstSuffix": " · first-time",
      "landing.statFundsSub": "{op} operating companies + {am} amendments",
      "landing.badgeFirst": "First-time",
      "landing.badge506c": "506(c) open",
      "landing.badgeTierTitle": "Opportunity score tier {tier}",
      "landing.tapeCount": "{n} filings in window · {pooled} new funds · {gen} open to general solicitation",
      "landing.caption": "Pulled from the same feed the app runs on. Generated {time}. Amounts are as filed and self-reported; “—” means the manager left the amount blank.",
      "landing.fallback": "Live data could not be loaded. Serve this folder over http (for example <code>python3 -m http.server</code>) or open the deployed site, then reload.",
      "radar.status": "<strong>Auto-refresh status:</strong> last data refresh {time} · window {start} – {end} · {records} filings · {failures} failures · Source: SEC EDGAR · Schedule: every weekday 06:30 ET · Next monthly ranking: first trading day of January 2027 · Monthly radar: rules active, Pro watchlist ready.",
      // billing.js
      "billing.notice": "Notice",
      "billing.close": "Close",
      "billing.checkoutTitle": "Checkout isn't connected yet",
      "billing.checkoutBody": "<p>This demo build has no live payment link connected, so nothing can be charged by accident. You selected <strong>{plan} · ${price}{period}</strong>.</p><p>To turn this button into a real global USD checkout:</p><ol><li>Create the product at Paddle (recommended), Polar, Creem or Stripe Payment Links.</li><li>Copy its hosted checkout URL.</li><li>Paste it into <code>assets/config.js</code> under <code>plans.{planId}.checkout.{billingPeriod}</code>.</li></ol><p>Global USD billing requires a merchant-of-record account (KYC review). Until then you can open a Pro preview in this browser only — no payment is taken.</p>",
      "billing.previewBtn": "Preview the Pro view",
      "billing.closeBtn": "Close",
      "billing.previewOn": "Preview mode on — the Pro view is unlocked in this browser only.",
      "billing.period.monthly": "/mo",
      "billing.period.annual": "/yr",
      "billing.note.monthly": "Billed monthly, cancel anytime",
      "billing.note.annual": "Billed yearly — ${list} list, you save ${save}",
      // app.js
      "app.errorLoad": "Could not load data/data.json ({msg}).<br>Serve this folder over http (<code>python3 -m http.server 8000</code>) or run the collector (<code>python3 scripts/collect_formd.py</code>).",
      "app.chipWindow": "{start} – {end} · {n} filings",
      "app.state.all": "All states",
      "app.stateOption": "{code} ({n})",
      "app.planPro": "Pro plan",
      "app.planStudio": "Studio plan",
      "app.planFree": "Free tier",
      "app.footNote": "Source: U.S. SEC EDGAR Form D filings · window {start} – {end} · generated {time} · Form D is a notice of a private offering, not a performance record. Amounts are self-reported. Not investment advice.",
      "app.banner": "<div class=\"banner\"><strong>Preview mode</strong>&nbsp;— the full Pro view is unlocked in this browser only; no payment was taken.<button class=\"btn ghost tiny\" type=\"button\" id=\"stop-preview\">Turn off</button></div>",
      "app.bannerOff": "Turn off",
      "app.kpi.funds": "Funds",
      "app.kpi.fundsSub": "of {n} filings in view",
      "app.kpi.capital": "Stated capital",
      "app.kpi.capitalSub": "Sum of offering amounts",
      "app.kpi.first": "First-time",
      "app.kpi.firstSub": "No prior Form D",
      "app.kpi.general": "506(c)",
      "app.kpi.generalSub": "Openly marketing",
      "app.kpi.tierA": "Tier A",
      "app.kpi.tierASub": "Score 65+",
      "app.trendTitle": "{date} · {n} filings",
      "app.trendNote": "{avg} filings/day avg",
      "app.mixEmpty": "No funds match these filters.",
      "app.badge.first": "First-time",
      "app.badge.506c": "506(c) open",
      "app.badge.marketer": "Marketer",
      "app.badge.pending": "Pre-first-sale",
      "app.resultCount": "{n} filings match",
      "app.sortNote": "sorted by {label} {arrow}",
      "app.sort.name": "Issuer",
      "app.sort.strategy": "Sector",
      "app.sort.filed": "Filed",
      "app.sort.offering": "Offering",
      "app.sort.sold": "Sold",
      "app.sort.score": "Score",
      "app.empty": "Nothing matches. Try clearing a filter.",
      "app.starAria": "Save to watchlist",
      "app.gate.title": "{n} more filings match",
      "app.gate.p": "The free tier shows the 12 most recent rows. Pro opens the entire window, the filters above, watchlist alerts and CSV export.",
      "app.gate.cta": "Start 7-day trial — ${price}/mo",
      "app.gate.preview": "Preview the Pro view",
      "app.gate.compare": "Compare plans",
      "app.gate.previewOn": "Preview mode on — the full feed is unlocked in this browser only.",
      "app.pager.info": "{a}–{b} of {n} · page {p} / {pages}",
      "app.pager.prev": "← Prev",
      "app.pager.next": "Next →",
      "app.pager.showing": "Showing all {n}",
      "app.detail.summaryH": "What the filing says",
      "app.detail.personsH": "People on the filing",
      "app.detail.noPersons": "No related persons reported.",
      "app.detail.scoreH": "Opportunity score {score} / 100 · tier {tier}",
      "app.detail.scoreNote": "Transparent additive formula; amendments subtract. A ≥ 65, B ≥ 45.",
      "app.score.size1": "$100M+ target",
      "app.score.size2": "$25M+ target",
      "app.score.size3": "$5M+ target",
      "app.score.size4": "Smaller target",
      "app.score.first": "First-time issuer",
      "app.score.noPrior": "No prior filing",
      "app.score.repeat": "Repeat filer",
      "app.score.506c": "506(c) public marketing",
      "app.score.pending": "No sale yet",
      "app.score.marketer": "External marketer",
      "app.score.amendment": "Amendment",
      "app.summary.pooled": " fund",
      "app.summary.operating": " company",
      "app.summary.target": "Target {amt}",
      "app.summary.noTarget": "Target not stated",
      "app.summary.sold": "Sold {amt}",
      "app.summary.first": "First-time manager",
      "app.summary.506c": "506(c) public marketing",
      "app.summary.pending": "Before first sale",
      "app.summary.amendment": "Amendment",
      "app.legend.sold": "Sold {amt} ({pct}%)",
      "app.legend.left": "Remaining {amt}",
      "app.legend.offering": "Offering {amt}",
      "app.kv.filed": "Filed",
      "app.form.new": "New filing (Form D)",
      "app.form.amend": "Amendment (D/A)",
      "app.kv.cik": "Issuer CIK",
      "app.kv.entity": "Entity type",
      "app.kv.inc": "founded {year}",
      "app.kv.jurisdiction": "Jurisdiction",
      "app.kv.industry": "Industry group",
      "app.kv.fundType": "Fund type",
      "app.kv.exemptions": "Exemptions",
      "app.kv.investors": "Investors so far",
      "app.kv.min": "Minimum investment",
      "app.kv.prior": "Prior Form D",
      "app.prior.none": "None on record",
      "app.prior.unit": "",
      "app.prior.last": " (last {date})",
      "app.kv.strategySource": "Strategy basis",
      "app.action.xml": "Original XML ↗",
      "app.action.edgar": "All filings ↗",
      "app.action.copy": "Copy summary",
      "app.copy.title": "[FormD Wire filing summary]",
      "app.copy.issuer": "Issuer",
      "app.copy.sector": "Sector",
      "app.copy.filed": "Filed",
      "app.copy.formNew": " (new filing, Form D)",
      "app.copy.formAmend": " (amendment, D/A)",
      "app.copy.target": "Target offering",
      "app.copy.sold": "Sold so far",
      "app.copy.left": "Remaining",
      "app.copy.first": "First-time manager",
      "app.copy.506c": "506(c) public marketing",
      "app.copy.score": "Opportunity score",
      "app.copy.scoreVal": "{score} ({tier} tier)",
      "app.copy.source": "Source",
      "app.copy.yes": "Yes",
      "app.copy.no": "No",
      "app.toast.copy": "Filing summary copied to clipboard.",
      "app.toast.watchEmpty": "Your watchlist is empty — tap a star to save a filing.",
      "app.copyModal.title": "Copy this summary",
      "app.copyModal.body": "<p>Select and copy the text below.</p>",
      "app.export.title": "CSV export is a Pro feature",
      "app.export.body": "<p>Pro exports the current filtered view — every column the filing reports, plus score and tier — as a CSV you can open in Excel or Google Sheets.</p><p>In this demo you can preview the Pro view and try it without paying.</p>",
      "app.export.btn": "Preview Pro and export",
      "app.export.close": "Close",
      "app.export.on": "Preview mode on — exporting.",
      "app.export.blockedTitle": "Download unavailable here",
      "app.export.blockedBody": "<p>This browser blocked the download. Open the deployed site and try again.</p>",
      "app.export.done": "{n} rows exported.",
      "app.csv.name": "Issuer",
      "app.csv.cik": "CIK",
      "app.csv.strategy": "Sector",
      "app.csv.state": "State",
      "app.csv.city": "City",
      "app.csv.filed": "Filed",
      "app.csv.form": "Form",
      "app.csv.offering": "Offering",
      "app.csv.sold": "Sold",
      "app.csv.remaining": "Remaining",
      "app.csv.investors": "Investors",
      "app.csv.min": "Min investment",
      "app.csv.exemptions": "Exemptions",
      "app.csv.first": "First-time",
      "app.csv.prior": "Prior Form D count",
      "app.csv.tier": "Tier",
      "app.csv.score": "Score",
      "app.csv.principal": "Principal",
      "app.csv.url": "EDGAR URL",
      "app.railSummary": "{n} of {total} filings in the window",
      "app.railSummaryFree": " · free tier shows 12",
      "app.fundTypeNone": "None (operating company)",
      "app.loadingCount": "Loading…"
    },
    ko: {
      "landing.heroUpdated": "최근 {days}일 · {start} – {end}",
      "landing.firstSuffix": " · 첫 공시",
      "landing.statFundsSub": "일반 기업 {op}건 + 정정 공시 {am}건",
      "landing.badgeFirst": "첫 공시",
      "landing.badge506c": "506(c) 공개모집",
      "landing.badgeTierTitle": "기회 점수 {tier}등급",
      "landing.tapeCount": "이 기간 공시 {n}건 · 새 펀드 {pooled}건 · 506(c) 공개 모집 {gen}건",
      "landing.caption": "앱과 같은 데이터에서 가져온 값입니다. 생성 시각 {time}. 금액은 공시에 적힌 자기신고 값이며, ‘—’는 운용사가 금액을 비워 둔 경우입니다.",
      "landing.fallback": "실시간 데이터를 불러오지 못했습니다. 이 폴더를 http 서버로 열거나(예: <code>python3 -m http.server</code>) 배포된 사이트에서 새로고침해 주세요.",
      "radar.status": "<strong>자동 갱신 상태:</strong> 최근 데이터 갱신 {time} · 기간 {start} – {end} · 공시 {records}건 · 오류 {failures}건 · 출처: 미국 SEC EDGAR · 일정: 매 평일 06:30 ET · 다음 월간 랭킹: 2027년 1월 첫 거래일 · 월간 레이더: 규칙 작동 중, Pro 관심 목록 준비 완료.",
      "billing.notice": "안내",
      "billing.close": "닫기",
      "billing.checkoutTitle": "아직 결제 연동 전입니다",
      "billing.checkoutBody": "<p>이 시연 버전에는 실제 결제 링크가 연결되어 있지 않아, 실수로 금액이 청구되지 않습니다. 선택하신 요금제는 <strong>{plan} · ${price}{period}</strong>입니다.</p><p>이 버튼을 실제 글로벌 USD 결제로 바꾸려면:</p><ol><li>Paddle(권장), Polar, Creem 또는 Stripe 결제 페이지에서 상품을 만듭니다.</li><li>호스팅 결제 페이지 URL을 복사합니다.</li><li><code>assets/config.js</code>의 <code>plans.{planId}.checkout.{billingPeriod}</code>에 붙여 넣습니다.</li></ol><p>글로벌 USD 결제를 열려면 판매 대행(MoR) 계정과 KYC 심사가 필요합니다. 그 전까지는 결제 없이 이 브라우저에서만 Pro 화면을 미리 열어 볼 수 있습니다.</p>",
      "billing.previewBtn": "Pro 화면 미리보기",
      "billing.closeBtn": "닫기",
      "billing.previewOn": "미리보기 모드가 켜졌습니다 — 이 브라우저에서만 Pro 화면이 열립니다.",
      "billing.period.monthly": "/월",
      "billing.period.annual": "/년",
      "billing.note.monthly": "월 결제, 언제든 해지",
      "billing.note.annual": "연 결제 — 정가 ${list} 대비 ${save} 절약",
      "app.errorLoad": "data/data.json을 불러오지 못했습니다 ({msg}).<br>이 폴더를 http 서버로 열거나(<code>python3 -m http.server 8000</code>) 수집 스크립트(<code>python3 scripts/collect_formd.py</code>)를 실행해 주세요.",
      "app.chipWindow": "{start} – {end} · {n}건 공시",
      "app.state.all": "모든 주",
      "app.stateOption": "{code} ({n}건)",
      "app.planPro": "Pro 요금제",
      "app.planStudio": "Studio 요금제",
      "app.planFree": "무료 요금제",
      "app.footNote": "출처: 미국 SEC EDGAR Form D 공시 · 기간 {start} – {end} · 생성 {time} · Form D는 사적 모집 공시일 뿐 수익률 기록이 아니며, 금액은 발행사 자기신고 값입니다. 투자 추천이 아닙니다.",
      "app.banner": "<div class=\"banner\"><strong>미리보기 모드</strong>&nbsp;— 이 브라우저에서만 Pro 화면이 열려 있으며, 결제는 이루어지지 않았습니다.<button class=\"btn ghost tiny\" type=\"button\" id=\"stop-preview\">끄기</button></div>",
      "app.bannerOff": "끄기",
      "app.kpi.funds": "펀드 수",
      "app.kpi.fundsSub": "전체 {n}건 공시 중",
      "app.kpi.capital": "신고된 조달 목표액",
      "app.kpi.capitalSub": "목표 투자금 합계",
      "app.kpi.first": "첫 공시 운용사",
      "app.kpi.firstSub": "이전 Form D 이력 없음",
      "app.kpi.general": "506(c) 공개 모집",
      "app.kpi.generalSub": "외부에 공개적으로 모집",
      "app.kpi.tierA": "A등급",
      "app.kpi.tierASub": "점수 65점 이상",
      "app.trendTitle": "{date} · {n}건 공시",
      "app.trendNote": "{avg}건/일 평균",
      "app.mixEmpty": "이 필터에 맞는 펀드가 없습니다.",
      "app.badge.first": "첫 공시",
      "app.badge.506c": "506(c) 공개모집",
      "app.badge.marketer": "외부 모집인",
      "app.badge.pending": "첫 판매 전",
      "app.resultCount": "공시 {n}건",
      "app.sortNote": "정렬: {label} {arrow}",
      "app.sort.name": "발행사",
      "app.sort.strategy": "분야",
      "app.sort.filed": "공시일",
      "app.sort.offering": "목표 투자금",
      "app.sort.sold": "이미 모인 금액",
      "app.sort.score": "점수",
      "app.empty": "조건에 맞는 공시가 없습니다. 필터를 하나 지워 보세요.",
      "app.starAria": "관심 목록에 저장",
      "app.gate.title": "공시 {n}건 더 있습니다",
      "app.gate.p": "무료 요금제는 가장 최근 12건만 보여 줍니다. Pro에서는 이 기간의 전체 목록, 위 필터, 관심 목록 알림, CSV 내려받기를 모두 사용할 수 있습니다.",
      "app.gate.cta": "7일 무료 체험 시작 — ${price}/월",
      "app.gate.preview": "Pro 화면 미리보기",
      "app.gate.compare": "요금제 비교",
      "app.gate.previewOn": "미리보기 모드가 켜졌습니다 — 이 브라우저에서만 전체 목록이 열립니다.",
      "app.pager.info": "{a}–{b} / {n}건 · {p} / {pages}페이지",
      "app.pager.prev": "← 이전",
      "app.pager.next": "다음 →",
      "app.pager.showing": "전체 {n}건 표시 중",
      "app.detail.summaryH": "공시 내용 요약",
      "app.detail.personsH": "공시에 오른 사람들",
      "app.detail.noPersons": "공시에 기재된 관련자가 없습니다.",
      "app.detail.scoreH": "기회 점수 {score} / 100 · {tier}등급",
      "app.detail.scoreNote": "공개된 합산 공식이며 정정 공시는 감점됩니다. A 65점 이상, B 45점 이상.",
      "app.score.size1": "$100M 이상 목표",
      "app.score.size2": "$25M 이상 목표",
      "app.score.size3": "$5M 이상 목표",
      "app.score.size4": "소규모 목표",
      "app.score.first": "첫 공시 운용사",
      "app.score.noPrior": "이전 공시 없음",
      "app.score.repeat": "재공시 운용사",
      "app.score.506c": "506(c) 공개 모집",
      "app.score.pending": "아직 첫 판매 전",
      "app.score.marketer": "외부 모집인 사용",
      "app.score.amendment": "정정 공시",
      "app.summary.pooled": " 펀드",
      "app.summary.operating": " 분야 기업",
      "app.summary.target": "목표 투자금 {amt}",
      "app.summary.noTarget": "목표 투자금 미기재",
      "app.summary.sold": "이미 모인 금액 {amt}",
      "app.summary.first": "첫 공시 운용사",
      "app.summary.506c": "506(c) 공개 모집",
      "app.summary.pending": "아직 첫 판매 전",
      "app.summary.amendment": "정정 공시",
      "app.legend.sold": "이미 모인 금액 {amt} ({pct}%)",
      "app.legend.left": "남은 여력 {amt}",
      "app.legend.offering": "목표 투자금 {amt}",
      "app.kv.filed": "공시일",
      "app.form.new": "신규 공시(Form D)",
      "app.form.amend": "정정 공시(D/A)",
      "app.kv.cik": "발행사 고유번호(CIK)",
      "app.kv.entity": "법인 형태",
      "app.kv.inc": "설립 {year}년",
      "app.kv.jurisdiction": "등록지",
      "app.kv.industry": "산업 분류",
      "app.kv.fundType": "펀드 유형",
      "app.kv.exemptions": "모집 방식·예외 조항",
      "app.kv.investors": "지금까지 투자자 수",
      "app.kv.min": "최소 투자금",
      "app.kv.prior": "과거 Form D 공시",
      "app.prior.none": "없음(첫 공시)",
      "app.prior.unit": "건",
      "app.prior.last": " (최근 {date})",
      "app.kv.strategySource": "분야 분류 기준",
      "app.action.xml": "원문 XML 보기 ↗",
      "app.action.edgar": "전체 공시 보기 ↗",
      "app.action.copy": "공시 요약 복사",
      "app.copy.title": "[FormD Wire 공시 요약]",
      "app.copy.issuer": "발행사",
      "app.copy.sector": "분야",
      "app.copy.filed": "공시일",
      "app.copy.formNew": " (신규 공시 Form D)",
      "app.copy.formAmend": " (정정 공시 D/A)",
      "app.copy.target": "목표 투자금",
      "app.copy.sold": "이미 모인 금액",
      "app.copy.left": "남은 투자 여력",
      "app.copy.first": "첫 공시 운용사",
      "app.copy.506c": "506(c) 공개 모집",
      "app.copy.score": "기회 점수",
      "app.copy.scoreVal": "{score}점 ({tier}등급)",
      "app.copy.source": "원문",
      "app.copy.yes": "예",
      "app.copy.no": "아니오",
      "app.toast.copy": "공시 요약이 클립보드에 복사되었습니다.",
      "app.toast.watchEmpty": "관심 목록이 비어 있습니다 — 별표를 눌러 공시를 저장해 보세요.",
      "app.copyModal.title": "아래 내용을 복사하세요",
      "app.copyModal.body": "<p>선택한 뒤 복사해 주세요.</p>",
      "app.export.title": "CSV 내려받기는 Pro 기능입니다",
      "app.export.body": "<p>Pro에서는 지금 보고 있는 필터 결과를 공시의 모든 항목, 점수와 등급까지 포함해 CSV 파일로 내려받을 수 있습니다. 엑셀이나 구글 스프레드시트에서 바로 열 수 있습니다.</p><p>이 시연 버전에서는 결제 없이 Pro 화면을 미리 열어 기능을 시험해 볼 수 있습니다.</p>",
      "app.export.btn": "Pro 미리보기 후 내려받기",
      "app.export.close": "닫기",
      "app.export.on": "미리보기 모드가 켜졌습니다 — 내보내는 중.",
      "app.export.blockedTitle": "내려받기를 할 수 없습니다",
      "app.export.blockedBody": "<p>이 브라우저에서 다운로드가 막혔습니다. 배포된 사이트에서 다시 시도해 주세요.</p>",
      "app.export.done": "{n}건을 내려받았습니다.",
      "app.csv.name": "발행사",
      "app.csv.cik": "CIK",
      "app.csv.strategy": "분야",
      "app.csv.state": "주",
      "app.csv.city": "도시",
      "app.csv.filed": "공시일",
      "app.csv.form": "공시 유형",
      "app.csv.offering": "목표 투자금",
      "app.csv.sold": "이미 모인 금액",
      "app.csv.remaining": "남은 금액",
      "app.csv.investors": "투자자 수",
      "app.csv.min": "최소 투자금",
      "app.csv.exemptions": "예외 조항",
      "app.csv.first": "첫 공시",
      "app.csv.prior": "과거 공시 건수",
      "app.csv.tier": "등급",
      "app.csv.score": "점수",
      "app.csv.principal": "대표자",
      "app.csv.url": "원문 링크",
      "app.railSummary": "{n} / 전체 {total}건 공시",
      "app.railSummaryFree": " · 무료 요금제는 12건까지",
      "app.fundTypeNone": "해당 없음(일반 기업)",
      "app.loadingCount": "불러오는 중…"
    }
  };

  function getLang() {
    try { return localStorage.getItem(KEY) === "ko" ? "ko" : "en"; } catch (e) { return "en"; }
  }

  function t(key, vars) {
    const lang = getLang();
    let s = (DYN[lang] && DYN[lang][key] !== undefined) ? DYN[lang][key] : DYN.en[key];
    if (s === undefined) s = key;
    if (vars) {
      Object.keys(vars).forEach((k) => {
        s = s.split("{" + k + "}").join(String(vars[k]));
      });
    }
    return s;
  }

  function apply() {
    const lang = getLang();
    document.documentElement.setAttribute("lang", lang === "ko" ? "ko" : "en");
    document.documentElement.setAttribute("data-lang", lang);
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      const attr = el.getAttribute("data-i18n-attr");
      if (attr) {
        if (el.dataset.enAttr === undefined || el.dataset.i18nCapturedAttr !== attr) {
          el.dataset.enAttr = el.getAttribute(attr) || "";
          el.dataset.i18nCapturedAttr = attr;
        }
        const val = (lang === "ko" && STATIC_KO[key] !== undefined) ? STATIC_KO[key] : el.dataset.enAttr;
        el.setAttribute(attr, val);
      } else {
        if (el.dataset.enHtml === undefined) el.dataset.enHtml = el.innerHTML;
        const ko = STATIC_KO[key];
        el.innerHTML = (lang === "ko" && ko !== undefined) ? ko : el.dataset.enHtml;
      }
    });
    document.querySelectorAll("[data-lang-opt]").forEach((el) => {
      el.classList.toggle("active", el.getAttribute("data-lang-opt") === lang);
    });
  }

  function setLang(lang) {
    lang = lang === "ko" ? "ko" : "en";
    try { localStorage.setItem(KEY, lang); } catch (e) {}
    apply();
    document.dispatchEvent(new CustomEvent("fdw:lang", { detail: { lang: lang } }));
  }

  function bind() {
    document.querySelectorAll("[data-lang-toggle]").forEach((btn) => {
      if (btn.dataset.langBound) return;
      btn.dataset.langBound = "1";
      btn.addEventListener("click", () => setLang(getLang() === "ko" ? "en" : "ko"));
    });
  }

  window.FDWI18n = { getLang, setLang, t, apply };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => { apply(); bind(); });
  } else {
    apply();
    bind();
  }
})();
