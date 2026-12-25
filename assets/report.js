/* FormD Wire — fact-based market data snapshot renderer (EN default / KO toggle).
   Fetches data/market-report.json and renders the U.S. + Korea market data snapshot:
   index closes, sector moves, largest price moves, policy notes, calendar, PE/VC deal data and sources.
   Every text field in the JSON carries en and ko; the renderer re-runs on fdw:lang. */
(function () {
  const U = window.FDWUtil;
  const I = window.FDWI18n;
  let data = null;
  let failed = false;
  // Renewed right-side data modules (2026-12-19): 13F filer tab + live Form D flows.
  const modState = { filer: "blackrock", flows: null, flowsFailed: false, flowsStarted: false };

  const UI = {
    en: {
      takeaways: "The 8 things that mattered today",
      usTitle: "U.S. market data",
      krTitle: "Korea market data",
      dashboard: "Index & market dashboard",
      otherAssets: "Rates, FX, commodities & crypto (closes)",
      asset: "Asset", close: "Close", change: "Change", note: "Note",
      breadth: "Breadth & sectors",
      sectorsChart: "S&P 500 sectors — average constituent return, Dec 24",
      leaders: "Largest price gainers — session data", decliners: "Largest price declines — session data", afterHours: "After-hours price moves",
      ticker: "Ticker", company: "Company", price: "Price", what: "Reported reason",
      calendar: "Next 48 hours & key dates",
      when: "When (KST)", event: "Event", whyMatters: "Context",
      pe: "Private equity deals — Dec 24", deal: "Deal", size: "Size",
      peMore: "More deal notes",
      krFlows: "Investor flows — Dec 24 (KRX provisional)", krSectors: "KOSPI sector moves — Dec 24",
      krLeaders: "Korea — largest price moves", krDrivers: "Korea session notes",
      credit: "Private credit — liquidity data",
      vc: "Venture capital rounds — Dec 24", round: "Round", valuation: "Valuation", investorsCol: "Investors", whatItDoes: "What it does",
      sources: "Sources for today's snapshot",
      loaded: "Updated",
      error: "Could not load data/market-report.json. Open the deployed site or serve this folder over http and reload.",
      updatedPrefix: "Updated",
      // --- renewed modules (2026-12-19) ---
      "f13.empty": "No SEC 13F data in this snapshot.",
      "f13.tabsAria": "Choose a filer",
      "f13.h.company": "Company",
      "f13.h.shares": "Shares (Sep 30)",
      "f13.h.value": "Value (Sep 30)",
      "f13.h.qoqShares": "Q2 → Q3 shares",
      "f13.h.qoqValue": "Q2 → Q3 value",
      "f13.h.share": "% of total",
      "f13.k.total": "Total reported value",
      "f13.k.totalSub": "vs {prev} on Jun 30 ({pct})",
      "f13.k.entries": "Reported rows",
      "f13.k.entriesSub": "lines in the 13F information table",
      "f13.k.managers": "Included managers",
      "f13.k.managersSub": "combined in this filing",
      "f13.k.top": "Top {n} concentration",
      "f13.k.topSub": "of total reported value",
      "f13.tblTitle": "Top {n} holdings — Q3 2026 (Sep 30) vs Q2 2026 (Jun 30)",
      "f13.qoqNote": "QoQ change compares the Q3 2026 13F-HR (period Sep 30, 2026) with the Q2 2026 13F-HR (period Jun 30, 2026), as reported. Share counts can also change mechanically from stock splits or reclassifications.",
      "f13.headMeta": "CIK {cik} · filed {filed} · period {period}",
      "f13.filingLink": "SEC 13F-HR filing ↗",
      "f13.infoLink": "Information table XML ↗",
      "f13.sources": "Sources",
      "fo.tableTitle": "Futures & volatility — Dec 24, 2026 close",
      "fo.vixRow": "VIX — Cboe Volatility Index (cash)",
      "fo.h.contract": "Contract",
      "fo.h.settle": "Settlement",
      "fo.h.change": "Change",
      "fo.h.range": "Day range",
      "fo.h.volume": "Volume",
      "fo.h.oi": "Open interest",
      "fo.sources": "Sources",
      "cat.optionsTitle": "Put/Call options flow — Dec 23, 2026",
      "cat.cboeRatios": "Cboe put/call ratios (Dec 23 close)",
      "cat.cboeProducts": "Cboe volume & open interest — Dec 23, 2026",
      "cat.h.product": "Product",
      "cat.h.callVol": "Call volume",
      "cat.h.putVol": "Put volume",
      "cat.h.totalVol": "Total volume",
      "cat.h.callOi": "Call OI",
      "cat.h.putOi": "Put OI",
      "cat.h.totalOi": "Total OI",
      "cat.h.ratio": "P/C ratio",
      "cat.fngTitle": "CNN Fear & Greed — {score} ({rating})",
      "cat.fngPrev": "Prior close {v}",
      "cat.fngWeek": "1 week ago {v}",
      "cat.fngMonth": "1 month ago {v}",
      "cat.fngYear": "1 year ago {v}",
      "cat.h.indicator": "Indicator",
      "cat.h.score": "Score (0–100)",
      "cat.h.rating": "Rating",
      "cat.fngNote": "0 = extreme fear · 100 = extreme greed. Each component is scored by CNN.",
      "cat.sources": "Sources",
      "vc.k.total": "Form D filings in window",
      "vc.k.totalSub": "{new} new · {am} amended",
      "vc.k.capital": "Stated offering (new filings)",
      "vc.k.capitalSub": "vs {prev} prior snapshot ({pct})",
      "vc.k.pooled": "New pooled funds",
      "vc.k.pooledSub": "{cap} · {pct}% of new filings",
      "vc.k.operating": "New operating companies",
      "vc.k.operatingSub": "{cap} · {pct}% of new filings",
      "vc.chip.first": "First-time managers",
      "vc.chip.506c": "506(c) open marketing",
      "vc.chip.median": "Median offering (pooled)",
      "vc.pooledTitle": "Pooled funds vs operating companies — new filings",
      "vc.pooledLbl": "Pooled investment funds",
      "vc.operatingLbl": "Operating companies",
      "vc.pooledCount": "{n} filings · {cap} stated",
      "vc.operatingCount": "{n} filings · {cap} stated",
      "vc.byCount": "by count",
      "vc.byCapital": "by stated capital",
      "vc.sectorTitle": "Sector shift — new pooled funds, this snapshot vs the prior snapshot",
      "vc.industryTitle": "Venture & tech / healthcare — new operating companies by industry group",
      "vc.h.sector": "Sector",
      "vc.h.industry": "Industry group",
      "vc.h.filings": "Filings",
      "vc.h.capital": "Stated capital",
      "vc.h.share": "Share",
      "vc.h.prevCount": "vs prior (filings)",
      "vc.h.prevCap": "vs prior (capital)",
      "vc.trendTitle": "Filings per day (window)",
      "vc.h.date": "Date",
      "vc.h.new": "New",
      "vc.h.amend": "Amended",
      "vc.h.total": "Total",
      "vc.h.newCap": "New stated capital",
      "vc.topTitle": "Largest new offerings this week",
      "vc.h.issuer": "Issuer",
      "vc.h.filed": "Filed",
      "vc.h.offering": "Offering",
      "vc.h.sec": "SEC",
      "vc.windowPrev": "Prior snapshot: {a} – {b} · {n} filings · {cap} stated",
      "vc.windowCur": "This snapshot: {a} – {b} · generated {t}",
      "vc.error": "Could not load data/data.json. Open the deployed site or serve this folder over http and reload.",
      "vc.sourceNote": "Computed from data/data.json in your browser. Amounts are self-reported offering targets as filed; Form D is a notice of a private offering, not a closing or a performance record. Not investment advice.",
      "vc.sources": "Sources"
    },
    ko: {
      takeaways: "오늘 꼭 봐야 할 8가지",
      usTitle: "미국 시장 데이터",
      krTitle: "한국 시장 데이터",
      dashboard: "지수·시장 대시보드",
      otherAssets: "금리·환율·원자재·가상자산 (종가)",
      asset: "자산", close: "종가", change: "변동", note: "메모",
      breadth: "상승 폭과 업종",
      sectorsChart: "S&P 500 업종 — 구성종목 평균 수익률(12월 24일)",
      leaders: "가격 상승 폭 상위 종목 — 정규장 데이터", decliners: "가격 하락 폭 상위 종목 — 정규장 데이터", afterHours: "시간외 가격 변동",
      ticker: "종목", company: "회사", price: "가격", what: "보도된 사유",
      calendar: "앞으로 48시간·주요 일정",
      when: "시점(KST)", event: "이벤트", whyMatters: "배경",
      pe: "사모펀드(PE) 딜 — 12월 24일", deal: "딜", size: "규모",
      peMore: "추가 딜 메모",
      krFlows: "투자자별 수급 — 12월 24일(거래소 잠정)", krSectors: "코스피 업종 등락 — 12월 24일",
      krLeaders: "한국 — 가격 변동 상위 종목", krDrivers: "한국 장 데이터 노트",
      credit: "사모크레딧 — 유동성 데이터",
      vc: "벤처캐피털(VC) 라운드 — 12월 24일", round: "라운드", valuation: "기업가치", investorsCol: "투자자", whatItDoes: "하는 일",
      sources: "오늘의 스냅샷 출처",
      loaded: "갱신",
      error: "data/market-report.json을 불러오지 못했습니다. 배포된 사이트에서 열거나 이 폴더를 http 서버로 열고 새로고침해 주세요.",
      updatedPrefix: "갱신",
      "f13.empty": "이 스냅샷에 SEC 13F 데이터가 없습니다.",
      "f13.tabsAria": "공시 기관 선택",
      "f13.h.company": "종목",
      "f13.h.shares": "보유 주식 수(9/30)",
      "f13.h.value": "보유 가치(9/30)",
      "f13.h.qoqShares": "2분기→3분기 주식 수",
      "f13.h.qoqValue": "2분기→3분기 가치",
      "f13.h.share": "전체 비중",
      "f13.k.total": "총 신고 보유가치",
      "f13.k.totalSub": "6/30 {prev} 대비 ({pct})",
      "f13.k.entries": "신고 항목 수",
      "f13.k.entriesSub": "13F 정보표 행 수",
      "f13.k.managers": "포함 운용사",
      "f13.k.managersSub": "이 공시에 합산된 운용사",
      "f13.k.top": "상위 {n}종목 집중도",
      "f13.k.topSub": "총 신고 가치 대비",
      "f13.tblTitle": "상위 {n}개 보유 — 2026년 3분기(9/30) vs 2분기(6/30)",
      "f13.qoqNote": "직전 분기 변화는 2026년 3분기 13F-HR(기준일 2026-09-30)과 2분기 13F-HR(기준일 2026-06-30)을 공시값 그대로 비교했습니다. 주식 수는 주식분할·재분류 같은 기계적 변동도 포함할 수 있습니다.",
      "f13.headMeta": "CIK {cik} · 공시일 {filed} · 기준일 {period}",
      "f13.filingLink": "SEC 13F-HR 원문 공시 ↗",
      "f13.infoLink": "정보표 XML ↗",
      "f13.sources": "출처",
      "fo.tableTitle": "선물·변동성 — 2026-12-24 마감",
      "fo.vixRow": "VIX — CBOE 변동성지수(현물)",
      "fo.h.contract": "계약",
      "fo.h.settle": "정산가",
      "fo.h.change": "변동",
      "fo.h.range": "당일 범위",
      "fo.h.volume": "거래량",
      "fo.h.oi": "미결제약정",
      "fo.sources": "출처",
      "cat.optionsTitle": "풋/콜 옵션 수급 — 2026-12-23",
      "cat.cboeRatios": "Cboe 풋/콜 비율(12월 23일 종가)",
      "cat.cboeProducts": "Cboe 거래량·미결제약정 — 2026-12-23",
      "cat.h.product": "상품",
      "cat.h.callVol": "콜 거래량",
      "cat.h.putVol": "풋 거래량",
      "cat.h.totalVol": "총 거래량",
      "cat.h.callOi": "콜 미결제",
      "cat.h.putOi": "풋 미결제",
      "cat.h.totalOi": "총 미결제",
      "cat.h.ratio": "풋/콜 비율",
      "cat.fngTitle": "CNN 공포탐욕지수 — {score} ({rating})",
      "cat.fngPrev": "직전 종가 {v}",
      "cat.fngWeek": "1주 전 {v}",
      "cat.fngMonth": "1개월 전 {v}",
      "cat.fngYear": "1년 전 {v}",
      "cat.h.indicator": "지표",
      "cat.h.score": "점수(0–100)",
      "cat.h.rating": "구분",
      "cat.fngNote": "0 = 극단적 공포 · 100 = 극단적 탐욕. 각 세부 지표는 CNN이 계산합니다.",
      "cat.sources": "출처",
      "vc.k.total": "기간 내 Form D 공시",
      "vc.k.totalSub": "신규 {new}건 · 정정 {am}건",
      "vc.k.capital": "신고 조달 목표액(신규)",
      "vc.k.capitalSub": "직전 스냅샷 {prev} 대비 ({pct})",
      "vc.k.pooled": "신규 펀드",
      "vc.k.pooledSub": "{cap} · 신규 공시의 {pct}%",
      "vc.k.operating": "신규 일반 기업",
      "vc.k.operatingSub": "{cap} · 신규 공시의 {pct}%",
      "vc.chip.first": "첫 공시 운용사",
      "vc.chip.506c": "506(c) 공개 모집",
      "vc.chip.median": "조달 규모 중앙값(펀드)",
      "vc.pooledTitle": "펀드 vs 일반 기업 — 신규 공시",
      "vc.pooledLbl": "펀드(간접투자)",
      "vc.operatingLbl": "일반 기업",
      "vc.pooledCount": "{n}건 · 신고 {cap}",
      "vc.operatingCount": "{n}건 · 신고 {cap}",
      "vc.byCount": "건수 기준",
      "vc.byCapital": "신고 자본 기준",
      "vc.sectorTitle": "분야별 변동 — 신규 펀드, 이번 스냅샷 vs 직전 스냅샷",
      "vc.industryTitle": "벤처·테크 / 헬스케어 — 신규 일반 기업의 산업 분류",
      "vc.h.sector": "분야",
      "vc.h.industry": "산업 분류",
      "vc.h.filings": "공시 수",
      "vc.h.capital": "신고 조달액",
      "vc.h.share": "비중",
      "vc.h.prevCount": "직전 대비(건수)",
      "vc.h.prevCap": "직전 대비(금액)",
      "vc.trendTitle": "일별 공시 건수(기간)",
      "vc.h.date": "날짜",
      "vc.h.new": "신규",
      "vc.h.amend": "정정",
      "vc.h.total": "전체",
      "vc.h.newCap": "신규 신고 조달액",
      "vc.topTitle": "이번 주 최대 신규 조달 공시",
      "vc.h.issuer": "발행사",
      "vc.h.filed": "공시일",
      "vc.h.offering": "조달 목표액",
      "vc.h.sec": "SEC",
      "vc.windowPrev": "직전 스냅샷: {a} – {b} · 공시 {n}건 · 신고 {cap}",
      "vc.windowCur": "이번 스냅샷: {a} – {b} · 생성 {t}",
      "vc.error": "data/data.json을 불러오지 못했습니다. 배포된 사이트에서 열거나 이 폴더를 http 서버로 열고 새로고침해 주세요.",
      "vc.sourceNote": "브라우저에서 data/data.json으로 직접 계산했습니다. 금액은 공시에 적힌 자기신고 목표 조달액이며, Form D는 사적 모집 공시일 뿐 클로징이나 수익률 기록이 아닙니다. 투자 추천이 아닙니다.",
      "vc.sources": "출처"
    }
  };

  function lang() { return I ? I.getLang() : "en"; }
  function ui(k, vars) {
    let s = UI[lang()][k] !== undefined ? UI[lang()][k] : UI.en[k];
    if (s === undefined) s = k;
    if (vars) {
      Object.keys(vars).forEach(function (v) {
        s = s.split("{" + v + "}").join(String(vars[v]));
      });
    }
    return s;
  }
  function L(x) {
    if (x === null || x === undefined) return "";
    if (typeof x === "string") return x;
    const l = lang();
    return x[l] !== undefined ? x[l] : (x.en !== undefined ? x.en : (x.ko || ""));
  }
  function esc(s) { return U.esc(s); }
  function h(s) { return s === null || s === undefined ? "" : String(s); }
  function dirClass(d) { return d === "up" ? "up" : d === "down" ? "down" : "flat"; }
  function chg(text, dir) { return '<span class="chg ' + dirClass(dir) + '">' + esc(L(text)) + "</span>"; }
  function setHTML(id, html) { const e = document.getElementById(id); if (e) e.innerHTML = html; }
  function setText(id, text) { const e = document.getElementById(id); if (e) e.textContent = text; }
  function link(a) { return '<a href="' + esc(a.url) + '" target="_blank" rel="noopener">' + esc(a.label) + "</a>"; }

  function table(head, rows, cls) {
    const right = head.map(function (x) { return x.charAt(0) === ">"; });
    const clean = head.map(function (x) { return x.charAt(0) === ">" ? x.slice(1) : x; });
    return '<div class="table-shell"><div class="table-scroll"><table class="data-table compact ' + (cls || "") + '">' +
      "<thead><tr>" + clean.map(function (x, i) { return "<th" + (right[i] ? ' class="right"' : "") + ">" + esc(x) + "</th>"; }).join("") + "</tr></thead>" +
      "<tbody>" + rows.map(function (r) {
        return "<tr>" + r.map(function (c, i) { return "<td" + (right[i] ? ' class="right"' : "") + ">" + h(c) + "</td>"; }).join("") + "</tr>";
      }).join("") + "</tbody></table></div></div>";
  }

  function svgBars(rows, opts) {
    opts = opts || {};
    const rowH = opts.rowH || 24, labelW = opts.labelW || 168, valW = opts.valW || 74, W = opts.width || 620;
    let max = 1;
    rows.forEach(function (r) { max = Math.max(max, Math.abs(r.value)); });
    const chartW = W - labelW - valW;
    const H = rows.length * rowH + 6;
    let out = '<svg class="hb" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(opts.aria || "") + '" preserveAspectRatio="xMinYMin meet">';
    rows.forEach(function (r, i) {
      const y = i * rowH;
      const bw = Math.max(2, Math.round(Math.abs(r.value) / max * chartW));
      const cls = r.value >= 0 ? "hb-pos" : "hb-neg";
      out += '<text class="hb-label" x="' + (labelW - 8) + '" y="' + (y + 16) + '" text-anchor="end">' + esc(r.label) + "</text>";
      out += '<rect class="' + cls + '" x="' + labelW + '" y="' + (y + 5) + '" width="' + bw + '" height="12" rx="2"></rect>';
      out += '<text class="hb-val" x="' + (labelW + bw + 6) + '" y="' + (y + 16) + '">' + esc(r.text) + "</text>";
    });
    out += "</svg>";
    return out;
  }

  function subhead(title, note) {
    return '<div class="subhead"><h3>' + esc(title) + "</h3>" + (note ? '<span class="sub-note">' + esc(note) + "</span>" : "") + "</div>";
  }

  function indexCard(r) {
    return '<div class="mkt-card">' +
      '<div class="mc-top"><span class="mc-name">' + esc(L(r.name)) + '</span><span class="mc-sym">' + esc(r.symbol) + "</span></div>" +
      '<div class="mc-value">' + esc(r.value) + "</div>" +
      '<div class="mc-change">' + chg(r.change, r.dir) + (r.delta ? ' <span class="mc-delta">' + esc(r.delta) + "</span>" : "") + "</div>" +
      (r.note && L(r.note) ? '<div class="mc-note">' + esc(L(r.note)) + "</div>" : "") +
      "</div>";
  }

  /* ---------------- US ---------------- */
  function renderUS(d) {
    let out = "";
    out += subhead(ui("usTitle"), L(d.meta.session_label) + " · " + d.meta.as_of_kst + " (" + d.meta.as_of_et + ")");

    // takeaways
    out += '<div class="takeaways"><div class="tk-title">' + esc(ui("takeaways")) + "</div><ol>" +
      d.takeaways.map(function (t) { return "<li>" + esc(L(t)) + "</li>"; }).join("") + "</ol></div>";

    // featured index cards
    out += subhead(ui("dashboard"));
    out += '<div class="mkt-grid">' + d.indices.filter(function (r) { return r.featured; }).map(indexCard).join("") + "</div>";

    // other assets table
    const rest = d.indices.filter(function (r) { return !r.featured; });
    out += "<h4 class=\"tbl-title\">" + esc(ui("otherAssets")) + "</h4>";
    out += table([ui("asset"), ">" + ui("close"), ">" + ui("change"), ui("note")], rest.map(function (r) {
      return [
        "<strong>" + esc(L(r.name)) + '</strong><span class="tick">' + esc(r.symbol) + "</span>",
        esc(r.value),
        chg(r.change, r.dir) + (r.delta ? ' <span class="mc-delta">' + esc(r.delta) + "</span>" : ""),
        '<span class="small">' + esc(L(r.note) || "—") + "</span>"
      ];
    }));

    // breadth
    out += subhead(ui("breadth"));
    out += '<ul class="plain-list">' + d.breadth.items.map(function (x) { return "<li>" + esc(L(x)) + "</li>"; }).join("") + "</ul>";
    out += '<div class="chart-box"><div class="chart-title">' + esc(ui("sectorsChart")) + "</div>" +
      svgBars(d.breadth.sectors.map(function (s) { return { label: L(s.name), value: s.pct, text: (s.pct >= 0 ? "+" : "") + s.pct.toFixed(2) + "%" }; }), { labelW: 190, valW: 70, aria: ui("sectorsChart") }) +
      '<div class="chart-note">' + esc(L(d.breadth.sector_note)) + "</div></div>";
    out += table([ui("asset"), ">" + ui("change")], d.breadth.sectors.map(function (s) {
      return ["<strong>" + esc(L(s.name)) + "</strong>", chg((s.pct >= 0 ? "+" : "") + s.pct.toFixed(2) + "%", s.pct >= 0 ? "up" : "down")];
    }));

    // leaders
    out += subhead(ui("leaders"));
    out += table([ui("ticker"), ">" + ui("price"), ">" + ui("change"), ui("what")], d.leaders.map(function (r) {
      return [
        '<strong>' + esc(r.ticker) + '</strong><span class="tick">' + esc(r.name) + "</span>",
        esc(r.price),
        chg(r.change, r.dir),
        '<span class="small">' + esc(L(r.note) || "") + "</span>"
      ];
    }));

    // decliners
    out += subhead(ui("decliners"));
    out += table([ui("ticker"), ">" + ui("price"), ">" + ui("change"), ui("what")], d.decliners.map(function (r) {
      return [
        '<strong>' + esc(r.ticker) + '</strong><span class="tick">' + esc(r.name) + "</span>",
        esc(r.price),
        chg(r.change, r.dir),
        '<span class="small">' + esc(L(r.note) || "—") + "</span>"
      ];
    }));
    if (d.decliners_note) out += '<div class="note-box">' + esc(L(d.decliners_note)) + "</div>";

    // after hours
    out += subhead(ui("afterHours"));
    out += table([ui("ticker"), ">" + ui("price"), ">" + ui("change"), ui("what")], d.after_hours.map(function (r) {
      return [
        '<strong>' + esc(r.ticker) + '</strong><span class="tick">' + esc(r.name) + "</span>",
        esc(L(r.price)),
        chg(r.change, r.dir),
        '<span class="small">' + esc(L(r.note)) + "</span>"
      ];
    }));
    return out;
  }

  /* ---------------- Korea ---------------- */
  function renderKorea(k) {
    let out = "";
    out += subhead(ui("krTitle"), k.as_of + " · KRX");
    out += '<p class="lede">' + esc(L(k.summary)) + "</p>";

    out += table([ui("asset"), ">" + ui("close"), ">" + ui("change"), ui("note")], k.indices.map(function (r) {
      return [
        "<strong>" + esc(L(r.name)) + '</strong><span class="tick">' + esc(r.symbol) + "</span>",
        esc(r.value),
        chg(r.change, r.dir) + (r.delta ? ' <span class="mc-delta">' + esc(r.delta) + "</span>" : ""),
        '<span class="small">' + esc(L(r.note) || "—") + "</span>"
      ];
    }));

    // flows
    out += '<h4 class="tbl-title">' + esc(ui("krFlows")) + "</h4>";
    out += '<div class="flow-cols">' +
      '<div class="flow-card"><div class="fc-title">KOSPI</div>' + k.flows.kospi.map(function (f) {
        return '<div class="fc-row"><span>' + esc(L(f.who)) + '</span><span class="chg ' + dirClass(f.dir) + '">' + esc(f.value) + "</span></div>";
      }).join("") + "</div>" +
      '<div class="flow-card"><div class="fc-title">KOSDAQ</div>' + k.flows.kosdaq.map(function (f) {
        return '<div class="fc-row"><span>' + esc(L(f.who)) + '</span><span class="chg ' + dirClass(f.dir) + '">' + esc(f.value) + "</span></div>";
      }).join("") + "</div>" +
      "</div>";
    out += '<div class="note-box">' + esc(L(k.flows.note)) + "</div>";

    // sector chart
    const all = k.sectors_up.concat(k.sectors_down);
    out += '<div class="chart-box"><div class="chart-title">' + esc(ui("krSectors")) + "</div>" +
      svgBars(all.map(function (s) { return { label: L(s.name), value: s.pct, text: (s.pct >= 0 ? "+" : "") + s.pct.toFixed(2) + "%" }; }), { labelW: 200, valW: 70, aria: ui("krSectors") }) +
      '<div class="chart-note">' + esc(L(k.themes_note)) + "</div></div>";

    // leaders
    out += '<h4 class="tbl-title">' + esc(ui("krLeaders")) + "</h4>";
    out += table([ui("company"), ">" + ui("price"), ">" + ui("change"), ui("what")], k.leaders.map(function (r) {
      return [
        "<strong>" + esc(L(r.name)) + "</strong>",
        esc(r.price),
        chg(r.change, r.dir),
        '<span class="small">' + esc(L(r.note) || "—") + "</span>"
      ];
    }));

    // drivers
    out += '<h4 class="tbl-title">' + esc(ui("krDrivers")) + "</h4>";
    out += '<ul class="plain-list">' + k.drivers.map(function (x) { return "<li>" + esc(L(x)) + "</li>"; }).join("") + "</ul>";
    out += '<div class="src-inline"><span class="src-inline-h">' + esc(ui("sources")) + "</span> " + (k.sources || []).map(link).join(" · ") + "</div>";
    return out;
  }

  /* ---------------- drivers ---------------- */
  function renderDrivers(d) {
    let out = '<div class="driver-grid">';
    d.drivers.forEach(function (dr) {
      out += '<article class="driver-card">' +
        '<div class="dc-tag">' + esc(L(dr.tag)) + "</div>" +
        "<h3>" + esc(L(dr.title)) + "</h3>" +
        '<p class="dc-body">' + esc(L(dr.body)) + "</p>";
      if (dr.table) {
        out += table(dr.table.head.map(function (x, i) { var s = L(x); return i === 0 ? s : ">" + s; }), dr.table.rows.map(function (row) {
          return row.map(function (c, i) { return i === 0 ? "<strong>" + esc(L(c)) + "</strong>" : esc(L(c)); });
        }));
      }
      if (dr.points && dr.points.length) {
        out += '<ul class="dc-points">' + dr.points.map(function (p) { return "<li>" + esc(L(p)) + "</li>"; }).join("") + "</ul>";
      }
      if (dr.links && dr.links.length) {
        out += '<div class="dc-links">' + dr.links.map(link).join(" · ") + "</div>";
      }
      out += "</article>";
    });
    out += "</div>";

    // calendar
    out += subhead(ui("calendar"));
    out += table([ui("when"), ui("event"), ui("whyMatters")], d.calendar.rows.map(function (r) {
      return ["<strong>" + esc(L(r.when)) + "</strong>", esc(L(r.event)), '<span class="small">' + esc(L(r.why)) + "</span>"];
    }));
    return out;
  }

  /* ---------------- institutional deal data ---------------- */
  function renderInstitutional(d) {
    const ins = d.institutional;
    let out = "";

    // PE deals
    out += subhead(ui("pe"), L(ins.pe.lead));
    out += table([ui("deal"), ui("size"), ui("what")], ins.pe.deals.map(function (r) {
      return [
        "<strong>" + esc(L(r.deal)) + "</strong>",
        "<span class=\"num\">" + esc(L(r.size)) + "</span>",
        '<span class="small">' + esc(L(r.note)) + (r.links && r.links.length ? " " + r.links.map(function (a) { return '<a class="mini-link" href="' + esc(a.url) + '" target="_blank" rel="noopener">' + esc(a.label) + " ↗</a>"; }).join(" ") : "") + "</span>"
      ];
    }));
    if (ins.pe.tape_note || ins.pe.sports) {
      out += '<div class="note-box"><strong>' + esc(ui("peMore")) + "</strong>" +
        (ins.pe.tape_note ? "<p>" + esc(L(ins.pe.tape_note)) + "</p>" : "") +
        (ins.pe.sports ? "<p>" + esc(L(ins.pe.sports)) + "</p>" : "") + "</div>";
    }

    // credit
    out += '<div class="note-box warn"><strong>' + esc(ui("credit")) + "</strong><p>" + esc(L(ins.credit.body)) + "</p><ul>" +
      ins.credit.points.map(function (p) { return "<li>" + esc(L(p)) + "</li>"; }).join("") + "</ul>" +
      '<div class="dc-links">' + ins.credit.links.map(link).join(" · ") + "</div></div>";

    // VC rounds
    out += subhead(ui("vc"), L(ins.vc.lead));
    out += table([ui("company"), ui("round"), ">" + ui("valuation"), ui("investorsCol"), ui("whatItDoes")], ins.vc.rounds.map(function (r) {
      return [
        "<strong>" + esc(r.company) + "</strong>",
        esc(L(r.round)),
        "<span class=\"num\">" + esc(L(r.valuation)) + "</span>",
        '<span class="small">' + esc(L(r.investors)) + "</span>",
        '<span class="small">' + esc(L(r.note)) + "</span>"
      ];
    }));
    out += '<div class="note-box">' + esc(L(ins.vc.totals)) + "</div>";
    return out;
  }

  /* ---------------- sources ---------------- */
  function renderSources(d) {
    let out = '<div class="sources-grid">';
    d.sources.forEach(function (g) {
      out += '<div class="sources-group"><h4>' + esc(L(g.group)) + '</h4><ul class="sources-list">' +
        g.links.map(function (a) { return "<li>" + link(a) + "</li>"; }).join("") + "</ul></div>";
    });
    out += "</div>";
    return out;
  }

  /* =====================================================================
     Renewed data modules (2026-12-19) — factual public data only.
     SEC 13F institutional holdings · U.S. futures & options snapshot ·
     VC & PE capital flows (computed live from data/data.json) ·
     market catalysts & put/call options flow.
     Public SEC filings and market statistics only — no recommendations,
     no watchlists, no buy/sell signals (Polar AUP §19).
     ===================================================================== */
  function isKo() { return I ? I.getLang() === "ko" : false; }

  function fmtB(v) {
    if (v === null || v === undefined || Number.isNaN(v)) return "—";
    const a = Math.abs(v);
    const sign = v < 0 ? "−" : "";
    if (a >= 1e12) return sign + "$" + (a / 1e12).toFixed(2) + "T";
    if (a >= 1e11) return sign + "$" + (a / 1e9).toFixed(1) + "B";
    if (a >= 1e9) return sign + "$" + (a / 1e9).toFixed(2) + "B";
    if (a >= 1e6) return sign + "$" + (a / 1e6).toFixed(1) + "M";
    if (a >= 1e3) return sign + "$" + Math.round(a / 1e3) + "K";
    return sign + "$" + U.num(a);
  }
  function pctStr(x, digits) {
    if (x === null || x === undefined || Number.isNaN(x)) return "—";
    const d = digits === undefined ? 2 : digits;
    return (x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(x).toFixed(d) + "%";
  }
  function sgnNum(x) {
    if (x === null || x === undefined) return "—";
    if (x === 0) return "0";
    return (x > 0 ? "+" : "−") + U.num(Math.abs(x));
  }
  function dirOf(x) { return x > 0 ? "up" : x < 0 ? "down" : "flat"; }
  function nameOf(h) { return isKo() ? (h.name_ko || h.name) : h.name; }
  function fmtNum2(v) {
    const n = Number(v);
    if (Number.isNaN(n)) return "—";
    return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function fmtCount(v) {
    const n = Number(v);
    if (Number.isNaN(n)) return "—";
    if (n >= 1e6) return (n / 1e6).toFixed(2) + "M";
    if (n >= 1e3) return Math.round(n / 1e3) + "K";
    return String(n);
  }
  function miniStat(label, value, sub) {
    return '<div class="mini-stat"><div class="l">' + esc(label) + '</div><div class="v">' + value + '</div><div class="s">' + esc(sub) + "</div></div>";
  }
  function srcLinks(list, labelKey) {
    if (!list || !list.length) return "";
    return '<div class="src-inline"><span class="src-inline-h">' + esc(ui(labelKey)) + "</span>" +
      list.map(function (a) {
        if (/^https?:/i.test(a.url)) return '<a href="' + esc(a.url) + '" target="_blank" rel="noopener">' + esc(a.label) + "</a>";
        return '<a href="' + esc(a.url) + '">' + esc(a.label) + "</a>";
      }).join(" · ") + "</div>";
  }

  /* ---------------- SEC 13F institutional holdings ---------------- */
  function renderSec13F(d) {
    const root = document.getElementById("sec13f-root");
    if (!root) return;
    const sec = d && d.sec_13f;
    if (!sec || !sec.filers || !sec.filers.length) {
      root.innerHTML = '<div class="note-box warn">' + esc(ui("f13.empty")) + "</div>";
      return;
    }
    const filers = sec.filers;
    let f = filers.filter(function (x) { return x.id === modState.filer; })[0] || filers[0];
    modState.filer = f.id;

    let out = '<div class="note-box warn">' + esc(L(sec.lag_note)) + "</div>";

    out += '<div class="mod-tabs" role="tablist" aria-label="' + esc(ui("f13.tabsAria")) + '">';
    filers.forEach(function (x) {
      out += '<button type="button" class="mod-tab' + (x.id === f.id ? " active" : "") + '" role="tab" aria-selected="' + (x.id === f.id ? "true" : "false") + '" data-filer-tab="' + esc(x.id) + '">' +
        esc(L(x.label)) + '<span class="sub">' + esc(fmtB(x.total_value)) + "</span></button>";
    });
    out += "</div>";

    out += '<div class="mod-card">';
    out += '<div class="mod-head"><h3>' + esc(L(f.label)) + " — " + esc(f.report_type) + "</h3>" +
      '<span class="hero-note">' + esc(ui("f13.headMeta", { cik: f.cik, filed: U.longDate(f.filed), period: U.longDate(f.period) })) + "</span></div>";
    out += '<p class="lede">' + esc(L(f.role)) + "</p>";

    out += '<div class="mini-stats">' +
      miniStat(ui("f13.k.total"), esc(fmtB(f.total_value)), ui("f13.k.totalSub", { prev: fmtB(f.total_value_q2), pct: pctStr(f.total_value_change_pct, 1) })) +
      miniStat(ui("f13.k.entries"), esc(U.num(f.table_entries)), ui("f13.k.entriesSub")) +
      miniStat(ui("f13.k.managers"), esc(U.num(f.other_managers)), ui("f13.k.managersSub")) +
      miniStat(ui("f13.k.top", { n: f.top_n }), esc(f.top_share_pct.toFixed(1) + "%"), ui("f13.k.topSub")) +
      "</div>";

    out += '<h4 class="tbl-title">' + esc(ui("f13.tblTitle", { n: f.top_n })) + "</h4>";
    const rows = (f.holdings || []).map(function (h) {
      const sd = dirOf(h.dq_shares);
      const vd = dirOf(h.dq_value);
      const vsign = h.dq_value > 0 ? "+" : h.dq_value < 0 ? "−" : "";
      return [
        "<strong>" + esc(nameOf(h)) + '</strong><span class="tick">' + esc((h.ticker || "—") + " · " + (h.class || "")) + "</span>",
        U.num(h.shares),
        fmtB(h.value),
        '<span class="chg ' + sd + '">' + sgnNum(h.dq_shares) + '</span><span class="tick">' + pctStr(h.dq_shares_pct) + "</span>",
        '<span class="chg ' + vd + '">' + vsign + fmtB(Math.abs(h.dq_value)) + ' <span class="mc-delta">(' + pctStr(h.dq_value_pct) + ")</span></span>",
        h.share_pct.toFixed(2) + "%"
      ];
    });
    out += table([ui("f13.h.company"), ">" + ui("f13.h.shares"), ">" + ui("f13.h.value"), ">" + ui("f13.h.qoqShares"), ">" + ui("f13.h.qoqValue"), ">" + ui("f13.h.share")], rows);
    out += '<p class="hero-note">' + esc(ui("f13.qoqNote")) + "</p>";
    out += '<div class="dc-links"><a class="mini-link" href="' + esc(f.filing_url) + '" target="_blank" rel="noopener">' + esc(ui("f13.filingLink")) + '</a> · <a class="mini-link" href="' + esc(f.info_table_url) + '" target="_blank" rel="noopener">' + esc(ui("f13.infoLink")) + "</a></div>";
    out += "</div>";

    out += '<div class="note-box">' + esc(L(sec.value_note)) + "</div>";
    out += srcLinks(sec.sources, "f13.sources");
    root.innerHTML = out;
  }

  /* ---------------- U.S. futures & options snapshot ---------------- */
  function renderFuturesOptions(d) {
    const root = document.getElementById("futures-root");
    if (!root) return;
    const fo = d && d.futures_options;
    if (!fo) { root.innerHTML = '<div class="note-box warn">' + esc(ui("error")) + "</div>"; return; }

    let out = "";
    if (fo.expiry && fo.expiry.highlights && fo.expiry.highlights.length) {
      out += '<div class="chip-row">' + fo.expiry.highlights.map(function (h) {
        return '<span class="chip">' + esc(L(h.label)) + " <b>" + esc(h.value) + "</b></span>";
      }).join("") + "</div>";
    }

    out += '<div class="mod-card">';
    out += '<div class="mod-head"><h3>' + esc(ui("fo.tableTitle")) + '</h3><span class="hero-note">' + esc(L(fo.as_of)) + "</span></div>";
    const rows = (fo.futures || []).map(function (ft) {
      const s = ft.change > 0 ? "+" : ft.change < 0 ? "−" : "";
      return [
        "<strong>" + esc(L(ft.name)) + '</strong><span class="tick">' + esc(ft.symbol) + "</span>",
        fmtNum2(ft.settle),
        chg(s + fmtNum2(Math.abs(ft.change)) + " (" + pctStr(ft.change_pct) + ")", ft.dir),
        fmtNum2(ft.low) + " – " + fmtNum2(ft.high),
        fmtCount(ft.volume),
        U.num(ft.open_interest)
      ];
    });
    if (fo.vix) {
      rows.push([
        "<strong>" + esc(ui("fo.vixRow")) + '</strong><span class="tick">' + esc(fo.vix.symbol) + "</span>",
        fmtNum2(fo.vix.value),
        chg(fo.vix.change, fo.vix.dir),
        "—", "—", "—"
      ]);
    }
    out += table([ui("fo.h.contract"), ">" + ui("fo.h.settle"), ">" + ui("fo.h.change"), ">" + ui("fo.h.range"), ">" + ui("fo.h.volume"), ">" + ui("fo.h.oi")], rows);
    if (fo.vix && fo.vix.note) out += '<p class="hero-note">' + esc(L(fo.vix.note)) + "</p>";
    out += "</div>";

    if (fo.expiry) {
      out += '<div class="mod-card">';
      out += '<div class="mod-head"><h3>' + esc(L(fo.expiry.title)) + "</h3></div>";
      out += '<p class="lede">' + esc(L(fo.expiry.notional_note)) + "</p>";
      out += '<ul class="plain-list">' + (fo.expiry.facts || []).map(function (x) { return "<li>" + esc(L(x)) + "</li>"; }).join("") + "</ul>";
      out += "</div>";
    }
    out += '<div class="note-box">' + esc(L(fo.note)) + "</div>";
    out += srcLinks(fo.sources, "fo.sources");
    root.innerHTML = out;
  }

  /* ---------------- market catalysts & put/call options flow ---------------- */
  function renderCatalystsOptions(d) {
    const root = document.getElementById("catalysts-root");
    if (!root) return;
    const cat = d && d.catalysts_options;
    if (!cat) { root.innerHTML = ""; return; }

    let out = "";
    (cat.categories || []).forEach(function (c) {
      out += '<div class="mod-card cat-block">';
      out += '<h3 class="cat-cat-title">' + esc(L(c.label)) + "</h3>";
      out += '<div class="cat-grid">';
      (c.items || []).forEach(function (it) {
        out += '<article class="cat-card">' +
          '<div class="cat-meta"><span class="dc-tag">' + esc(it.date) + '</span> <span class="badge flag cool">' + esc(L(it.tag)) + "</span></div>" +
          "<h4>" + esc(L(it.title)) + "</h4>" +
          '<p class="dc-body">' + esc(L(it.body)) + "</p>";
        if (it.links && it.links.length) {
          out += '<div class="dc-links">' + it.links.map(function (a) {
            return '<a class="mini-link" href="' + esc(a.url) + '" target="_blank" rel="noopener">' + esc(a.label) + " ↗</a>";
          }).join(" · ") + "</div>";
        }
        out += "</article>";
      });
      out += "</div></div>";
    });

    const of = cat.options_flow;
    if (of) {
      out += '<div class="mod-card">';
      out += '<div class="mod-head"><h3>' + esc(ui("cat.optionsTitle")) + '</h3><span class="hero-note">' + esc(L(cat.as_of)) + "</span></div>";
      out += '<div class="opt-grid">';

      out += '<div class="opt-panel"><h4 class="tbl-title">' + esc(ui("cat.cboeRatios")) + "</h4>";
      out += table([ui("cat.h.indicator"), ">" + ui("cat.h.ratio")], (of.cboe_ratios || []).map(function (r) {
        return ["<strong>" + esc(L(r.label)) + "</strong>", '<span class="num">' + Number(r.value).toFixed(2) + "</span>"];
      }));
      out += "</div>";

      const fg = of.fear_greed || {};
      out += '<div class="opt-panel"><h4 class="tbl-title">' + esc(ui("cat.fngTitle", { score: Number(fg.score || 0).toFixed(1), rating: L(fg.rating) })) + "</h4>";
      out += '<div class="fg-meter" aria-hidden="true"><i style="left:' + Math.max(0, Math.min(100, Number(fg.score || 0))) + '%"></i></div>';
      out += '<p class="hero-note">' + esc(ui("cat.fngPrev", { v: Number(fg.previous_close || 0).toFixed(1) })) + " · " +
        esc(ui("cat.fngWeek", { v: Number(fg.one_week_ago || 0).toFixed(1) })) + " · " +
        esc(ui("cat.fngMonth", { v: Number(fg.one_month_ago || 0).toFixed(1) })) + " · " +
        esc(ui("cat.fngYear", { v: Number(fg.one_year_ago || 0).toFixed(1) })) + "</p>";
      out += table([ui("cat.h.indicator"), ">" + ui("cat.h.score"), ui("cat.h.rating")], (fg.components || []).map(function (c) {
        return ["<strong>" + esc(L(c.label)) + "</strong>" + (c.detail ? '<span class="tick">' + esc(L(c.detail)) + "</span>" : ""), Number(c.score).toFixed(1), esc(L(c.rating))];
      }));
      out += '<p class="hero-note">' + esc(ui("cat.fngNote")) + "</p>";
      out += "</div>";
      out += "</div>";

      out += '<h4 class="tbl-title">' + esc(ui("cat.cboeProducts")) + "</h4>";
      out += table([ui("cat.h.product"), ">" + ui("cat.h.callVol"), ">" + ui("cat.h.putVol"), ">" + ui("cat.h.totalVol"), ">" + ui("cat.h.callOi"), ">" + ui("cat.h.putOi"), ">" + ui("cat.h.totalOi"), ">" + ui("cat.h.ratio")], (of.cboe_products || []).map(function (p) {
        return ["<strong>" + esc(L(p.label)) + "</strong>", U.num(p.call_volume), U.num(p.put_volume), U.num(p.total_volume), U.num(p.call_oi), U.num(p.put_oi), U.num(p.total_oi), Number(p.ratio).toFixed(2)];
      }));
      out += '<ul class="plain-list">' + (of.facts || []).map(function (x) { return "<li>" + esc(L(x)) + "</li>"; }).join("") + "</ul>";
      out += srcLinks(of.sources, "cat.sources");
      out += "</div>";
    }

    out += '<div class="note-box">' + esc(L(cat.note)) + "</div>";
    out += srcLinks(cat.sources, "cat.sources");
    root.innerHTML = out;
  }

  /* ---------------- VC & PE capital flows (live from data/data.json) ---------------- */
  function computeFlows(fd) {
    const list = (fd && fd.offerings) || [];
    const res = {
      total: list.length, newN: 0, amend: 0, statedNew: 0, pooledN: 0, pooledCap: 0, operN: 0, operCap: 0,
      first: 0, gen: 0, marketer: 0, median: 0, strategies: [], industries: [], days: [], top: []
    };
    const strat = {};
    const ind = {};
    const day = {};
    const pooledSizes = [];
    list.forEach(function (o) {
      const isNew = !o.is_amendment;
      const amt = o.offering || 0;
      const dkey = o.filed || "—";
      if (!day[dkey]) day[dkey] = { date: dkey, total: 0, new: 0, amend: 0, cap: 0 };
      day[dkey].total++;
      if (isNew) {
        res.newN++; res.statedNew += amt; day[dkey].new++; day[dkey].cap += amt;
        if (o.is_pooled) {
          res.pooledN++; res.pooledCap += amt;
          if (amt > 0) pooledSizes.push(amt);
          if (o.first_time) res.first++;
          if ((o.exemptions || []).indexOf("506C") >= 0) res.gen++;
          if (o.has_external_marketer) res.marketer++;
          const ks = o.strategy || "Unknown";
          if (!strat[ks]) strat[ks] = { label: ks, count: 0, capital: 0 };
          strat[ks].count++; strat[ks].capital += amt;
        } else {
          res.operN++; res.operCap += amt;
          const ki = o.industry_group || "Unknown";
          if (!ind[ki]) ind[ki] = { label: ki, count: 0, capital: 0 };
          ind[ki].count++; ind[ki].capital += amt;
        }
        res.top.push(o);
      } else {
        res.amend++; day[dkey].amend++;
      }
    });
    function byCap(a, b) { return (b.capital - a.capital) || (b.count - a.count); }
    res.strategies = Object.keys(strat).map(function (k) { return strat[k]; }).sort(byCap);
    res.industries = Object.keys(ind).map(function (k) { return ind[k]; }).sort(byCap);
    res.days = Object.keys(day).sort().map(function (k) { return day[k]; });
    res.top = res.top.slice().sort(function (a, b) { return (b.offering || 0) - (a.offering || 0); }).slice(0, 5);
    if (pooledSizes.length) {
      pooledSizes.sort(function (a, b) { return a - b; });
      const m = pooledSizes.length;
      res.median = m % 2 ? pooledSizes[(m - 1) / 2] : Math.round((pooledSizes[m / 2 - 1] + pooledSizes[m / 2]) / 2);
    }
    return res;
  }

  function priorLookup(priorList) {
    const m = {};
    (priorList || []).forEach(function (x) { m[x.label] = x; });
    return m;
  }

  function renderVCPE() {
    const root = document.getElementById("vcpe-root");
    if (!root) return;
    if (modState.flowsFailed) {
      root.innerHTML = '<div class="note-box warn">' + esc(ui("vc.error")) + "</div>";
      return;
    }
    if (!modState.flows) return;
    const fd = modState.flows;
    const r = computeFlows(fd);
    const meta = (data && data.vc_pe_flows) || {};
    const prior = meta.prior_window || null;
    const pStrat = prior ? priorLookup(prior.by_strategy) : {};
    const pInd = prior ? priorLookup(prior.by_industry) : {};

    let out = "";
    const capPct = prior && prior.stated_capital ? pctStr((r.statedNew - prior.stated_capital) / prior.stated_capital * 100, 1) : null;
    const pooledShare = r.newN ? (r.pooledN / r.newN * 100) : 0;
    const operShare = r.newN ? (r.operN / r.newN * 100) : 0;

    out += '<div class="mini-stats">' +
      miniStat(ui("vc.k.total"), esc(U.num(r.total)), ui("vc.k.totalSub", { new: U.num(r.newN), am: U.num(r.amend) })) +
      miniStat(ui("vc.k.capital"), esc(U.money(r.statedNew)), prior ? ui("vc.k.capitalSub", { prev: U.money(prior.stated_capital), pct: capPct }) : ui("vc.k.totalSub", { new: U.num(r.newN), am: U.num(r.amend) })) +
      miniStat(ui("vc.k.pooled"), esc(U.num(r.pooledN)), ui("vc.k.pooledSub", { cap: U.money(r.pooledCap), pct: pooledShare.toFixed(1) })) +
      miniStat(ui("vc.k.operating"), esc(U.num(r.operN)), ui("vc.k.operatingSub", { cap: U.money(r.operCap), pct: operShare.toFixed(1) })) +
      "</div>";
    out += '<div class="chip-row">' +
      '<span class="chip">' + esc(ui("vc.chip.first")) + " <b>" + esc(U.num(r.first)) + "</b></span>" +
      '<span class="chip">' + esc(ui("vc.chip.506c")) + " <b>" + esc(U.num(r.gen)) + "</b></span>" +
      '<span class="chip">' + esc(ui("vc.chip.median")) + " <b>" + esc(U.money(r.median)) + "</b></span>" +
      "</div>";

    out += '<div class="mod-card">';
    out += '<div class="mod-head"><h3>' + esc(ui("vc.pooledTitle")) + '</h3><span class="hero-note">' + esc(ui("vc.windowCur", { a: U.longDate(fd.meta && fd.meta.window_start), b: U.longDate(fd.meta && fd.meta.window_end), t: U.dateTime(fd.meta && fd.meta.generated_at) })) + "</span></div>";
    out += '<div class="duo">' +
      '<div class="duo-card good"><h3>' + esc(ui("vc.pooledLbl")) + '</h3><p class="lede">' + esc(ui("vc.pooledCount", { n: U.num(r.pooledN), cap: U.money(r.pooledCap) })) + "</p>" +
      '<div class="cap-bar"><span class="sold" style="width:' + pooledShare.toFixed(1) + '%"></span><span class="left" style="width:' + operShare.toFixed(1) + '%"></span></div>' +
      '<div class="legend"><span>' + esc(ui("vc.byCount")) + " · " + pooledShare.toFixed(1) + "% / " + operShare.toFixed(1) + "%</span></div></div>" +
      '<div class="duo-card bad"><h3>' + esc(ui("vc.operatingLbl")) + '</h3><p class="lede">' + esc(ui("vc.operatingCount", { n: U.num(r.operN), cap: U.money(r.operCap) })) + "</p>" +
      '<div class="cap-bar"><span class="sold" style="width:' + operShare.toFixed(1) + '%"></span><span class="left" style="width:' + pooledShare.toFixed(1) + '%"></span></div>' +
      '<div class="legend"><span>' + esc(ui("vc.byCapital")) + " · " + (r.statedNew ? (r.pooledCap / r.statedNew * 100).toFixed(1) : "0") + "% / " + (r.statedNew ? (r.operCap / r.statedNew * 100).toFixed(1) : "0") + "%</span></div></div>" +
      "</div>";
    out += "</div>";

    // sector shift table (new pooled funds by strategy) — top 8 by stated capital
    const sectorRows = r.strategies.slice(0, 8).map(function (s) {
      const p = pStrat[s.label];
      const cDelta = p ? (s.count - p.count) : null;
      const capPctChg = p && p.capital ? ((s.capital - p.capital) / p.capital * 100) : (p && s.capital > 0 && !p.capital ? null : p ? 0 : null);
      const share = r.pooledCap ? (s.capital / r.pooledCap * 100) : 0;
      return [
        "<strong>" + esc(U.strategyLabel(s.label)) + "</strong>",
        U.num(s.count),
        U.money(s.capital),
        share.toFixed(1) + "%",
        cDelta === null ? "—" : '<span class="chg ' + dirOf(cDelta) + '">' + (cDelta > 0 ? "+" : cDelta < 0 ? "−" : "") + U.num(Math.abs(cDelta)) + "</span>",
        p ? '<span class="chg ' + dirOf(capPctChg) + '">' + pctStr(capPctChg, 1) + "</span>" : "—"
      ];
    });
    out += '<div class="mod-card">';
    out += '<div class="mod-head"><h3>' + esc(ui("vc.sectorTitle")) + "</h3></div>";
    out += table([ui("vc.h.sector"), ">" + ui("vc.h.filings"), ">" + ui("vc.h.capital"), ">" + ui("vc.h.share"), ">" + ui("vc.h.prevCount"), ">" + ui("vc.h.prevCap")], sectorRows);
    out += '<p class="hero-note">' + esc(ui("vc.sourceNote")) + (prior ? " " + esc(ui("vc.windowPrev", { a: U.longDate(prior.start), b: U.longDate(prior.end), n: U.num(prior.filings_total), cap: U.money(prior.stated_capital) })) : "") + "</p>";
    out += "</div>";

    // industry groups (new operating companies) — top 8 by stated capital
    const indRows = r.industries.slice(0, 8).map(function (s) {
      const p = pInd[s.label];
      const cDelta = p ? (s.count - p.count) : null;
      const capPctChg = p && p.capital ? ((s.capital - p.capital) / p.capital * 100) : p ? 0 : null;
      const share = r.operCap ? (s.capital / r.operCap * 100) : 0;
      return [
        "<strong>" + esc(U.industryLabel(s.label)) + "</strong>",
        U.num(s.count),
        U.money(s.capital),
        share.toFixed(1) + "%",
        cDelta === null ? "—" : '<span class="chg ' + dirOf(cDelta) + '">' + (cDelta > 0 ? "+" : cDelta < 0 ? "−" : "") + U.num(Math.abs(cDelta)) + "</span>",
        p ? '<span class="chg ' + dirOf(capPctChg) + '">' + pctStr(capPctChg, 1) + "</span>" : "—"
      ];
    });
    out += '<div class="mod-card">';
    out += '<div class="mod-head"><h3>' + esc(ui("vc.industryTitle")) + "</h3></div>";
    out += table([ui("vc.h.industry"), ">" + ui("vc.h.filings"), ">" + ui("vc.h.capital"), ">" + ui("vc.h.share"), ">" + ui("vc.h.prevCount"), ">" + ui("vc.h.prevCap")], indRows);
    out += "</div>";

    // daily filings
    out += '<div class="mod-card">';
    out += '<div class="mod-head"><h3>' + esc(ui("vc.trendTitle")) + "</h3></div>";
    out += table([ui("vc.h.date"), ">" + ui("vc.h.new"), ">" + ui("vc.h.amend"), ">" + ui("vc.h.total"), ">" + ui("vc.h.newCap")], r.days.map(function (d) {
      return ["<strong>" + esc(U.longDate(d.date)) + "</strong>", U.num(d.new), U.num(d.amend), U.num(d.total), U.money(d.cap)];
    }));
    out += "</div>";

    // largest new offerings
    out += '<div class="mod-card">';
    out += '<div class="mod-head"><h3>' + esc(ui("vc.topTitle")) + "</h3></div>";
    out += table([ui("vc.h.issuer"), ui("vc.h.filed"), ">" + ui("vc.h.offering"), ">" + ui("vc.h.sec")], r.top.map(function (o) {
      const sub = [U.strategyLabel(o.strategy), o.state].filter(Boolean).join(" · ");
      return [
        "<strong>" + esc(o.entity_name) + '</strong><span class="tick">' + esc(sub) + "</span>",
        U.shortDate(o.filed),
        U.money(o.offering),
        '<a class="mini-link" href="' + esc(o.edgar_url) + '" target="_blank" rel="noopener">EDGAR ↗</a>'
      ];
    }));
    out += "</div>";

    out += srcLinks(meta.sources || [], "vc.sources");
    root.innerHTML = out;
    // Flow content grows above later sections — if the visitor jumped to a #hash
    // while data/data.json was still loading, re-align once to the hash target.
    if (!modState.alignedAfterFlows) {
      modState.alignedAfterFlows = true;
      if (location.hash) {
        var target = document.getElementById(location.hash.slice(1));
        if (target && typeof target.scrollIntoView === "function") target.scrollIntoView();
      }
    }
  }

  function ensureFlows() {
    if (modState.flowsStarted) return;
    modState.flowsStarted = true;
    fetch("data/data.json", { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (j) { modState.flows = j; modState.flowsFailed = false; renderVCPE(); })
      .catch(function () { modState.flowsFailed = true; renderVCPE(); });
  }

  function render() {
    if (failed) {
      setHTML("report-root", '<div class="note-box warn">' + esc(ui("error")) + "</div>");
      setHTML("drivers-root", "");
      setHTML("inst-root", "");
      setHTML("sources-root", "");
      return;
    }
    if (!data) return;
    const d = data;
    // header
    setText("report-badge", L(d.meta.session_label));
    setText("report-headline", L(d.meta.headline));
    setText("report-asof", L(d.meta.summary));
    setText("report-updated", ui("updatedPrefix") + " " + d.meta.published_kst);
    setText("report-disclaimer", L(d.meta.disclaimer));

    setHTML("report-root", renderUS(d) + renderKorea(d.korea) +
      '<div class="note-box warn">' + esc(L(d.meta.disclaimer)) + "</div>");
    setHTML("drivers-root", renderDrivers(d));
    setHTML("inst-root", renderInstitutional(d));
    setHTML("sources-root", renderSources(d));
    renderSec13F(d);
    renderFuturesOptions(d);
    renderCatalystsOptions(d);
    renderVCPE();
  }

  function load() {
    fetch("data/market-report.json", { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (j) { data = j; failed = false; render(); })
      .catch(function () { failed = true; render(); });
  }

  // Filer tabs (SEC 13F) — one delegated listener for the whole page.
  document.addEventListener("click", function (e) {
    const t = e.target;
    const btn = t && t.closest ? t.closest("[data-filer-tab]") : null;
    if (!btn) return;
    modState.filer = btn.getAttribute("data-filer-tab");
    if (data) renderSec13F(data);
  });

  // Load data/data.json for the VC & PE flows module when the section approaches.
  (function initFlowsLoader() {
    const el = document.getElementById("vc-pe-flows");
    if (el && typeof IntersectionObserver !== "undefined") {
      const obs = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { if (en.isIntersecting) { ensureFlows(); obs.disconnect(); } });
      }, { rootMargin: "400px 0px" });
      obs.observe(el);
    }
    window.addEventListener("load", function () { setTimeout(ensureFlows, 1500); });
  })();

  document.addEventListener("fdw:lang", render);
  load();
})();
