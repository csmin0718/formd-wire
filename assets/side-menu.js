/* FormD Wire — renewed right-side data menu (2026-12-19).
   Shared by index.html (sticky side menu + mobile chip bar) and app.html
   (feed page right-side menu). Fills the compact "today's data" snapshot
   from data/market-report.json and data/meta.json — public SEC & market
   facts only (no recommendations, no watchlists, no buy/sell signals).
   Also highlights the menu link of the section currently in view. */
(function () {
  const I = window.FDWI18n;
  const U = window.FDWUtil;
  let report = null;
  let meta = null;
  let failed = false;
  let started = false;

  function t(key, vars) { return I ? I.t(key, vars) : key; }
  function isKo() { return I ? I.getLang() === "ko" : false; }
  function esc(s) {
    return String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmtB(v) {
    if (v === null || v === undefined || Number.isNaN(v)) return "—";
    const a = Math.abs(v);
    if (a >= 1e12) return "$" + (a / 1e12).toFixed(2) + "T";
    if (a >= 1e11) return "$" + (a / 1e9).toFixed(1) + "B";
    if (a >= 1e9) return "$" + (a / 1e9).toFixed(2) + "B";
    if (a >= 1e6) return "$" + (a / 1e6).toFixed(1) + "M";
    return "$" + Math.round(a);
  }
  function num2(v) {
    const n = Number(v);
    if (Number.isNaN(n)) return "—";
    return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function money(v) {
    if (U && U.money) return U.money(v);
    return fmtB(v);
  }
  function num(v) {
    if (U && U.num) return U.num(v);
    return String(v);
  }

  function row(base, id, label, value) {
    return '<a class="sm-snap-row" href="' + esc(base + "#" + id) + '">' +
      '<span class="sm-snap-l">' + esc(label) + "</span>" +
      '<span class="sm-snap-v">' + esc(value) + "</span></a>";
  }

  function render() {
    const box = document.querySelector("[data-side-snapshot]");
    if (!box) return;
    if (failed && !report && !meta) { box.innerHTML = ""; return; }
    const base = box.getAttribute("data-base") || "";
    let out = "";

    if (report && report.sec_13f && report.sec_13f.filers && report.sec_13f.filers.length) {
      const f = report.sec_13f.filers.filter(function (x) { return x.id === "blackrock"; })[0] || report.sec_13f.filers[0];
      const top = (f.holdings && f.holdings[0]) ? f.holdings[0].ticker : "—";
      out += row(base, "sec-13f", t("side.snap13fLabel"), t("side.snap13fValue", { value: fmtB(f.total_value), ticker: top }));
    }
    if (report && report.futures_options) {
      const fo = report.futures_options;
      const es = (fo.futures || []).filter(function (x) { return x.code === "ES"; })[0];
      const nq = (fo.futures || []).filter(function (x) { return x.code === "NQ"; })[0];
      if (es && nq) out += row(base, "futures-options", t("side.snapFuturesLabel"), t("side.snapFuturesValue", { es: num2(es.settle), nq: num2(nq.settle) }));
    }
    if (report && report.futures_options && report.futures_options.vix) {
      const v = report.futures_options.vix;
      out += row(base, "futures-options", t("side.snapVixLabel"), t("side.snapVixValue", { vix: Number(v.value).toFixed(2), chg: v.change }));
    }
    if (meta && meta.stats) {
      out += row(base, "vc-pe-flows", t("side.snapVcpeLabel"), t("side.snapVcpeValue", { n: num(meta.stats.filings_total), cap: money(meta.stats.stated_capital) }));
    }
    if (report && report.catalysts_options && report.catalysts_options.options_flow) {
      const of = report.catalysts_options.options_flow;
      const fg = of.fear_greed ? Math.round(Number(of.fear_greed.score)) : "—";
      let pc = "—";
      (of.cboe_ratios || []).forEach(function (r) { if (r.key === "total") pc = Number(r.value).toFixed(2); });
      out += row(base, "catalysts-options", t("side.snapCatLabel"), t("side.snapCatValue", { fg: fg, pc: pc }));
    }

    box.innerHTML = out || '<div class="sm-snap-load">' + esc(t("side.loading")) + "</div>";
  }

  function load() {
    if (started) return;
    started = true;
    const p1 = fetch("data/market-report.json", { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (j) { report = j; })
      .catch(function () {});
    const p2 = fetch("data/meta.json", { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (j) { meta = j; })
      .catch(function () {});
    Promise.all([p1, p2]).then(function () {
      if (!report && !meta) failed = true;
      render();
    });
  }

  function initSpy() {
    const links = Array.prototype.slice.call(document.querySelectorAll(".side-menu .sm-link, .app-side .sm-link"));
    if (!links.length || typeof IntersectionObserver === "undefined") return;
    const map = {};
    links.forEach(function (a) {
      const href = a.getAttribute("href") || "";
      if (href.charAt(0) !== "#") return;
      const id = href.slice(1);
      const el = document.getElementById(id);
      if (el) map[id] = (map[id] || []).concat([a]);
    });
    const ids = Object.keys(map);
    if (!ids.length) return;
    function activate(id) {
      links.forEach(function (a) { a.classList.remove("active"); });
      (map[id] || []).forEach(function (a) { a.classList.add("active"); });
    }
    const obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) activate(en.target.id); });
    }, { rootMargin: "-45% 0px -50% 0px", threshold: 0 });
    ids.forEach(function (id) { obs.observe(document.getElementById(id)); });
  }

  document.addEventListener("fdw:lang", render);

  function boot() {
    render();
    load();
    initSpy();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
