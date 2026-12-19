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
    syncDrawerSnap();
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
    const links = Array.prototype.slice.call(document.querySelectorAll(".side-menu .sm-link, .app-side .sm-link, .menu-drawer .md-link"));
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

  /* ---------- always-visible menu (<=1120px): fixed ☰ button + slide-over drawer ---------- */
  let menuFab = null, menuDrawer = null, menuBackdrop = null, menuSnap = null, menuLastFocus = null;

  function mk(tag, attrs, html) {
    const node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    }
    if (html !== undefined) node.innerHTML = html;
    return node;
  }

  function menuSourceLinks() {
    return Array.prototype.slice.call(document.querySelectorAll(".side-menu .sm-nav .sm-link, .app-side .sm-nav .sm-link"));
  }

  function applyI18n() { if (I && I.apply) I.apply(); }

  function syncDrawerSnap() {
    if (!menuSnap) return;
    const src = document.querySelector(".app-side [data-side-snapshot]");
    let rows = "";
    if (src) {
      const list = src.querySelectorAll(".sm-snap-row");
      if (list.length) {
        rows = '<div class="sm-snap">';
        Array.prototype.forEach.call(list, function (r) {
          rows += '<a class="sm-snap-row" href="' + esc(r.getAttribute("href") || "") + '">' + r.innerHTML + "</a>";
        });
        rows += "</div>";
      } else {
        rows = '<div class="sm-snap-load">' + esc(t("side.loading")) + "</div>";
      }
    }
    menuSnap.innerHTML = '<div class="md-section-title" data-i18n="side.appHead">Today\'s data modules</div>' + rows;
    applyI18n();
  }

  function buildMenu() {
    if (document.getElementById("menu-fab")) return;
    const links = menuSourceLinks();
    if (!links.length) return;

    menuFab = mk("button", {
      type: "button", id: "menu-fab", class: "menu-fab",
      "aria-controls": "menu-drawer", "aria-expanded": "false",
      "aria-label": "Open menu", "data-i18n": "menu.aria", "data-i18n-attr": "aria-label"
    }, '<span class="menu-fab-ic" aria-hidden="true">☰</span><span data-i18n="menu.open">Menu</span>');

    menuBackdrop = mk("div", { class: "menu-backdrop", "data-menu-backdrop": "", "aria-hidden": "true" });
    menuBackdrop.hidden = true;

    menuDrawer = mk("aside", {
      class: "menu-drawer", id: "menu-drawer", role: "dialog", "aria-modal": "true",
      "aria-labelledby": "menu-drawer-title"
    });
    menuDrawer.hidden = true;

    const head = mk("div", { class: "md-head" });
    head.appendChild(mk("div", { class: "md-title", id: "menu-drawer-title", "data-i18n": "menu.title" }, "Menu"));
    head.appendChild(mk("button", {
      type: "button", class: "md-close", "data-menu-close": "",
      "aria-label": "Close menu", "data-i18n": "menu.close", "data-i18n-attr": "aria-label"
    }, "✕"));
    menuDrawer.appendChild(head);

    const body = mk("div", { class: "md-body" });
    if (document.querySelector(".app-side")) {
      menuSnap = mk("div", { class: "md-snap-block", "data-menu-snap": "" });
      body.appendChild(menuSnap);
    }
    body.appendChild(mk("div", { class: "md-section-title", "data-i18n": "menu.sections" }, "Sections"));
    const nav = mk("nav", { class: "md-nav", "aria-label": "Page sections", "data-i18n": "menu.sections", "data-i18n-attr": "aria-label" });
    links.forEach(function (a) {
      const href = a.getAttribute("href") || "";
      const numEl = a.querySelector(".sm-n");
      const labelEl = a.querySelector("[data-i18n]");
      const key = labelEl ? labelEl.getAttribute("data-i18n") : "";
      let enHtml = labelEl ? labelEl.innerHTML : "";
      if (labelEl && labelEl.dataset && labelEl.dataset.enHtml !== undefined) enHtml = labelEl.dataset.enHtml;
      const link = mk("a", { class: "md-link" + (a.classList.contains("active") ? " active" : ""), href: href });
      link.innerHTML = '<span class="sm-n" aria-hidden="true">' + esc(numEl ? numEl.textContent : "") + "</span>" +
        (key ? '<span data-i18n="' + esc(key) + '">' + enHtml + "</span>" : "<span>" + enHtml + "</span>");
      nav.appendChild(link);
    });
    body.appendChild(nav);
    if (menuSnap) syncDrawerSnap();
    menuDrawer.appendChild(body);

    const srcFoot = document.querySelector(".side-menu .sm-foot, .app-side .sm-foot");
    let footKey = "side.note";
    let footEn = "Public SEC & market data only · Not investment advice";
    if (srcFoot) {
      footKey = srcFoot.getAttribute("data-i18n") || footKey;
      footEn = (srcFoot.dataset && srcFoot.dataset.enHtml !== undefined) ? srcFoot.dataset.enHtml : srcFoot.innerHTML;
    }
    menuDrawer.appendChild(mk("div", { class: "md-foot", "data-i18n": footKey }, footEn));

    document.body.appendChild(menuFab);
    document.body.appendChild(menuBackdrop);
    document.body.appendChild(menuDrawer);

    menuFab.addEventListener("click", openMenu);
    menuBackdrop.addEventListener("click", closeMenu);
    head.querySelector("[data-menu-close]").addEventListener("click", closeMenu);
    menuDrawer.addEventListener("click", function (ev) {
      const target = ev.target;
      const link = target && target.closest ? target.closest("a") : null;
      if (link) closeMenu();
    });
    document.addEventListener("keydown", onMenuKeydown);
    if (window.matchMedia) {
      const mq = window.matchMedia("(min-width: 1121px)");
      const onChange = function (ev) { if (ev.matches) closeMenu(); };
      if (mq.addEventListener) mq.addEventListener("change", onChange);
      else if (mq.addListener) mq.addListener(onChange);
    }
    applyI18n();
  }

  function openMenu() {
    if (!menuDrawer) return;
    menuLastFocus = document.activeElement;
    menuBackdrop.hidden = false;
    menuDrawer.hidden = false;
    document.body.classList.add("menu-open");
    if (menuFab) menuFab.setAttribute("aria-expanded", "true");
    const btn = menuDrawer.querySelector(".md-close");
    if (btn) btn.focus();
  }

  function closeMenu() {
    if (!menuDrawer || menuDrawer.hidden) return;
    menuDrawer.hidden = true;
    menuBackdrop.hidden = true;
    document.body.classList.remove("menu-open");
    if (menuFab) {
      menuFab.setAttribute("aria-expanded", "false");
      if (menuLastFocus && menuLastFocus !== document.body && document.contains(menuLastFocus) && typeof menuLastFocus.focus === "function") menuLastFocus.focus();
      else menuFab.focus();
    }
  }

  function onMenuKeydown(ev) {
    if (!menuDrawer || menuDrawer.hidden) return;
    if (ev.key === "Escape") { ev.preventDefault(); closeMenu(); return; }
    if (ev.key === "Tab") {
      const list = menuDrawer.querySelectorAll('a[href], button:not([disabled])');
      if (!list.length) return;
      const first = list[0], last = list[list.length - 1];
      if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
      else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
    }
  }

  document.addEventListener("fdw:lang", render);

  function boot() {
    buildMenu();
    render();
    load();
    initSpy();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
