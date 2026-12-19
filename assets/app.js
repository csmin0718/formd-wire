/* ==========================================================================
   FormD Wire — capital-flow feed application (vanilla JS, no build step)
   Language-aware: English default, Korean via FDWI18n.
   ========================================================================== */
(function () {
  const U = window.FDWUtil;
  const B = window.FDWBilling;
  const I = window.FDWI18n;
  const T = (key, vars) => (I ? I.t(key, vars) : key);
  const cfg = window.FDW || {};
  const FREE_LIMIT = cfg.freeRowLimit || 12;
  const LICENSE_STORE = "fdw:license";
  const LICENSE_ENDPOINT = cfg.licenseApi || "https://api.polar.sh/v1/customer-portal/license-keys/validate";

  const state = {
    data: null,
    q: "",
    seg: "all",
    strategies: new Set(),
    stateCode: "",
    size: "",
    flags: new Set(),
    sort: { key: "filed", dir: "desc" },
    page: 1,
    perPage: 25,
    open: null,
    watch: new Set(loadWatch()),
  };

  function loadWatch() {
    try { return JSON.parse(localStorage.getItem("fdw:watch") || "[]"); } catch (e) { return []; }
  }
  function saveWatch() {
    try { localStorage.setItem("fdw:watch", JSON.stringify(Array.from(state.watch))); } catch (e) {}
  }
  const isPro = () => (window.FDWBilling ? window.FDWBilling.isPro() : false);

  /* ------------------------------------------------------------- license */
  // Polar issues a license key for every Pro and Studio purchase (License Key
  // benefit). The key is checked against Polar's public, unauthenticated
  // customer-portal endpoint — nothing secret lives in this static site.
  function loadLicense() {
    try { return localStorage.getItem(LICENSE_STORE) || ""; } catch (e) { return ""; }
  }
  function saveLicense(key) {
    try {
      if (key) localStorage.setItem(LICENSE_STORE, key);
      else localStorage.removeItem(LICENSE_STORE);
    } catch (e) {}
  }
  function normalizeKey(raw) {
    return String(raw || "").trim().toUpperCase().replace(/\s+/g, "");
  }
  function maskKey(key) {
    if (!key) return "";
    const parts = key.split("-");
    return parts.length > 1
      ? parts[0] + "-" + parts.slice(1).map(() => "••••").join("-")
      : key.slice(0, 4) + "••••";
  }
  function validateWithBenefit(key, benefitId) {
    const polar = cfg.polar || {};
    if (!polar.organizationId || !benefitId) return Promise.resolve({ ok: false, reason: "not_configured" });
    return fetch(LICENSE_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: key, organization_id: polar.organizationId, benefit_id: benefitId }),
    }).then((res) => {
      if (res.status === 404) return { ok: false, reason: "not_found" };
      if (!res.ok) return { ok: false, reason: "http", status: res.status };
      return res.json().then((data) =>
        data && data.status === "granted" ? { ok: true, data: data } : { ok: false, reason: "not_found" }
      );
    }).catch(() => ({ ok: false, reason: "network" }));
  }
  // Studio keys are checked first, then Pro keys. An invalid, revoked or
  // expired key answers 404 from the public endpoint.
  function validateLicenseKey(key) {
    const polar = cfg.polar || {};
    return validateWithBenefit(key, polar.studioBenefitId).then((studio) => {
      if (studio.ok) return { ok: true, plan: "studio", data: studio.data };
      if (studio.reason === "network" || studio.reason === "not_configured") return studio;
      return validateWithBenefit(key, polar.proBenefitId).then((pro) => {
        if (pro.ok) return { ok: true, plan: "pro", data: pro.data };
        return pro;
      });
    });
  }
  function licenseErrorText(result) {
    if (result.reason === "network") return T("app.license.network");
    if (result.reason === "http") return T("app.license.error", { status: result.status });
    if (result.reason === "not_configured") return T("app.license.error", { status: "config" });
    return T("app.license.invalid");
  }
  function openLicenseModal() {
    const plan = B.getPlan();
    const active = plan === "pro" || plan === "studio";
    const saved = loadLicense();
    const activeLine = active && saved
      ? '<p class="hero-note" style="margin:0 0 12px">' +
        U.esc(T("app.license.active", { plan: T(plan === "studio" ? "app.planStudio" : "app.planPro"), key: maskKey(saved) })) + "</p>"
      : "";
    B.modal({
      title: T("app.license.title"),
      body: activeLine +
        "<p>" + U.esc(T("app.license.hint")) + "</p>" +
        '<input id="license-key-input" class="search" type="text" style="width:100%;font-family:var(--mono);letter-spacing:.02em" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="' +
        U.esc(T("app.license.placeholder")) + '" value="' + U.esc(saved) + '">' +
        '<p id="license-error" role="alert" style="display:none;color:var(--up);margin:10px 0 0;font-size:13px"></p>' +
        '<p class="hero-note" style="margin:10px 0 0">' + U.esc(T("app.license.help", { email: cfg.contact || "" })) + "</p>",
      actions:
        '<button class="btn accent" type="button" id="license-submit">' + U.esc(T("app.license.submit")) + "</button>" +
        '<button class="btn ghost" type="button" data-close="1">' + U.esc(T("billing.closeBtn")) + "</button>",
    });
    const input = document.getElementById("license-key-input");
    const submit = document.getElementById("license-submit");
    const errBox = document.getElementById("license-error");
    if (!input || !submit) return;
    let busy = false;
    const showError = (msg) => { errBox.textContent = msg || ""; errBox.style.display = msg ? "" : "none"; };
    const run = () => {
      if (busy) return;
      const key = normalizeKey(input.value);
      if (!key) { showError(T("app.license.empty")); input.focus(); return; }
      busy = true;
      showError("");
      const label = submit.textContent;
      submit.disabled = true;
      submit.textContent = T("app.license.checking");
      validateLicenseKey(key).then((result) => {
        busy = false;
        submit.disabled = false;
        submit.textContent = label;
        if (!result.ok) { showError(licenseErrorText(result)); input.focus(); return; }
        saveLicense(key);
        B.closeModal();
        B.setPlan(result.plan);
        B.toast(T("app.license.unlocked", { plan: T(result.plan === "studio" ? "app.planStudio" : "app.planPro") }), 3600);
        render();
      });
    };
    submit.addEventListener("click", run);
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); run(); } });
    input.focus();
    input.select();
  }
  // Re-check a saved key in the background on load; a cancelled or expired
  // subscription answers 404 and drops the browser back to the Free tier.
  function revalidateSavedLicense() {
    const key = loadLicense();
    const current = B.getPlan();
    if (!key) {
      if (!cfg.demoMode && (current === "pro" || current === "studio")) {
        B.setPlan("free");
        render();
      }
      return;
    }
    if (current !== "pro" && current !== "studio") return;
    validateLicenseKey(key).then((result) => {
      if (result.ok) {
        if (result.plan !== current) { B.setPlan(result.plan); render(); }
        return;
      }
      if (result.reason === "not_found") {
        saveLicense("");
        B.setPlan("free");
        render();
        B.toast(T("app.license.expired"), 4200);
      }
      // network / server errors: keep the current plan and retry on the next load.
    });
  }

  // Direct link for customers: app.html?license=1 (or app.html#license) opens
  // the license key modal on load, unless this browser is already unlocked.
  function licenseRequestedInUrl() {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.has("license")) {
        const v = String(params.get("license") || "").trim().toLowerCase();
        if (v !== "0" && v !== "false" && v !== "no") return true;
      }
    } catch (e) {}
    return /^#license(?:$|[=&?])/i.test(window.location.hash || "");
  }
  function openLicenseFromUrl() {
    if (!licenseRequestedInUrl()) return;
    if (isPro()) return;
    openLicenseModal();
  }

  /* ---------------------------------------------------------------- data */
  function boot() {
    openLicenseFromUrl();
    fetch("data/data.json", { cache: "no-store" })
      .then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then((data) => {
        state.data = data;
        hydrateSelects();
        bindEvents();
        render();
        revalidateSavedLicense();
      })
      .catch((err) => {
        document.getElementById("rows").innerHTML =
          '<tr><td colspan="9" class="empty">' + T("app.errorLoad", { msg: U.esc(err.message) }) + "</td></tr>";
      });
  }

  function hydrateSelects() {
    const meta = state.data.meta || {};
    const chip = document.getElementById("window-chip");
    if (chip && meta.window_start) {
      chip.textContent = T("app.chipWindow", {
        start: U.shortDate(meta.window_start),
        end: U.shortDate(meta.window_end),
        n: U.num((state.data.stats || {}).filings_total)
      });
    }
    const strategies = {};
    state.data.offerings.forEach((r) => {
      if (!r.is_pooled) return;
      strategies[r.strategy] = (strategies[r.strategy] || 0) + 1;
    });
    const list = document.getElementById("strategy-list");
    list.innerHTML = Object.keys(strategies)
      .sort((a, b) => strategies[b] - strategies[a])
      .slice(0, 9)
      .map(
        (s) =>
          '<label class="check"><input type="checkbox" data-strategy="' + U.esc(s) + '">' +
          U.esc(U.strategyLabel(s)) + '<span class="count">' + strategies[s] + "</span></label>"
      )
      .join("");
    document.querySelectorAll("[data-strategy]").forEach((input) => {
      if (state.strategies.has(input.getAttribute("data-strategy"))) input.checked = true;
    });

    const states = {};
    state.data.offerings.forEach((r) => { if (r.state) states[r.state] = (states[r.state] || 0) + 1; });
    const sel = document.getElementById("state");
    if (sel) {
      sel.innerHTML = '<option value="">' + U.esc(T("app.state.all")) + "</option>";
      Object.keys(states)
        .sort((a, b) => states[b] - states[a])
        .forEach((code) => {
          const opt = document.createElement("option");
          opt.value = code;
          opt.textContent = T("app.stateOption", { code: code, n: states[code] });
          sel.appendChild(opt);
        });
      sel.value = state.stateCode;
    }
  }

  /* ------------------------------------------------------------- filters */
  function sizeMatch(r) {
    if (!state.size) return true;
    if (state.size === "unstated") return !r.offering;
    const [lo, hi] = state.size.split("-");
    const value = r.offering || 0;
    return value >= Number(lo) && (hi === "" || value < Number(hi));
  }

  function passes(r) {
    if (state.seg === "pooled" && !r.is_pooled) return false;
    if (state.seg === "operating" && r.is_pooled) return false;
    if (state.strategies.size && !state.strategies.has(r.strategy)) return false;
    if (state.stateCode && r.state !== state.stateCode) return false;
    if (!sizeMatch(r)) return false;
    if (state.flags.has("first") && !r.first_time) return false;
    if (state.flags.has("506c") && (r.exemptions || []).indexOf("506C") < 0) return false;
    if (state.flags.has("marketer") && !r.has_external_marketer) return false;
    if (state.flags.has("pending") && !r.first_sale_pending) return false;
    if (state.flags.has("tierA") && r.tier !== "A") return false;
    if (state.flags.has("fresh") && (r.sold || 0) > 0) return false;
    if (document.getElementById("only-watch").checked && !state.watch.has(r.accession)) return false;
    if (state.q) {
      const hay = [r.entity_name, r.principal, r.city, r.state, r.strategy, r.manager_key, (r.persons || []).map((p) => p.name).join(" ")]
        .filter(Boolean).join(" ").toLowerCase();
      if (hay.indexOf(state.q.toLowerCase()) < 0) return false;
    }
    return true;
  }

  function filtered() {
    const rows = (state.data.offerings || []).filter(passes);
    const { key, dir } = state.sort;
    const mul = dir === "asc" ? 1 : -1;
    rows.sort((a, b) => {
      let x, y;
      if (key === "name") { x = a.entity_name || ""; y = b.entity_name || ""; return x.localeCompare(y) * mul; }
      if (key === "strategy") { x = a.strategy || ""; y = b.strategy || ""; return x.localeCompare(y) * mul; }
      if (key === "filed") { x = a.filed || ""; y = b.filed || ""; return (x < y ? -1 : x > y ? 1 : 0) * mul; }
      x = a[key] === null || a[key] === undefined ? null : a[key];
      y = b[key] === null || b[key] === undefined ? null : b[key];
      if (x === null && y === null) return 0;
      if (x === null) return 1; // unstated amounts always sit at the bottom
      if (y === null) return -1;
      return (x - y) * mul;
    });
    return rows;
  }

  /* -------------------------------------------------------------- render */
  function render() {
    if (!state.data) return;
    const rows = filtered();
    renderKpis(rows);
    renderTrend();
    renderMix(rows);
    renderTable(rows);
    renderRailSummary(rows);
    renderFilterToggle(rows);
    document.getElementById("watch-count").textContent = state.watch.size;
    document.getElementById("plan-chip").textContent = isPro()
      ? T(window.FDWBilling.getPlan() === "studio" ? "app.planStudio" : "app.planPro")
      : T("app.planFree");
    document.getElementById("upgrade-btn").style.display = isPro() ? "none" : "";
    renderBanner();
    const meta = state.data.meta || {};
    document.getElementById("foot-note").textContent = T("app.footNote", {
      start: U.longDate(meta.window_start),
      end: U.longDate(meta.window_end),
      time: U.dateTime(meta.generated_at)
    });
  }

  function renderBanner() {
    const host = document.getElementById("preview-banner");
    if (!isPro()) { host.innerHTML = ""; return; }
    // A license-unlocked plan is not a preview: show a plain status line and
    // no "Turn off" button (that would drop the plan without clearing the key).
    if (loadLicense()) {
      host.innerHTML = T("app.bannerLicense", {
        plan: T(B.getPlan() === "studio" ? "app.planStudio" : "app.planPro")
      });
      return;
    }
    host.innerHTML = T("app.banner");
    const btn = document.getElementById("stop-preview");
    if (btn) {
      btn.textContent = T("app.bannerOff");
      btn.addEventListener("click", () => { B.setPlan("free"); render(); });
    }
  }

  function renderKpis(rows) {
    const funds = rows.filter((r) => r.is_pooled);
    const capital = rows.reduce((s, r) => s + (r.offering || 0), 0);
    const firstTime = rows.filter((r) => r.first_time).length;
    const general = rows.filter((r) => (r.exemptions || []).indexOf("506C") >= 0).length;
    const tierA = rows.filter((r) => r.tier === "A").length;
    const cells = [
      [T("app.kpi.funds"), U.num(funds.length), T("app.kpi.fundsSub", { n: U.num(rows.length) })],
      [T("app.kpi.capital"), U.money(capital), T("app.kpi.capitalSub")],
      [T("app.kpi.first"), U.num(firstTime), T("app.kpi.firstSub")],
      [T("app.kpi.general"), U.num(general), T("app.kpi.generalSub")],
      [T("app.kpi.tierA"), U.num(tierA), T("app.kpi.tierASub")],
    ];
    document.getElementById("kpis").innerHTML = cells
      .map((c) => '<div class="kpi"><div class="label">' + c[0] + '</div><div class="value">' + c[1] +
        '</div><div class="sub">' + c[2] + "</div></div>")
      .join("");
  }

  function renderTrend() {
    const trend = (state.data.trend || []).slice(-14);
    const host = document.getElementById("trend");
    if (!trend.length) { host.innerHTML = ""; return; }
    const max = Math.max.apply(null, trend.map((t) => t.filings));
    host.innerHTML = trend
      .map((t) => {
        const d = new Date(t.date + "T00:00:00Z");
        const weekend = d.getUTCDay() === 0 || d.getUTCDay() === 6;
        const h = Math.max(2, Math.round((t.filings / max) * 100));
        return '<div class="bar' + (weekend ? " weekend" : "") + '" style="height:' + h +
          '%" title="' + U.esc(T("app.trendTitle", { date: t.date, n: t.filings })) + '"></div>';
      })
      .join("");
    document.getElementById("trend-start").textContent = U.shortDate(trend[0].date);
    document.getElementById("trend-end").textContent = U.shortDate(trend[trend.length - 1].date);
    const avg = Math.round(trend.reduce((s, t) => s + t.filings, 0) / trend.length);
    document.getElementById("trend-note").textContent = T("app.trendNote", { avg: avg });
  }

  function renderMix(rows) {
    const counts = {};
    rows.filter((r) => r.is_pooled).forEach((r) => {
      const slot = counts[r.strategy] || (counts[r.strategy] = { count: 0, capital: 0 });
      slot.count += 1;
      slot.capital += r.offering || 0;
    });
    const items = Object.keys(counts).map((k) => ({ label: k, count: counts[k].count, capital: counts[k].capital }))
      .sort((a, b) => b.count - a.count).slice(0, 6);
    const max = items.length ? items[0].count : 1;
    document.getElementById("mix").innerHTML = items.length
      ? items.map((i) =>
          '<div class="mix-row"><div><div style="font-size:13px">' + U.esc(U.strategyLabel(i.label)) + "</div>" +
          '<div class="mix-bar"><i style="width:' + Math.round((i.count / max) * 100) + '%"></i></div></div>' +
          '<div class="mix-count">' + i.count + "</div>" +
          '<div class="mix-cap">' + U.money(i.capital) + "</div></div>").join("")
      : '<p class="hero-note">' + U.esc(T("app.mixEmpty")) + "</p>";
  }

  function signalBadges(r) {
    const out = [];
    if (r.first_time) out.push('<span class="badge flag">' + U.esc(T("app.badge.first")) + "</span>");
    if ((r.exemptions || []).indexOf("506C") >= 0) out.push('<span class="badge flag warm">' + U.esc(T("app.badge.506c")) + "</span>");
    if (r.has_external_marketer) out.push('<span class="badge flag cool">' + U.esc(T("app.badge.marketer")) + "</span>");
    if (r.first_sale_pending) out.push('<span class="badge flag cool">' + U.esc(T("app.badge.pending")) + "</span>");
    return out.join(" ");
  }

  function renderTable(rows) {
    const tbody = document.getElementById("rows");
    const gate = document.getElementById("gate");
    const pager = document.getElementById("pager");
    gate.innerHTML = "";
    pager.innerHTML = "";
    const pro = isPro();
    const limit = pro ? rows.length : Math.min(rows.length, FREE_LIMIT);
    const start = pro ? (state.page - 1) * state.perPage : 0;
    const end = pro ? Math.min(start + state.perPage, rows.length) : limit;
    const pageRows = rows.slice(start, end);

    document.getElementById("result-count").textContent = T("app.resultCount", { n: U.num(rows.length) });
    document.getElementById("sort-note").textContent =
      T("app.sortNote", { label: T("app.sort." + state.sort.key), arrow: state.sort.dir === "desc" ? "↓" : "↑" });

    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="9" class="empty">' + U.esc(T("app.empty")) + "</td></tr>";
      gate.innerHTML = "";
      pager.innerHTML = "";
      return;
    }

    tbody.innerHTML = pageRows
      .map((r) => {
        const star = state.watch.has(r.accession);
        const name = '<div class="name-line"><span class="name">' + U.esc(r.entity_name) + "</span></div>" +
          '<div class="meta-line">' + U.esc([r.city, r.state].filter(Boolean).join(", ")) +
          (r.is_pooled ? "" : " · " + U.esc(U.industryLabel(r.industry_group || ""))) + "</div>";
        const left = r.offering ? Math.max(0, r.offering - (r.sold || 0)) : null;
        const main =
          "<tr data-acc=\"" + U.esc(r.accession) + "\" class=\"" + (state.open === r.accession ? "open" : "") + "\">" +
          '<td><button class="star ' + (star ? "on" : "") + '" type="button" aria-label="' + U.esc(T("app.starAria")) + '" data-star="' +
          U.esc(r.accession) + '">' + (star ? "★" : "☆") + "</button></td>" +
          "<td>" + name + '<div class="flags">' + signalBadges(r) + "</div></td>" +
          '<td class="hide-sm">' + U.esc(U.strategyLabel(r.strategy)) + "</td>" +
          '<td class="num">' + U.shortDate(r.filed) + "</td>" +
          '<td class="right num">' + U.money(r.offering, { zeroDash: true }) + "</td>" +
          '<td class="right num hide-sm">' + U.money(r.sold, { zeroDash: true }) + "</td>" +
          '<td class="right num hide-sm">' + U.money(left) + "</td>" +
          '<td class="right num hide-sm">' + (r.investors === null || r.investors === undefined ? "—" : U.num(r.investors)) + "</td>" +
          '<td class="right"><span class="badge ' + (r.tier || "C") + '">' + (r.tier || "C") + "</span>" +
          '<div class="cell-sub" style="margin-top:3px">' + (r.score || 0) + "</div></td>" +
          "</tr>";
        const detail = state.open === r.accession
          ? '<tr class="detail-row"><td colspan="9"><div class="detail">' + detailHtml(r) + "</div></td></tr>"
          : "";
        return main + detail;
      })
      .join("");

    if (!pro && rows.length > FREE_LIMIT) {
      gate.innerHTML =
        '<div class="gate"><h3>' + U.esc(T("app.gate.title", { n: U.num(rows.length - FREE_LIMIT) })) + "</h3>" +
        "<p>" + U.esc(T("app.gate.p")) + "</p>" +
        '<div class="row"><button class="btn accent" type="button" data-checkout="pro">' +
        U.esc(T("app.gate.cta", { price: cfg.plans.pro ? cfg.plans.pro.monthly : 79 })) + "</button>" +
        (cfg.demoMode ? '<button class="btn ghost" type="button" id="gate-preview">' + U.esc(T("app.gate.preview")) + "</button>" : "") +
        '<a class="btn ghost" href="index.html#pricing">' + U.esc(T("app.gate.compare")) + "</a></div>" +
        '<div class="hero-note" style="margin-top:12px">' + U.esc(T("app.license.gateHint")) + " " +
        '<button class="btn ghost tiny" type="button" id="gate-license">' + U.esc(T("app.license.gate")) + "</button></div></div>";
      const previewBtn = document.getElementById("gate-preview");
      if (previewBtn) previewBtn.addEventListener("click", () => {
        B.setPlan("pro"); render(); B.toast(T("app.gate.previewOn"));
      });
      document.getElementById("gate-license").addEventListener("click", openLicenseModal);
      const checkoutBtn = gate.querySelector("[data-checkout]");
      if (checkoutBtn) checkoutBtn.addEventListener("click", () => B.startCheckout("pro"));
      pager.innerHTML = "";
    } else if (pro && rows.length > state.perPage) {
      const pages = Math.ceil(rows.length / state.perPage);
      pager.innerHTML =
        '<span class="info">' + U.esc(T("app.pager.info", { a: start + 1, b: end, n: U.num(rows.length), p: state.page, pages: pages })) +
        '</span><span class="right">' +
        '<button class="btn ghost tiny" type="button" data-page="prev"' + (state.page === 1 ? " disabled" : "") + ">" + U.esc(T("app.pager.prev")) + "</button>" +
        '<button class="btn ghost tiny" type="button" data-page="next"' + (state.page >= pages ? " disabled" : "") + ">" + U.esc(T("app.pager.next")) + "</button></span>";
      pager.querySelectorAll("[data-page]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.page += btn.getAttribute("data-page") === "next" ? 1 : -1;
          render();
        });
      });
    } else {
      pager.innerHTML = '<span class="info">' + U.esc(T("app.pager.showing", { n: U.num(rows.length) })) + "</span>";
    }
  }

  /* -------------------------------------------------------------- detail */
  function scoreBreakdown(r) {
    const parts = [];
    if (r.offering >= 100e6) parts.push(["+28", T("app.score.size1")]);
    else if (r.offering >= 25e6) parts.push(["+22", T("app.score.size2")]);
    else if (r.offering >= 5e6) parts.push(["+14", T("app.score.size3")]);
    else if (r.offering) parts.push(["+7", T("app.score.size4")]);
    if (r.first_time) parts.push(["+25", T("app.score.first")]);
    else if (r.prior_form_d_count === 0) parts.push(["+8", T("app.score.noPrior")]);
    else parts.push(["+4", T("app.score.repeat")]);
    if ((r.exemptions || []).indexOf("506C") >= 0) parts.push(["+15", T("app.score.506c")]);
    if (r.first_sale_pending) parts.push(["+8", T("app.score.pending")]);
    if (r.has_external_marketer) parts.push(["+6", T("app.score.marketer")]);
    if (r.is_amendment) parts.push(["−10", T("app.score.amendment")]);
    return parts;
  }

  function priorDate(iso) {
    if (!iso) return "—";
    const year = (iso.split("-")[0] || "");
    const current = ((state.data && state.data.meta && state.data.meta.window_end) || "").slice(0, 4);
    return year === current ? U.shortDate(iso) : U.longDate(iso);
  }

  function summaryLine(r) {
    const bits = [];
    bits.push(U.strategyLabel(r.strategy) + T(r.is_pooled ? "app.summary.pooled" : "app.summary.operating"));
    bits.push(r.offering ? T("app.summary.target", { amt: U.money(r.offering) }) : T("app.summary.noTarget"));
    if (r.sold) bits.push(T("app.summary.sold", { amt: U.money(r.sold) }));
    if (r.first_time) bits.push(T("app.summary.first"));
    if ((r.exemptions || []).indexOf("506C") >= 0) bits.push(T("app.summary.506c"));
    if (r.first_sale_pending) bits.push(T("app.summary.pending"));
    if (r.is_amendment) bits.push(T("app.summary.amendment"));
    return bits.join(" · ");
  }

  function detailHtml(r) {
    const offering = r.offering || 0;
    const sold = r.sold || 0;
    const soldPct = offering ? Math.min(100, Math.round((sold / offering) * 100)) : 0;
    const persons = (r.persons || []).map((p) =>
      "<li><span>" + U.esc(p.name) + '</span><span class="role">' +
      U.esc((p.roles || []).map((x) => U.roleLabel(x)).join(", ")) + "</span></li>"
    ).join("");
    const parts = scoreBreakdown(r).map((p) =>
      '<div style="display:flex;justify-content:space-between;gap:12px;font-family:var(--mono);font-size:12px">' +
      "<span>" + p[1] + "</span><span>" + p[0] + "</span></div>").join("");
    const exemptions = (r.exemptions || []).map((x) => U.exemptionLabel(x)).join(", ");
    const prior = r.first_time
      ? T("app.prior.none")
      : U.num(r.prior_form_d_count) + T("app.prior.unit") + (r.last_prior_filing ? T("app.prior.last", { date: priorDate(r.last_prior_filing) }) : "");
    const kv = [
      [T("app.kv.filed"), U.longDate(r.filed) + " · " + T(r.form === "D/A" ? "app.form.amend" : "app.form.new")],
      [T("app.kv.cik"), U.esc(r.cik)],
      [T("app.kv.entity"), U.esc([U.entityTypeLabel(r.entity_type), r.year_of_inc ? T("app.kv.inc", { year: r.year_of_inc }) : ""].filter(Boolean).join(" · "))],
      [T("app.kv.jurisdiction"), U.esc(U.jurisdictionLabel(r.jurisdiction))],
      [T("app.kv.industry"), U.esc(U.industryLabel(r.industry_group || "—"))],
      [T("app.kv.fundType"), U.esc(U.fundTypeLabel(r.fund_type))],
      [T("app.kv.exemptions"), U.esc(exemptions || "—")],
      [T("app.kv.investors"), U.num(r.investors)],
      [T("app.kv.min"), U.money(r.min_investment, { zeroDash: true })],
      [T("app.kv.prior"), U.esc(prior)],
      [T("app.kv.strategySource"), U.esc(U.sourceLabel(r.strategy_source))],
    ].map((kvp) => "<dt>" + kvp[0] + "</dt><dd>" + kvp[1] + "</dd>").join("");

    return (
      "<div>" +
      "<h4>" + U.esc(T("app.detail.summaryH")) + "</h4>" +
      '<p class="lede">' + U.esc(summaryLine(r)) + "</p>" +
      '<div class="cap-bar"><div class="sold" style="width:' + soldPct + '%"></div><div class="left" style="width:' +
      (100 - soldPct) + '%"></div></div>' +
      '<div class="legend"><span>' + U.esc(T("app.legend.sold", { amt: U.money(sold), pct: soldPct })) + "</span><span>" +
      U.esc(T("app.legend.left", { amt: U.money(offering ? offering - sold : null) })) + "</span><span>" +
      U.esc(T("app.legend.offering", { amt: U.money(r.offering) })) + "</span></div>" +
      '<dl class="kv" style="margin-top:16px">' + kv + "</dl>" +
      '<div class="detail-actions">' +
      '<a class="btn ghost tiny" href="' + U.esc(r.doc_url) + '" target="_blank" rel="noopener">' + U.esc(T("app.action.xml")) + "</a>" +
      '<a class="btn ghost tiny" href="' + U.esc(r.edgar_url) + '" target="_blank" rel="noopener">' + U.esc(T("app.action.edgar")) + "</a>" +
      '<button class="btn tiny" type="button" data-copy="' + U.esc(r.accession) + '">' + U.esc(T("app.action.copy")) + "</button>" +
      "</div>" +
      "</div>" +
      "<div>" +
      "<h4>" + U.esc(T("app.detail.personsH")) + "</h4>" +
      (persons ? '<ul class="persons">' + persons + "</ul>" : '<p class="hero-note">' + U.esc(T("app.detail.noPersons")) + "</p>") +
      '<h4 style="margin-top:18px">' + U.esc(T("app.detail.scoreH", { score: r.score || 0, tier: r.tier || "C" })) + "</h4>" +
      '<div style="display:grid;gap:4px;margin-top:8px">' + parts + "</div>" +
      '<p class="hero-note" style="margin-top:10px">' + U.esc(T("app.detail.scoreNote")) + "</p>" +
      "</div>"
    );
  }

  function toggleRow(acc) {
    state.open = state.open === acc ? null : acc;
    render();
    const detail = document.querySelector(".detail-row");
    if (detail && typeof detail.scrollIntoView === "function") {
      detail.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }

  /* --------------------------------------------------------------- events */
  let eventsBound = false;
  function bindEvents() {
    if (eventsBound) return;
    eventsBound = true;
    document.getElementById("q").addEventListener("input", (e) => {
      state.q = e.target.value.trim();
      state.page = 1;
      render();
    });
    document.querySelectorAll("[data-seg]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-seg]").forEach((b) => b.classList.toggle("active", b === btn));
        state.seg = btn.getAttribute("data-seg");
        state.page = 1;
        render();
      });
    });
    document.querySelectorAll("[data-strategy]").forEach((input) => {
      input.addEventListener("change", () => {
        const s = input.getAttribute("data-strategy");
        if (input.checked) state.strategies.add(s); else state.strategies.delete(s);
        state.page = 1;
        render();
      });
    });
    document.getElementById("state").addEventListener("change", (e) => {
      state.stateCode = e.target.value; state.page = 1; render();
    });
    document.getElementById("size").addEventListener("change", (e) => {
      state.size = e.target.value; state.page = 1; render();
    });
    document.querySelectorAll("[data-flag]").forEach((input) => {
      input.addEventListener("change", () => {
        const f = input.getAttribute("data-flag");
        if (input.checked) state.flags.add(f); else state.flags.delete(f);
        state.page = 1; render();
      });
    });
    document.getElementById("only-watch").addEventListener("change", () => { state.page = 1; render(); });
    document.getElementById("reset").addEventListener("click", () => {
      state.q = ""; state.seg = "all"; state.strategies.clear(); state.stateCode = ""; state.size = "";
      state.flags.clear(); state.page = 1;
      document.getElementById("q").value = "";
      document.getElementById("state").value = "";
      document.getElementById("size").value = "";
      document.getElementById("only-watch").checked = false;
      document.querySelectorAll("[data-strategy], [data-flag]").forEach((i) => (i.checked = false));
      document.querySelectorAll("[data-seg]").forEach((b) => b.classList.toggle("active", b.getAttribute("data-seg") === "all"));
      render();
    });
    document.getElementById("saved-view").addEventListener("click", () => {
      const box = document.getElementById("only-watch");
      box.checked = !box.checked;
      state.page = 1;
      render();
      if (box.checked && state.watch.size === 0) B.toast(T("app.toast.watchEmpty"));
    });
    document.getElementById("export").addEventListener("click", exportCsv);
    const railToggle = document.getElementById("rail-toggle");
    if (railToggle) {
      railToggle.addEventListener("click", () => {
        const shell = document.querySelector(".app-shell");
        if (!shell) return;
        shell.classList.toggle("rail-open");
        updateFilterToggleLabel();
      });
    }
    updateFilterToggleLabel();

    document.querySelectorAll("#table th[data-sort]").forEach((th) => {
      th.addEventListener("click", () => {
        const key = th.getAttribute("data-sort");
        if (state.sort.key === key) state.sort.dir = state.sort.dir === "desc" ? "asc" : "desc";
        else state.sort = { key, dir: key === "name" || key === "strategy" ? "asc" : "desc" };
        document.querySelectorAll("#table th").forEach((h) => h.classList.remove("sorted"));
        th.classList.add("sorted");
        render();
      });
    });

    document.getElementById("rows").addEventListener("click", (e) => {
      const star = e.target.closest("[data-star]");
      if (star) {
        e.stopPropagation();
        const acc = star.getAttribute("data-star");
        if (state.watch.has(acc)) state.watch.delete(acc); else state.watch.add(acc);
        saveWatch();
        render();
        return;
      }
      const copy = e.target.closest("[data-copy]");
      if (copy) {
        e.stopPropagation();
        const row = (state.data.offerings || []).find((r) => r.accession === copy.getAttribute("data-copy"));
        if (row) copySummary(row);
        return;
      }
      const tr = e.target.closest("tr[data-acc]");
      if (tr) toggleRow(tr.getAttribute("data-acc"));
    });

    document.addEventListener("fdw:lang", () => {
      if (!state.data) return;
      hydrateSelects();
      render();
    });
    document.addEventListener("fdw:plan", () => {
      if (state.data) render();
    });
    const licenseBtn = document.getElementById("license-btn");
    if (licenseBtn) licenseBtn.addEventListener("click", openLicenseModal);
  }

  function summaryText(r) {
    const offering = r.offering || 0;
    const sold = r.sold || 0;
    const left = offering ? Math.max(0, offering - sold) : null;
    const pct = offering ? Math.round((sold / offering) * 100) : 0;
    return [
      T("app.copy.title"),
      T("app.copy.issuer") + ": " + (r.entity_name || ""),
      T("app.copy.sector") + ": " + U.strategyLabel(r.strategy),
      T("app.copy.filed") + ": " + U.longDate(r.filed) + T(r.form === "D/A" ? "app.copy.formAmend" : "app.copy.formNew"),
      T("app.copy.target") + ": " + U.money(r.offering),
      T("app.copy.sold") + ": " + U.money(sold) + " (" + pct + "%)",
      T("app.copy.left") + ": " + U.money(left),
      T("app.copy.first") + ": " + T(r.first_time ? "app.copy.yes" : "app.copy.no"),
      T("app.copy.506c") + ": " + T((r.exemptions || []).indexOf("506C") >= 0 ? "app.copy.yes" : "app.copy.no"),
      T("app.copy.score") + ": " + T("app.copy.scoreVal", { score: r.score || 0, tier: r.tier || "C" }),
      T("app.copy.source") + ": " + (r.doc_url || ""),
    ].join("\n");
  }

  function copySummary(r) {
    const text = summaryText(r);
    const done = () => B.toast(T("app.toast.copy"));
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    } else fallbackCopy(text, done);
  }

  function fallbackCopy(text, done) {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); done(); } catch (e) { B.modal({ title: T("app.copyModal.title"), body: T("app.copyModal.body") + "<textarea style='width:100%;height:220px'>" + U.esc(text) + "</textarea>" }); }
    ta.remove();
  }

  function exportCsv() {
    if (!isPro()) {
      B.modal({
        title: T("app.export.title"),
        body: T("app.export.body"),
        actions: (cfg.demoMode ? '<button class="btn ghost" type="button" id="csv-preview">' + T("app.export.btn") + "</button>" : "") +
          '<button class="btn accent" type="button" id="csv-license">' + T("app.license.exportBtn") + "</button>" +
          '<button class="btn ghost" type="button" data-close="1">' + T("app.export.close") + "</button>",
      });
      const btn = document.getElementById("csv-preview");
      if (btn) btn.addEventListener("click", () => { B.setPlan("pro"); B.closeModal(); render(); B.toast(T("app.export.on")); setTimeout(exportCsv, 60); });
      const licBtn = document.getElementById("csv-license");
      if (licBtn) licBtn.addEventListener("click", openLicenseModal);
      return;
    }
    const rows = filtered();
    const cols = [
      [T("app.csv.name"), "entity_name"], [T("app.csv.cik"), "cik"], [T("app.csv.strategy"), "strategy"],
      [T("app.csv.state"), "state"], [T("app.csv.city"), "city"], [T("app.csv.filed"), "filed"],
      [T("app.csv.form"), "form"], [T("app.csv.offering"), "offering"], [T("app.csv.sold"), "sold"],
      [T("app.csv.remaining"), "remaining"], [T("app.csv.investors"), "investors"], [T("app.csv.min"), "min_investment"],
      [T("app.csv.exemptions"), "exemptions"], [T("app.csv.first"), "first_time"], [T("app.csv.prior"), "prior_form_d_count"],
      [T("app.csv.tier"), "tier"], [T("app.csv.score"), "score"], [T("app.csv.principal"), "principal"], [T("app.csv.url"), "doc_url"],
    ];
    const esc = (v) => {
      if (v === null || v === undefined) return "";
      const s = Array.isArray(v) ? v.join("|") : String(v);
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const csv = [cols.map((c) => c[0]).join(",")]
      .concat(rows.map((r) => cols.map((c) => esc(r[c[1]])).join(",")))
      .join("\n");
    let blob;
    try {
      blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
      if (!window.URL || !URL.createObjectURL) throw new Error("no blob support");
    } catch (e) {
      B.modal({ title: T("app.export.blockedTitle"), body: T("app.export.blockedBody") });
      return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "formd-wire-" + (state.data.meta.window_end || "export") + ".csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    B.toast(T("app.export.done", { n: U.num(rows.length) }));
  }

  function renderRailSummary(rows) {
    const el = document.getElementById("rail-summary");
    if (!el) return;
    const total = (state.data.offerings || []).length;
    el.textContent = T("app.railSummary", { n: U.num(rows.length), total: U.num(total) }) +
      (isPro() ? "" : T("app.railSummaryFree"));
  }

  /* Mobile/tablet (<=1120px): the filter rail is collapsed by default behind a
     compact toggle. The badge counts every active filter so a hidden panel
     never hides an active search or flag. */
  function activeFilterCount() {
    let n = 0;
    if (state.q) n += 1;
    if (state.seg !== "all") n += 1;
    n += state.strategies.size;
    if (state.stateCode) n += 1;
    if (state.size) n += 1;
    n += state.flags.size;
    const ow = document.getElementById("only-watch");
    if (ow && ow.checked) n += 1;
    return n;
  }

  function updateFilterToggleLabel() {
    const btn = document.getElementById("rail-toggle");
    if (!btn) return;
    const shell = document.querySelector(".app-shell");
    const open = !!(shell && shell.classList.contains("rail-open"));
    const key = open ? "app.filterToggleOpen" : "app.filterToggle";
    const label = document.getElementById("filter-toggle-label");
    if (label) label.textContent = T(key);
    btn.setAttribute("aria-label", T(key));
    btn.setAttribute("aria-expanded", open ? "true" : "false");
  }

  function renderFilterToggle(rows) {
    const btn = document.getElementById("rail-toggle");
    if (!btn) return;
    const n = activeFilterCount();
    const badge = document.getElementById("filter-count");
    if (badge) { badge.textContent = String(n); badge.hidden = n === 0; }
    btn.classList.toggle("has-active", n > 0);
    updateFilterToggleLabel();
    const sum = document.getElementById("filter-summary");
    if (sum) sum.textContent = T("app.resultCount", { n: U.num(rows.length) });
  }

  document.addEventListener("DOMContentLoaded", boot);
})();
