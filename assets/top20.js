/* ==========================================================================
   FormD Wire — Top 20 Institutions Monitor (SEC EDGAR public filing facts).
   Opened from the top "🏛️ Top 20 Institutions / 상위 20개 기관 감시" button (or
   #top20). Reads data/top20-institutions.json: Q3 2026 Form 13F-HR holdings
   and recent Schedule 13G/13D / Form 4 filings for 20 institutions, straight
   from public SEC EDGAR filings. Facts only — no buy/sell signals, no scores,
   no recommendations (Polar AUP §19). Not investment advice.
   ========================================================================== */
(function () {
  const I = window.FDWI18n;
  const U = window.FDWUtil;
  const DATA_URL = "data/top20-institutions.json";
  const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

  const state = {
    data: null,
    loading: null,
    error: null,
    filter: "all",
    selected: null,
    detailOpen: false,
    lastFocus: null,
    bound: false,
  };

  function T(key, vars) { return I ? I.t(key, vars) : key; }
  function isKo() { return I ? I.getLang() === "ko" : false; }
  function esc(s) {
    if (U && U.esc) return U.esc(s);
    return String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function pick(ko, en) { return isKo() ? ko : en; }
  function num(v) {
    if (v === null || v === undefined || Number.isNaN(Number(v))) return "—";
    return Number(v).toLocaleString("en-US");
  }
  function money(v, signed) {
    if (v === null || v === undefined || Number.isNaN(Number(v))) return "—";
    const n = Number(v);
    const a = Math.abs(n);
    let s;
    if (a >= 1e12) s = "$" + (a / 1e12).toFixed(2) + "T";
    else if (a >= 1e11) s = "$" + (a / 1e9).toFixed(1) + "B";
    else if (a >= 1e9) s = "$" + (a / 1e9).toFixed(2) + "B";
    else if (a >= 1e6) s = "$" + (a / 1e6).toFixed(1) + "M";
    else s = "$" + Math.round(a).toLocaleString("en-US");
    if (!signed) return n < 0 ? "−" + s : s;
    if (n > 0) return "+" + s;
    if (n < 0) return "−" + s;
    return s;
  }
  function pct(v, signed) {
    if (v === null || v === undefined || Number.isNaN(Number(v))) return "—";
    const n = Number(v);
    const a = Math.abs(n);
    const dp = a >= 100 ? 0 : a >= 10 ? 1 : 2;
    if (!signed) return n.toFixed(dp) + "%";
    if (n > 0.004) return "+" + a.toFixed(dp) + "%";
    if (n < -0.004) return "−" + a.toFixed(dp) + "%";
    return (0).toFixed(1) + "%";
  }
  function dirOf(v) {
    const n = Number(v);
    if (Number.isNaN(n)) return "flat";
    if (n > 0.004) return "up";
    if (n < -0.004) return "down";
    return "flat";
  }
  function arrowOf(v) {
    const d = dirOf(v);
    return d === "up" ? "▲" : d === "down" ? "▼" : "■";
  }
  function quarterLabel(period) {
    // period is 09-30-2026 (EDGAR MM-DD-YYYY)
    const p = String(period || "").split("-");
    if (p.length !== 3) return String(period || "—");
    const m = Number(p[0]);
    const y = Number(p[2]);
    if (!m || !y) return String(period || "—");
    return "Q" + (Math.floor((m - 1) / 3) + 1) + " " + y;
  }
  function isoPeriod(period) {
    const p = String(period || "").split("-");
    if (p.length !== 3) return String(period || "—");
    return p[2] + "-" + p[0] + "-" + p[1];
  }
  function formLabel(f) {
    const s = String(f || "");
    if (s.indexOf("13G") >= 0) return s.replace("SCHEDULE ", "").replace("SCHEDULE", "");
    if (s.indexOf("13D") >= 0) return s.replace("SCHEDULE ", "").replace("SCHEDULE", "");
    if (s === "4" || s === "4/A") return "Form " + s;
    return s || "—";
  }
  function formClass(label) {
    if (/13D/.test(label)) return "13d";
    if (/13G/.test(label)) return "13g";
    return "f4";
  }

  /* ---------------------------------------------------------------- data */
  function load() {
    if (state.data) return Promise.resolve(state.data);
    if (state.loading) return state.loading;
    state.loading = fetch(DATA_URL, { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (json) {
        state.data = json;
        state.error = null;
        if (!state.selected && json.firms && json.firms.length) state.selected = json.firms[0].id;
        return json;
      })
      .catch(function (err) {
        state.error = (err && err.message) || String(err);
        state.loading = null;
        return null;
      });
    return state.loading;
  }

  /* --------------------------------------------------------------- skeleton */
  function build() {
    if (document.getElementById("t20-overlay")) return;
    const ov = document.createElement("div");
    ov.className = "t20-overlay";
    ov.id = "t20-overlay";
    ov.hidden = true;
    ov.innerHTML =
      '<div class="t20-backdrop" data-t20-close></div>' +
      '<div class="t20-panel" role="dialog" aria-modal="true" aria-labelledby="t20-title">' +
        '<header class="t20-head">' +
          '<div class="t20-head-text">' +
            '<div class="t20-eyebrow" data-i18n="top20.eyebrow">SEC EDGAR · public filing facts only</div>' +
            '<h2 class="t20-title" id="t20-title"><span aria-hidden="true">🏛️</span> <span data-i18n="top20.title">Top 20 Institutions Monitor</span></h2>' +
          '</div>' +
          '<button type="button" class="t20-close" id="t20-close" data-t20-close aria-label="Close" data-i18n="top20.close" data-i18n-attr="aria-label">✕</button>' +
        '</header>' +
        '<div class="t20-toolbar">' +
          '<div class="t20-pills" id="t20-pills" role="group" aria-label="Institution type"></div>' +
          '<div class="t20-asof" id="t20-asof"></div>' +
        '</div>' +
        '<div class="t20-summary" id="t20-summary"></div>' +
        '<div class="t20-body" id="t20-body">' +
          '<aside class="t20-list" id="t20-list" aria-label="Institutions"></aside>' +
          '<section class="t20-detail" id="t20-detail" aria-live="polite"></section>' +
        '</div>' +
        '<footer class="t20-foot" data-i18n="top20.foot">Public SEC EDGAR filing data only (Form 13F-HR, Schedule 13G/13D, Form 4). 13F is a quarter-end snapshot filed up to 45 days after quarter-end. Facts only — not investment advice.</footer>' +
      '</div>';
    document.body.appendChild(ov);
    ov.addEventListener("click", onOverlayClick);
    document.addEventListener("keydown", onKeydown);
    if (I && I.apply) I.apply();
  }

  /* ---------------------------------------------------------------- render */
  function counts() {
    const out = { all: 0, asset: 0, hedge: 0, pe: 0, holding: 0 };
    (state.data ? state.data.firms : []).forEach(function (f) {
      out.all += 1;
      out[f.kindKey] = (out[f.kindKey] || 0) + 1;
    });
    return out;
  }

  function filteredFirms() {
    const firms = state.data ? state.data.firms : [];
    return firms.filter(function (f) { return state.filter === "all" || f.kindKey === state.filter; });
  }

  function renderLoading() {
    const pills = document.getElementById("t20-pills");
    const list = document.getElementById("t20-list");
    const detail = document.getElementById("t20-detail");
    const summary = document.getElementById("t20-summary");
    if (pills) pills.innerHTML = "";
    if (summary) summary.innerHTML = "";
    if (detail) detail.innerHTML = "";
    if (list) list.innerHTML = '<div class="t20-empty">' + esc(T("t20.loading")) + "</div>";
  }

  function renderError() {
    const list = document.getElementById("t20-list");
    const detail = document.getElementById("t20-detail");
    if (detail) detail.innerHTML = "";
    if (list) list.innerHTML = '<div class="t20-empty">' + esc(T("t20.loadError", { msg: state.error || "" })) + "</div>";
  }

  function renderPills() {
    const host = document.getElementById("t20-pills");
    if (!host) return;
    const c = counts();
    const defs = [
      ["all", "t20.pill.all"], ["asset", "t20.pill.asset"], ["hedge", "t20.pill.hedge"],
      ["pe", "t20.pill.pe"], ["holding", "t20.pill.holding"],
    ];
    host.innerHTML = defs.map(function (d) {
      const active = state.filter === d[0];
      return '<button type="button" class="t20-pill' + (active ? " active" : "") + '" data-t20-filter="' + d[0] +
        '" aria-pressed="' + active + '">' + esc(T(d[1])) + " <b>" + (c[d[0]] || 0) + "</b></button>";
    }).join("");
  }

  function renderAsOf() {
    const host = document.getElementById("t20-asof");
    const f = state.data && state.data.firms && state.data.firms[0];
    if (!host || !f) return;
    host.textContent = T("t20.asof", {
      q: quarterLabel(f.period),
      period: isoPeriod(f.period),
      filed: U && U.longDate ? U.longDate(f.filed) : f.filed,
    });
  }

  function renderSummary() {
    const host = document.getElementById("t20-summary");
    if (!host || !state.data) return;
    const firms = state.data.firms;
    const total = firms.reduce(function (s, f) { return s + (f.total || 0); }, 0);
    const prev = firms.reduce(function (s, f) { return s + (f.prevTotal || 0); }, 0);
    const qoq = prev ? (total / prev - 1) * 100 : null;
    const pos = firms.reduce(function (s, f) { return s + (f.nPos || 0); }, 0);
    host.innerHTML =
      '<span class="t20-sum-main">' + esc(T("t20.summary", {
        n: firms.length, value: money(total), qoq: pct(qoq, true), pos: num(pos),
      })) + "</span>" +
      '<span class="t20-sum-note">' + esc(T("t20.sumNote")) + "</span>";
  }

  function renderList() {
    const host = document.getElementById("t20-list");
    if (!host || !state.data) return;
    const list = filteredFirms();
    if (!list.length) {
      host.innerHTML = '<div class="t20-empty">' + esc(T("t20.empty")) + "</div>";
      return;
    }
    if (!list.some(function (f) { return f.id === state.selected; })) state.selected = list[0].id;
    let max = 1;
    list.forEach(function (f) { if ((f.total || 0) > max) max = f.total; });
    host.innerHTML = list.map(function (f, idx) {
      const q = f.qoq;
      const cls = dirOf(q);
      const active = f.id === state.selected;
      const w = Math.max(2, Math.round(((f.total || 0) / max) * 100));
      return '<button type="button" class="t20-row' + (active ? " active" : "") + '" data-t20-id="' + esc(f.id) + '" aria-pressed="' + active + '">' +
        '<span class="t20-rank">' + String(idx + 1).padStart(2, "0") + "</span>" +
        '<span class="t20-row-main">' +
          '<span class="t20-row-top">' +
            '<span class="t20-row-name">' + esc(pick(f.ko, f.short)) + "</span>" +
            '<span class="t20-kind t20-kind-' + esc(f.kindKey) + '">' + esc(pick(f.kindKo, f.kindEn)) + "</span>" +
          "</span>" +
          '<span class="t20-row-mgr">' + esc(pick(f.managerKo, f.managerEn) + " · " + pick(f.roleKo, f.roleEn)) + "</span>" +
          '<span class="t20-row-bar"><i style="width:' + w + '%"></i></span>' +
        "</span>" +
        '<span class="t20-row-nums">' +
          '<span class="t20-row-val">' + money(f.total) + "</span>" +
          '<span class="t20-row-qoq ' + cls + '">' + arrowOf(q) + " " + pct(q, true) + "</span>" +
        "</span>" +
      "</button>";
    }).join("");
  }

  function miniList(items, kind) {
    if (!items || !items.length) return '<p class="t20-empty">' + esc(T("t20.emptyList")) + "</p>";
    return '<ul class="t20-mini">' + items.map(function (x) {
      const tick = x.t ? ' <span class="t20-tick">' + esc(x.t) + "</span>" : "";
      let right = "";
      if (kind === "buy") right = '<b class="up">+' + Math.abs(Number(x.pct) || 0).toFixed(Math.abs(Number(x.pct) || 0) >= 100 ? 0 : 1) + "%</b> · " + money(x.v);
      else if (kind === "sell") right = '<b class="down">−' + Math.abs(Number(x.pct) || 0).toFixed(Math.abs(Number(x.pct) || 0) >= 100 ? 0 : 1) + "%</b> · " + money(x.v);
      else if (kind === "new") right = money(x.v) + (x.w !== null && x.w !== undefined ? " · " + Number(x.w).toFixed(2) + "%" : "");
      else right = money(x.v);
      return '<li><span class="t20-mi-name">' + esc(x.n) + tick + '</span><span class="t20-mi-num">' + right + "</span></li>";
    }).join("") + "</ul>";
  }

  function holdingsHtml(f) {
    const rows = (f.top || []).map(function (x, i) {
      const cls = x.kind === "up" ? "up" : x.kind === "down" ? "down" : "flat";
      const chgTxt = x.kind === "new" ? T("t20.newBadge") : pct(x.chg, true);
      return "<tr>" +
        '<td class="t20-n">' + (i + 1) + "</td>" +
        '<td><span class="t20-iss">' + esc(x.n) + "</span>" + (x.t ? ' <span class="t20-tick">' + esc(x.t) + "</span>" : "") +
          (x.cls ? '<span class="t20-cls">' + esc(x.cls) + (x.kind === "new" ? " · " + esc(T("t20.newBadge")) : "") + "</span>" : "") + "</td>" +
        '<td class="right num">' + Number(x.w || 0).toFixed(2) + "%</td>" +
        '<td class="right num">' + money(x.v) + "</td>" +
        '<td class="right num ' + cls + '">' + esc(chgTxt) + "</td>" +
      "</tr>";
    }).join("");
    return '<div class="t20-sec">' +
      '<div class="t20-sec-head"><h4>' + esc(T("t20.holdings")) + '</h4><span class="t20-hint">' +
        esc(T("t20.holdingsHint", { period: quarterLabel(f.period) })) + "</span></div>" +
      '<div class="t20-table-wrap"><table class="t20-table">' +
        "<thead><tr>" +
          '<th class="t20-n">#</th>' +
          "<th>" + esc(T("t20.th.issuer")) + "</th>" +
          '<th class="right">' + esc(T("t20.th.weight")) + "</th>" +
          '<th class="right">' + esc(T("t20.th.value")) + "</th>" +
          '<th class="right">' + esc(T("t20.th.qoqShares")) + "</th>" +
        "</tr></thead><tbody>" + rows + "</tbody></table></div></div>";
  }

  function recentHtml(f) {
    const rc = f.recentCounts || {};
    const countText = Object.keys(rc).map(function (k) { return formLabel(k) + " ×" + rc[k]; }).join(" · ");
    const hint = countText ? T("t20.recent30", { counts: countText }) : "";
    let body;
    if (f.sig && f.sig.length) {
      body = '<ul class="t20-sig">' + f.sig.map(function (s) {
        const note = pick(s.noteKo || s.noteEn, s.noteEn || s.noteKo);
        const label = formLabel(s.f);
        return "<li>" +
          '<span class="t20-form t20-form-' + formClass(label) + '">' + esc(label) + "</span>" +
          '<span class="t20-sig-date">' + esc(U && U.shortDate ? U.shortDate(s.d) : s.d) + "</span>" +
          '<span class="t20-sig-note">' + esc(note) + "</span>" +
          (s.url ? '<a class="t20-sig-link" href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(T("t20.edgar")) + "</a>" : "") +
        "</li>";
      }).join("") + "</ul>";
    } else {
      body = '<p class="t20-empty">' + esc(T("t20.recentNone")) + "</p>";
    }
    return '<div class="t20-sec">' +
      '<div class="t20-sec-head"><h4>' + esc(T("t20.recent")) + "</h4>" +
        (hint ? '<span class="t20-hint">' + esc(hint) + "</span>" : "") + "</div>" + body +
      '<p class="t20-small"><a href="' + esc(f.edgarUrl) + '" target="_blank" rel="noopener">' + esc(T("t20.browseEdgar")) + "</a></p>" +
    "</div>";
  }

  function renderDetail() {
    const host = document.getElementById("t20-detail");
    if (!host) return;
    const f = state.data ? state.data.firms.filter(function (x) { return x.id === state.selected; })[0] : null;
    if (!f) { host.innerHTML = '<div class="t20-empty">' + esc(T("t20.empty")) + "</div>"; return; }
    const q = f.qoq;
    const qcls = dirOf(q);
    const delta = (f.total || 0) - (f.prevTotal || 0);
    const kindLabel = pick(f.kindLabelKo, f.kindLabelEn);

    host.innerHTML =
      '<button type="button" class="t20-back" data-t20-back>← ' + esc(T("t20.back")) + "</button>" +
      '<div class="t20-d-head">' +
        "<div>" +
          '<div class="t20-d-kicker"><span class="t20-kind t20-kind-' + esc(f.kindKey) + '">' + esc(pick(f.kindKo, f.kindEn)) + "</span> " +
            '<span>' + esc(kindLabel) + "</span></div>" +
          '<h3 class="t20-d-name">' + esc(pick(f.ko, f.short)) +
            '<span class="t20-d-legal">' + esc(f.en) + (f.filingManager && f.filingManager !== f.en ? " · " + esc(f.filingManager) : "") + "</span></h3>" +
          '<div class="t20-d-mgr"><b>' + esc(pick(f.managerKo, f.managerEn)) + "</b> · " + esc(pick(f.roleKo, f.roleEn)) + "</div>" +
          '<p class="t20-d-note">' + esc(pick(f.mgrNoteKo, f.mgrNoteEn)) + "</p>" +
        "</div>" +
        '<a class="btn ghost small t20-edgar" href="' + esc(f.secUrl) + '" target="_blank" rel="noopener">' + esc(T("t20.edgar13f")) + "</a>" +
      "</div>" +

      '<div class="t20-stats">' +
        '<div class="t20-stat"><span class="l">' + esc(T("t20.stat.value")) + '</span><span class="v">' + money(f.total) +
          '</span><span class="s">' + esc(T("t20.stat.valueSub", { prev: money(f.prevTotal), qoq: pct(q, true) })) + "</span></div>" +
        '<div class="t20-stat"><span class="l">' + esc(T("t20.stat.qoq")) + '</span><span class="v ' + qcls + '">' + pct(q, true) +
          '</span><span class="s">' + esc(T("t20.stat.qoqSub", { delta: money(delta, true) })) + "</span></div>" +
        '<div class="t20-stat"><span class="l">' + esc(T("t20.stat.positions")) + '</span><span class="v">' + num(f.nPos) +
          '</span><span class="s">' + esc(T("t20.stat.positionsSub", { stocks: num(f.nPos), opts: num(f.nOpt) })) + "</span></div>" +
        '<div class="t20-stat"><span class="l">' + esc(T("t20.stat.changes")) + '</span><span class="v">' + num(f.nAdd) + " / " + num(f.nTrim) +
          '</span><span class="s">' + esc(T("t20.stat.changesSub", { add: num(f.nAdd), trim: num(f.nTrim) })) + "</span></div>" +
        '<div class="t20-stat"><span class="l">' + esc(T("t20.stat.newExit")) + '</span><span class="v">' + num(f.nNew) + " / " + num(f.nExit) +
          '</span><span class="s">' + esc(T("t20.stat.newExitSub", { n: num(f.nNew), x: num(f.nExit) })) + "</span></div>" +
        '<div class="t20-stat"><span class="l">' + esc(T("t20.stat.filed")) + '</span><span class="v t20-v-sm">' + esc(U && U.longDate ? U.longDate(f.filed) : f.filed) +
          '</span><span class="s">' + esc(T("t20.stat.filedSub", { period: isoPeriod(f.period), cik: f.cik })) + "</span></div>" +
      "</div>" +
      '<p class="t20-filer">' + esc(T("t20.filer", { manager: f.filingManager, cik: f.cik, accession: f.accession })) + "</p>" +

      holdingsHtml(f) +

      '<div class="t20-cols">' +
        '<div class="t20-sec"><div class="t20-sec-head"><h4>' + esc(T("t20.increases")) + '</h4><span class="t20-hint">' + esc(T("t20.hintEstTrade")) + "</span></div>" +
          miniList(f.buys, "buy") + "</div>" +
        '<div class="t20-sec"><div class="t20-sec-head"><h4>' + esc(T("t20.decreases")) + '</h4><span class="t20-hint">' + esc(T("t20.hintEstTrade")) + "</span></div>" +
          miniList(f.sells, "sell") + "</div>" +
      "</div>" +

      '<div class="t20-cols">' +
        '<div class="t20-sec"><div class="t20-sec-head"><h4>' + esc(T("t20.newPositions")) + "</h4></div>" +
          miniList(f.newpos, "new") + "</div>" +
        '<div class="t20-sec"><div class="t20-sec-head"><h4>' + esc(T("t20.exited")) + '</h4><span class="t20-hint">' + esc(T("t20.hintPrevValue")) + "</span></div>" +
          miniList(f.closed, "closed") + "</div>" +
      "</div>" +

      recentHtml(f);
  }

  function syncBody() {
    const body = document.getElementById("t20-body");
    if (!body) return;
    body.classList.toggle("detail-open", !!state.detailOpen);
    if (state.detailOpen) {
      const detail = document.getElementById("t20-detail");
      if (detail) detail.scrollTop = 0;
    }
  }

  function renderAll() {
    if (!state.data) {
      if (state.error) renderError(); else renderLoading();
      return;
    }
    renderPills();
    renderAsOf();
    renderSummary();
    renderList();
    renderDetail();
    syncBody();
  }

  /* ---------------------------------------------------------------- events */
  function selectFirm(id, openOnMobile) {
    state.selected = id;
    state.detailOpen = !!openOnMobile;
    const rows = document.querySelectorAll("#t20-list .t20-row");
    Array.prototype.forEach.call(rows, function (r) {
      const on = r.getAttribute("data-t20-id") === id;
      r.classList.toggle("active", on);
      r.setAttribute("aria-pressed", on ? "true" : "false");
    });
    renderDetail();
    syncBody();
  }

  function onOverlayClick(ev) {
    const t = ev.target;
    if (!t || !t.closest) return;
    if (t.closest("[data-t20-close]")) { ev.preventDefault(); close(); return; }
    const pill = t.closest("[data-t20-filter]");
    if (pill) {
      state.filter = pill.getAttribute("data-t20-filter");
      renderPills();
      renderList();
      renderDetail();
      syncBody();
      return;
    }
    const row = t.closest("[data-t20-id]");
    if (row) { selectFirm(row.getAttribute("data-t20-id"), true); return; }
    if (t.closest("[data-t20-back]")) { state.detailOpen = false; syncBody(); }
  }

  function onKeydown(ev) {
    const ov = document.getElementById("t20-overlay");
    if (!ov || ov.hidden) return;
    if (ev.key === "Escape") { ev.preventDefault(); close(); return; }
    if (ev.key !== "Tab") return;
    const panel = ov.querySelector(".t20-panel");
    if (!panel) return;
    const all = Array.prototype.slice.call(panel.querySelectorAll(FOCUSABLE));
    const visible = all.filter(function (el) { return el.offsetParent !== null || el === document.activeElement; });
    if (!visible.length) return;
    const first = visible[0], last = visible[visible.length - 1];
    if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
    else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
  }

  /* ------------------------------------------------------------- open/close */
  function open() {
    build();
    const ov = document.getElementById("t20-overlay");
    if (!ov) return;
    if (!ov.hidden) return;
    state.lastFocus = document.activeElement;
    ov.hidden = false;
    document.body.classList.add("t20-open");
    if (I && I.apply) I.apply();
    if (state.data) renderAll(); else { renderLoading(); load().then(renderAll); }
    const closeBtn = document.getElementById("t20-close");
    if (closeBtn) closeBtn.focus();
  }

  function close() {
    const ov = document.getElementById("t20-overlay");
    if (!ov || ov.hidden) return;
    ov.hidden = true;
    document.body.classList.remove("t20-open");
    if (state.lastFocus && document.contains(state.lastFocus) && typeof state.lastFocus.focus === "function") {
      state.lastFocus.focus();
    }
    if (location.hash === "#top20") {
      try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
    }
  }

  function bind() {
    if (state.bound) return;
    state.bound = true;
    document.addEventListener("click", function (ev) {
      const t = ev.target;
      if (!t || !t.closest) return;
      const trigger = t.closest("[data-top20-open], a[href='#top20']");
      if (!trigger) return;
      ev.preventDefault();
      open();
    });
    window.addEventListener("hashchange", function () {
      if (location.hash === "#top20") open();
    });
    document.addEventListener("fdw:lang", function () {
      const ov = document.getElementById("t20-overlay");
      if (ov && !ov.hidden) renderAll();
    });
  }

  function boot() {
    bind();
    if (location.hash === "#top20" || /[?&]top20=1(&|$)/.test(location.search)) open();
  }

  window.FDWTop20 = { open: open, close: close };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
