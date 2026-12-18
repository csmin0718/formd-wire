/* FormD Wire — fact-based market data snapshot renderer (EN default / KO toggle).
   Fetches data/market-report.json and renders the U.S. + Korea market data snapshot:
   index closes, sector moves, largest price moves, policy notes, calendar, PE/VC deal data and sources.
   Every text field in the JSON carries en and ko; the renderer re-runs on fdw:lang. */
(function () {
  const U = window.FDWUtil;
  const I = window.FDWI18n;
  let data = null;
  let failed = false;

  const UI = {
    en: {
      takeaways: "The 8 things that mattered today",
      usTitle: "U.S. market data",
      krTitle: "Korea market data",
      dashboard: "Index & market dashboard",
      otherAssets: "Rates, FX, commodities & crypto (closes)",
      asset: "Asset", close: "Close", change: "Change", note: "Note",
      breadth: "Breadth & sectors",
      sectorsChart: "S&P 500 sectors — average constituent return, Dec 17",
      leaders: "Largest price gainers — session data", decliners: "Largest price declines — session data", afterHours: "After-hours price moves",
      ticker: "Ticker", company: "Company", price: "Price", what: "Reported reason",
      calendar: "Next 48 hours & key dates",
      when: "When (KST)", event: "Event", whyMatters: "Context",
      pe: "Private equity deals — Dec 17", deal: "Deal", size: "Size",
      peMore: "More deal notes",
      krFlows: "Investor flows — Dec 18 (KRX provisional)", krSectors: "KOSPI sector moves — Dec 18",
      krLeaders: "Korea — largest price moves", krDrivers: "Korea session notes",
      credit: "Private credit — liquidity data",
      vc: "Venture capital rounds — Dec 17", round: "Round", valuation: "Valuation", investorsCol: "Investors", whatItDoes: "What it does",
      sources: "Sources for today's snapshot",
      loaded: "Updated",
      error: "Could not load data/market-report.json. Open the deployed site or serve this folder over http and reload.",
      updatedPrefix: "Updated"
    },
    ko: {
      takeaways: "오늘 꼭 봐야 할 8가지",
      usTitle: "미국 시장 데이터",
      krTitle: "한국 시장 데이터",
      dashboard: "지수·시장 대시보드",
      otherAssets: "금리·환율·원자재·가상자산 (종가)",
      asset: "자산", close: "종가", change: "변동", note: "메모",
      breadth: "상승 폭과 업종",
      sectorsChart: "S&P 500 업종 — 구성종목 평균 수익률(12월 17일)",
      leaders: "가격 상승 폭 상위 종목 — 정규장 데이터", decliners: "가격 하락 폭 상위 종목 — 정규장 데이터", afterHours: "시간외 가격 변동",
      ticker: "종목", company: "회사", price: "가격", what: "보도된 사유",
      calendar: "앞으로 48시간·주요 일정",
      when: "시점(KST)", event: "이벤트", whyMatters: "배경",
      pe: "사모펀드(PE) 딜 — 12월 17일", deal: "딜", size: "규모",
      peMore: "추가 딜 메모",
      krFlows: "투자자별 수급 — 12월 18일(거래소 잠정)", krSectors: "코스피 업종 등락 — 12월 18일",
      krLeaders: "한국 — 가격 변동 상위 종목", krDrivers: "한국 장 데이터 노트",
      credit: "사모크레딧 — 유동성 데이터",
      vc: "벤처캐피털(VC) 라운드 — 12월 17일", round: "라운드", valuation: "기업가치", investorsCol: "투자자", whatItDoes: "하는 일",
      sources: "오늘의 스냅샷 출처",
      loaded: "갱신",
      error: "data/market-report.json을 불러오지 못했습니다. 배포된 사이트에서 열거나 이 폴더를 http 서버로 열고 새로고침해 주세요.",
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
