/* FormD Wire — daily market report renderer (EN default / KO toggle).
   Fetches data/market-report.json and renders the US + Korea market report,
   drivers, top-investor tables, model portfolios, PE/VC flows and sources.
   Every text field in the JSON carries en and ko; the renderer re-runs on fdw:lang. */
(function () {
  const U = window.FDWUtil;
  const I = window.FDWI18n;
  let data = null;
  let failed = false;

  const UI = {
    en: {
      takeaways: "The 8 things that mattered today",
      usTitle: "US Market",
      krTitle: "Korea Market",
      dashboard: "Index & market dashboard",
      otherAssets: "Rates, FX, commodities & crypto",
      asset: "Asset", close: "Close", change: "Change", direction: "Direction (read)", note: "Note",
      breadth: "Breadth & sectors",
      sectorsChart: "S&P 500 sectors — average constituent return, Dec 17",
      leaders: "Today's leaders", decliners: "Today's laggards", afterHours: "After-hours movers",
      ticker: "Ticker", company: "Company", price: "Price", what: "What happened",
      calendar: "Next 48 hours & key dates",
      when: "When (KST)", event: "Event", whyMatters: "Why it matters",
      pe: "Private equity deals — Dec 17", deal: "Deal", size: "Size",
      pePatterns: "What PE is buying and selling", credit: "Private credit — liquidity warning",
      vc: "Venture capital rounds — Dec 17", round: "Round", valuation: "Valuation", investorsCol: "Investors", whatItDoes: "What it does",
      vcPatterns: "Where VC money is going", vcTargets: "PE targets this points to",
      targets: "Wall Street 2027 S&P 500 targets", house: "House", target: "2027 target", view: "View",
      rates: "Rate camps — 2027 hikes", positioning: "Positioning & AI credit",
      investors: "Top 10 professional investors · 2026 filing-based returns",
      rank: "#", investor: "Investor / firm", style: "Style", ytd: "2026 (13F basket)", holdings: "Top Q3 2026 holdings",
      whyWatch: "Why it worked / what to watch", invChart: "2026 filing-based return, Jan 1 – Dec 17 (S&P 500 +5.1%)",
      whyLabel: "Why:", watchLabel: "Watch:",
      models: "Model portfolios by style — for high-return individual investors",
      weights: "Example weights", rules: "Rules", risk: "Main risk", inspired: "Style reference",
      krFlows: "Investor flows — Dec 18 (KRX provisional)", krSectors: "KOSPI sector moves — Dec 18",
      krLeaders: "Korea — today's movers", krDrivers: "What moved Korea today",
      sources: "Sources for today's report",
      loaded: "Updated",
      error: "Could not load data/market-report.json. Open the deployed site or serve this folder over http and reload.",
      directionNote: "Direction readings are data-based reference indicators drawn from public filings, prices and flows — not investment advice and not a recommendation to buy or sell any security.",
      updatedPrefix: "Updated"
    },
    ko: {
      takeaways: "오늘 꼭 봐야 할 8가지",
      usTitle: "미국 시장",
      krTitle: "한국 시장",
      dashboard: "지수·시장 대시보드",
      otherAssets: "금리·환율·원자재·가상자산",
      asset: "자산", close: "종가", change: "변동", direction: "방향성 (읽기)", note: "메모",
      breadth: "상승 폭과 업종",
      sectorsChart: "S&P 500 업종 — 구성종목 평균 수익률(12월 17일)",
      leaders: "오늘의 주도주", decliners: "오늘의 약세 종목", afterHours: "시간외 변동 종목",
      ticker: "종목", company: "회사", price: "가격", what: "무슨 일이",
      calendar: "앞으로 48시간·주요 일정",
      when: "시점(KST)", event: "이벤트", whyMatters: "왜 중요한가",
      pe: "사모펀드(PE) 딜 — 12월 17일", deal: "딜", size: "규모",
      pePatterns: "PE가 사고파는 것", credit: "사모크레딧 — 유동성 경고",
      vc: "벤처캐피털(VC) 라운드 — 12월 17일", round: "라운드", valuation: "기업가치", investorsCol: "투자자", whatItDoes: "하는 일",
      vcPatterns: "VC 자금이 가는 곳", vcTargets: "PE 인수 타깃으로 이어지는 곳",
      targets: "월가 2027년 S&P 500 목표치", house: "하우스", target: "2027 목표", view: "근거",
      rates: "금리 캠프 — 2027년 인상 전망", positioning: "포지셔닝·AI 크레딧",
      investors: "미국 최고 실적 전문 투자자 10인 · 2026 공시 기반 수익률",
      rank: "#", investor: "투자자 / 운용사", style: "스타일", ytd: "2026년(13F 바스켓)", holdings: "2026 Q3 주요 보유",
      whyWatch: "잘된 이유 / 지켜볼 점", invChart: "2026년 공시 기반 수익률(1/1~12/17, S&P 500 +5.1%)",
      whyLabel: "이유:", watchLabel: "지켜볼 점:",
      models: "스타일별 모델 포트폴리오 — 고수익 개인 투자자용",
      weights: "예시 비중", rules: "규칙", risk: "주요 리스크", inspired: "스타일 참고",
      krFlows: "투자자별 수급 — 12월 18일(거래소 잠정)", krSectors: "코스피 업종 등락 — 12월 18일",
      krLeaders: "한국 — 오늘의 주도 종목", krDrivers: "오늘 한국 시장을 움직인 것",
      sources: "오늘의 리포트 출처",
      loaded: "갱신",
      error: "data/market-report.json을 불러오지 못했습니다. 배포된 사이트에서 열거나 이 폴더를 http 서버로 열고 새로고침해 주세요.",
      directionNote: "방향성 표시는 공개 공시·가격·수급 데이터에서 계산한 참고 지표이며, 투자 자문이나 특정 종목의 매수·매도 추천이 아닙니다.",
      updatedPrefix: "갱신"
    }
  };

  function lang() { return I ? I.getLang() : "en"; }
  function ui(k) { return UI[lang()][k] !== undefined ? UI[lang()][k] : UI.en[k]; }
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
  function linkList(links, cls) {
    if (!links || !links.length) return "";
    return '<ul class="src-links ' + (cls || "") + '">' + links.map(function (a) { return "<li>" + link(a) + "</li>"; }).join("") + "</ul>";
  }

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
      (r.signal ? '<div class="mc-signal">' + esc(L(r.signal)) + "</div>" : "") +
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
    out += table([ui("asset"), ">" + ui("close"), ">" + ui("change"), ui("direction"), ui("note")], rest.map(function (r) {
      return [
        "<strong>" + esc(L(r.name)) + '</strong><span class="tick">' + esc(r.symbol) + "</span>",
        esc(r.value),
        chg(r.change, r.dir) + (r.delta ? ' <span class="mc-delta">' + esc(r.delta) + "</span>" : ""),
        '<span class="sig">' + esc(L(r.signal) || "—") + "</span>",
        '<span class="small">' + esc(L(r.note) || "—") + "</span>"
      ];
    }));

    // breadth
    out += subhead(ui("breadth"));
    out += '<ul class="plain-list">' + d.breadth.items.map(function (x) { return "<li>" + esc(L(x)) + "</li>"; }).join("") + "</ul>";
    out += '<div class="chart-box"><div class="chart-title">' + esc(ui("sectorsChart")) + "</div>" +
      svgBars(d.breadth.sectors.map(function (s) { return { label: L(s.name), value: s.pct, text: (s.pct >= 0 ? "+" : "") + s.pct.toFixed(2) + "%" }; }), { labelW: 190, valW: 70, aria: ui("sectorsChart") }) +
      '<div class="chart-note">' + esc(L(d.breadth.sector_note)) + "</div></div>";
    out += table([ui("asset"), ">" + ui("change"), ui("direction")], d.breadth.sectors.map(function (s) {
      return ["<strong>" + esc(L(s.name)) + "</strong>", chg((s.pct >= 0 ? "+" : "") + s.pct.toFixed(2) + "%", s.pct >= 0 ? "up" : "down"), '<span class="sig">' + esc(L(s.signal) || "—") + "</span>"];
    }));

    // leaders
    out += subhead(ui("leaders"));
    out += table([ui("ticker"), ">" + ui("price"), ">" + ui("change"), ui("direction"), ui("what")], d.leaders.map(function (r) {
      return [
        '<strong>' + esc(r.ticker) + '</strong><span class="tick">' + esc(r.name) + "</span>",
        esc(r.price),
        chg(r.change, r.dir),
        '<span class="sig">' + esc(L(r.signal) || "—") + "</span>",
        '<span class="small">' + esc(L(r.note) || "") + "</span>"
      ];
    }));

    // decliners
    out += subhead(ui("decliners"));
    out += table([ui("ticker"), ">" + ui("price"), ">" + ui("change"), ui("direction"), ui("what")], d.decliners.map(function (r) {
      return [
        '<strong>' + esc(r.ticker) + '</strong><span class="tick">' + esc(r.name) + "</span>",
        esc(r.price),
        chg(r.change, r.dir),
        '<span class="sig">' + esc(L(r.signal) || "—") + "</span>",
        '<span class="small">' + esc(L(r.note) || "—") + "</span>"
      ];
    }));
    if (d.decliners_note) out += '<div class="note-box">' + esc(L(d.decliners_note)) + "</div>";

    // after hours
    out += subhead(ui("afterHours"));
    out += table([ui("ticker"), ">" + ui("price"), ">" + ui("change"), ui("direction"), ui("what")], d.after_hours.map(function (r) {
      return [
        '<strong>' + esc(r.ticker) + '</strong><span class="tick">' + esc(r.name) + "</span>",
        esc(L(r.price)),
        chg(r.change, r.dir),
        '<span class="sig">' + esc(L(r.signal) || "—") + "</span>",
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

    out += table([ui("asset"), ">" + ui("close"), ">" + ui("change"), ui("direction"), ui("note")], k.indices.map(function (r) {
      return [
        "<strong>" + esc(L(r.name)) + '</strong><span class="tick">' + esc(r.symbol) + "</span>",
        esc(r.value),
        chg(r.change, r.dir) + (r.delta ? ' <span class="mc-delta">' + esc(r.delta) + "</span>" : ""),
        '<span class="sig">' + esc(L(r.signal) || "—") + "</span>",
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
    out += table([ui("company"), ">" + ui("price"), ">" + ui("change"), ui("direction"), ui("what")], k.leaders.map(function (r) {
      return [
        "<strong>" + esc(L(r.name)) + "</strong>",
        esc(r.price),
        chg(r.change, r.dir),
        '<span class="sig">' + esc(L(r.signal) || "—") + "</span>",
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

  /* ---------------- institutional ---------------- */
  function renderInstitutional(d) {
    const ins = d.institutional;
    let out = "";

    // PE
    out += subhead(ui("pe"), L(ins.pe.lead));
    out += table([ui("deal"), ui("size"), ui("direction"), ui("what")], ins.pe.deals.map(function (r) {
      return [
        "<strong>" + esc(L(r.deal)) + "</strong>",
        "<span class=\"num\">" + esc(L(r.size)) + "</span>",
        '<span class="sig">' + esc(L(r.signal) || "—") + "</span>",
        '<span class="small">' + esc(L(r.note)) + (r.links && r.links.length ? " " + r.links.map(function (a) { return '<a class="mini-link" href="' + esc(a.url) + '" target="_blank" rel="noopener">' + esc(a.label) + " ↗</a>"; }).join(" ") : "") + "</span>"
      ];
    }));
    out += '<div class="note-box"><strong>' + esc(ui("pePatterns")) + "</strong><ul>" + ins.pe.patterns.map(function (p) { return "<li>" + esc(L(p)) + "</li>"; }).join("") + "</ul>" +
      "<p>" + esc(L(ins.pe.tape_note)) + "</p><p>" + esc(L(ins.pe.sports)) + "</p></div>";

    // credit
    out += '<div class="note-box warn"><strong>' + esc(ui("credit")) + "</strong><p>" + esc(L(ins.credit.body)) + "</p><ul>" +
      ins.credit.points.map(function (p) { return "<li>" + esc(L(p)) + "</li>"; }).join("") + "</ul>" +
      '<div class="dc-links">' + ins.credit.links.map(link).join(" · ") + "</div></div>";

    // VC
    out += subhead(ui("vc"), L(ins.vc.lead));
    out += table([ui("company"), ui("round"), ">" + ui("valuation"), ui("direction"), ui("investorsCol"), ui("whatItDoes")], ins.vc.rounds.map(function (r) {
      return [
        "<strong>" + esc(r.company) + "</strong>",
        esc(L(r.round)),
        "<span class=\"num\">" + esc(L(r.valuation)) + "</span>",
        '<span class="sig">' + esc(L(r.signal) || "—") + "</span>",
        '<span class="small">' + esc(L(r.investors)) + "</span>",
        '<span class="small">' + esc(L(r.note)) + "</span>"
      ];
    }));
    out += '<div class="note-box">' + esc(L(ins.vc.totals)) + "</div>";
    out += '<div class="duo"><div class="duo-card good"><h3>' + esc(ui("vcPatterns")) + "</h3><ul>" + ins.vc.patterns.map(function (p) { return "<li>" + esc(L(p)) + "</li>"; }).join("") + "</ul></div>" +
      '<div class="duo-card"><h3>' + esc(ui("vcTargets")) + "</h3><ul>" + ins.vc.targets.map(function (p) { return "<li>" + esc(L(p)) + "</li>"; }).join("") + "</ul></div></div>";

    // positioning
    out += subhead(ui("targets"));
    out += table([ui("house"), ">" + ui("target"), ui("view")], ins.positioning.targets.map(function (r) {
      return ["<strong>" + esc(L(r.house)) + "</strong>", '<span class="num"><strong>' + esc(L(r.target)) + "</strong></span>", '<span class="small">' + esc(L(r.view)) + "</span>"];
    }));
    out += '<div class="note-box">' + esc(L(ins.positioning.targets_note)) + "</div>";

    out += '<h4 class="tbl-title">' + esc(ui("rates")) + "</h4>";
    out += table([ui("house"), ui("view")], ins.positioning.rates.map(function (r) {
      return ["<strong>" + esc(L(r.house)) + "</strong>", '<span class="small">' + esc(L(r.view)) + "</span>"];
    }));

    out += '<h4 class="tbl-title">' + esc(ui("positioning")) + "</h4>";
    out += '<ul class="plain-list">' + ins.positioning.bullets.map(function (p) { return "<li>" + esc(L(p)) + "</li>"; }).join("") + "</ul>";
    out += '<div class="note-box">' + esc(L(ins.positioning.note)) + "</div>";
    return out;
  }

  /* ---------------- investors ---------------- */
  function numFromYtd(s) {
    if (!s) return null;
    const m = String(s).replace("−", "-").replace(/[^0-9.\-+]/g, "");
    if (!/[0-9]/.test(m)) return null;
    const n = parseFloat(m);
    return isNaN(n) ? null : n;
  }

  function renderInvestors(d) {
    const inv = d.investors;
    let out = '<p class="lede">' + esc(L(inv.intro)) + "</p>";

    // chart: filing-based 2026 returns
    const chartRows = inv.list.map(function (r) {
      const v = numFromYtd(r.ytd);
      return v === null ? null : { label: r.name, value: v, text: (v >= 0 ? "+" : "") + v.toFixed(1) + "%" };
    }).filter(Boolean);
    out += '<div class="chart-box"><div class="chart-title">' + esc(ui("invChart")) + "</div>" +
      svgBars(chartRows, { labelW: 170, valW: 70, aria: ui("invChart") }) + "</div>";

    out += table([ui("rank"), ui("investor"), ui("style"), ">" + ui("ytd"), ui("direction"), ui("holdings"), ui("whyWatch")], inv.list.map(function (r) {
      return [
        '<span class="num">' + r.rank + "</span>",
        "<strong>" + esc(r.name) + '</strong><span class="tick">' + esc(r.firm) + "</span>",
        '<span class="small">' + esc(L(r.style)) + "</span>",
        '<span class="chg">' + esc(L(r.ytd)) + '</span><span class="ytd-note">' + esc(L(r.ytd_note)) + "</span>",
        '<span class="sig">' + esc(L(r.signal) || "—") + "</span>",
        '<span class="small mono">' + esc(L(r.holdings)) + "</span>",
        '<span class="small"><strong>' + esc(ui("whyLabel")) + "</strong> " + esc(L(r.why)) + " <strong>" + esc(ui("watchLabel")) + "</strong> " + esc(L(r.watch)) + "</span>"
      ];
    }));
    out += '<div class="note-box">' + esc(L(inv.note)) + "</div>";

    // model portfolios
    out += subhead(ui("models"));
    out += '<div class="model-grid">';
    d.model_portfolios.list.forEach(function (m) {
      out += '<article class="model-card">' +
        '<div class="dc-tag">' + esc(ui("inspired")) + ": " + esc(L(m.inspired)) + "</div>" +
        "<h3>" + esc(L(m.style)) + "</h3>" +
        '<p class="dc-body">' + esc(L(m.profile)) + "</p>" +
        '<div class="mc-signal">' + esc(L(m.signal)) + "</div>" +
        '<div class="chart-title mini">' + esc(ui("weights")) + "</div>" +
        svgBars(m.weights.map(function (w) { return { label: L(w.name), value: w.weight, text: w.weight + "%" }; }), { labelW: 150, valW: 50, width: 480, rowH: 22 }) +
        table([ui("ticker"), ">" + ui("weights")], m.weights.map(function (w) {
          return ["<strong>" + esc(w.ticker) + '</strong><span class="tick">' + esc(L(w.name)) + "</span>", '<span class="num">' + w.weight + "%</span>"];
        })) +
        '<div class="mc-rules"><strong>' + esc(ui("rules")) + "</strong><ul>" + m.rules.map(function (r) { return "<li>" + esc(L(r)) + "</li>"; }).join("") + "</ul></div>" +
        '<div class="mc-risk"><strong>' + esc(ui("risk")) + ":</strong> " + esc(L(m.risk)) + "</div>" +
        "</article>";
    });
    out += "</div>";
    out += '<div class="note-box warn">' + esc(L(d.model_portfolios.note)) + " " + esc(ui("directionNote")) + "</div>";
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

  function render() {
    if (failed) {
      setHTML("report-root", '<div class="note-box warn">' + esc(ui("error")) + "</div>");
      setHTML("drivers-root", "");
      setHTML("inst-root", "");
      setHTML("investors-root", "");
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
      '<div class="note-box warn">' + esc(ui("directionNote")) + " " + esc(L(d.meta.disclaimer)) + "</div>");
    setHTML("drivers-root", renderDrivers(d));
    setHTML("investors-root", renderInvestors(d));
    setHTML("inst-root", renderInstitutional(d));
    setHTML("sources-root", renderSources(d));
  }

  function load() {
    fetch("data/market-report.json", { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (j) { data = j; failed = false; render(); })
      .catch(function () { failed = true; render(); });
  }

  document.addEventListener("fdw:lang", render);
  load();
})();
