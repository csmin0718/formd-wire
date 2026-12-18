/* ==========================================================================
   FormD Wire — feed application (vanilla JS, no build step)
   ========================================================================== */
(function () {
  const U = window.FDWUtil;
  const B = window.FDWBilling;
  const cfg = window.FDW || {};
  const FREE_LIMIT = cfg.freeRowLimit || 12;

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

  /* ---------------------------------------------------------------- data */
  function boot() {
    fetch("data/data.json", { cache: "no-store" })
      .then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then((data) => {
        state.data = data;
        hydrateSelects();
        bindEvents();
        render();
      })
      .catch((err) => {
        document.getElementById("rows").innerHTML =
          '<tr><td colspan="9" class="empty">Could not load <code>data/data.json</code> (' + U.esc(err.message) +
          ").<br>Serve the folder over http — <code>python3 -m http.server 8000</code> — or run the collector: " +
          "<code>python3 scripts/collect_formd.py</code>.</td></tr>";
      });
  }

  function hydrateSelects() {
    const meta = state.data.meta || {};
    const chip = document.getElementById("window-chip");
    if (chip && meta.window_start) {
      chip.textContent = U.shortDate(meta.window_start) + " – " + U.shortDate(meta.window_end) + " · " +
        U.num((state.data.stats || {}).filings_total) + " filings";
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
          U.esc(s) + '<span class="count">' + strategies[s] + "</span></label>"
      )
      .join("");

    const states = {};
    state.data.offerings.forEach((r) => { if (r.state) states[r.state] = (states[r.state] || 0) + 1; });
    const sel = document.getElementById("state");
    Object.keys(states)
      .sort((a, b) => states[b] - states[a])
      .forEach((code) => {
        const opt = document.createElement("option");
        opt.value = code;
        opt.textContent = code + " (" + states[code] + ")";
        sel.appendChild(opt);
      });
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
    const rows = filtered();
    renderKpis(rows);
    renderTrend();
    renderMix(rows);
    renderTable(rows);
    renderRailSummary(rows);
    document.getElementById("watch-count").textContent = state.watch.size;
    document.getElementById("plan-chip").textContent = isPro()
      ? (window.FDWBilling.getPlan() === "studio" ? "Studio" : "Pro") + " view"
      : "Free tier";
    document.getElementById("upgrade-btn").style.display = isPro() ? "none" : "";
    renderBanner();
    const meta = state.data.meta || {};
    document.getElementById("foot-note").textContent =
      "Source: SEC EDGAR Form D filings, window " + meta.window_start + " to " + meta.window_end +
      " · generated " + (meta.generated_at || "").replace("T", " ").replace("+00:00", " UTC") +
      " · " + (meta.disclaimer || "");
  }

  function renderBanner() {
    const host = document.getElementById("preview-banner");
    if (!isPro()) { host.innerHTML = ""; return; }
    host.innerHTML =
      '<div class="banner"><strong>Preview mode</strong>&nbsp;— the full Pro view is unlocked in this browser only; ' +
      "no payment was taken." +
      '<button class="btn ghost tiny" type="button" id="stop-preview">Turn off</button></div>';
    const btn = document.getElementById("stop-preview");
    if (btn) btn.addEventListener("click", () => { B.setPlan("free"); render(); });
  }

  function renderKpis(rows) {
    const funds = rows.filter((r) => r.is_pooled);
    const capital = rows.reduce((s, r) => s + (r.offering || 0), 0);
    const firstTime = rows.filter((r) => r.first_time).length;
    const general = rows.filter((r) => (r.exemptions || []).indexOf("506C") >= 0).length;
    const tierA = rows.filter((r) => r.tier === "A").length;
    const cells = [
      ["Funds", U.num(funds.length), U.num(rows.length) + " filings in view"],
      ["Stated capital", U.money(capital), "sum of offering amounts"],
      ["First-time", U.num(firstTime), "no prior Form D"],
      ["506(c)", U.num(general), "openly marketing"],
      ["Tier A", U.num(tierA), "score 65+"],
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
          '%" title="' + t.date + " · " + t.filings + ' filings"></div>';
      })
      .join("");
    document.getElementById("trend-start").textContent = U.shortDate(trend[0].date);
    document.getElementById("trend-end").textContent = U.shortDate(trend[trend.length - 1].date);
    const avg = Math.round(trend.reduce((s, t) => s + t.filings, 0) / trend.length);
    document.getElementById("trend-note").textContent = avg + " filings/day avg";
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
          '<div class="mix-row"><div><div style="font-size:13px">' + U.esc(i.label) + "</div>" +
          '<div class="mix-bar"><i style="width:' + Math.round((i.count / max) * 100) + '%"></i></div></div>' +
          '<div class="mix-count">' + i.count + "</div>" +
          '<div class="mix-cap">' + U.money(i.capital) + "</div></div>").join("")
      : '<p class="hero-note">No funds match these filters.</p>';
  }

  function signalBadges(r) {
    const out = [];
    if (r.first_time) out.push('<span class="badge flag">first-time</span>');
    if ((r.exemptions || []).indexOf("506C") >= 0) out.push('<span class="badge flag warm">506(c)</span>');
    if (r.has_external_marketer) out.push('<span class="badge flag cool">marketer</span>');
    if (r.first_sale_pending) out.push('<span class="badge flag cool">pre-first-sale</span>');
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

    document.getElementById("result-count").textContent =
      rows.length + " filing" + (rows.length === 1 ? "" : "s") + " match";
    document.getElementById("sort-note").textContent =
      "sorted by " + state.sort.key + " " + (state.sort.dir === "desc" ? "↓" : "↑");

    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="9" class="empty">Nothing matches. Try clearing a filter.</td></tr>';
      gate.innerHTML = "";
      pager.innerHTML = "";
      return;
    }

    tbody.innerHTML = pageRows
      .map((r) => {
        const star = state.watch.has(r.accession);
        const name = '<div class="name-line"><span class="name">' + U.esc(r.entity_name) + "</span></div>" +
          '<div class="meta-line">' + U.esc([r.city, r.state].filter(Boolean).join(", ")) +
          (r.is_pooled ? "" : " · " + U.esc(r.industry_group || "")) + "</div>";
        const left = r.offering ? Math.max(0, r.offering - (r.sold || 0)) : null;
        const main =
          "<tr data-acc=\"" + U.esc(r.accession) + "\" class=\"" + (state.open === r.accession ? "open" : "") + "\">" +
          '<td><button class="star ' + (star ? "on" : "") + '" type="button" aria-label="Watch" data-star="' +
          U.esc(r.accession) + '">' + (star ? "★" : "☆") + "</button></td>" +
          "<td>" + name + '<div class="flags">' + signalBadges(r) + "</div></td>" +
          '<td class="hide-sm">' + U.esc(r.strategy) + "</td>" +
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
        '<div class="gate"><h3>' + U.num(rows.length - FREE_LIMIT) + " more filings match" + "</h3>" +
        "<p>The free tier shows the twelve most recent rows. Pro opens the entire window, the filters above, " +
        "watchlist alerts and CSV export.</p>" +
        '<div class="row"><button class="btn accent" type="button" data-checkout="pro">Start 7-day trial — $' +
        (cfg.plans.pro ? cfg.plans.pro.monthly : 79) + '/mo</button>' +
        '<button class="btn ghost" type="button" id="gate-preview">Preview the Pro view</button>' +
        '<a class="btn ghost" href="index.html#pricing">Compare plans</a></div></div>';
      document.getElementById("gate-preview").addEventListener("click", () => {
        B.setPlan("pro"); render(); B.toast("Preview mode on — full feed unlocked in this browser only.");
      });
      const checkoutBtn = gate.querySelector("[data-checkout]");
      if (checkoutBtn) checkoutBtn.addEventListener("click", () => B.startCheckout("pro"));
      pager.innerHTML = "";
    } else if (pro && rows.length > state.perPage) {
      const pages = Math.ceil(rows.length / state.perPage);
      pager.innerHTML =
        '<span class="info">' + (start + 1) + "–" + end + " of " + U.num(rows.length) + " · page " + state.page +
        " / " + pages + '</span><span class="right">' +
        '<button class="btn ghost tiny" type="button" data-page="prev"' + (state.page === 1 ? " disabled" : "") + ">← Prev</button>" +
        '<button class="btn ghost tiny" type="button" data-page="next"' + (state.page >= pages ? " disabled" : "") + ">Next →</button></span>";
      pager.querySelectorAll("[data-page]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.page += btn.getAttribute("data-page") === "next" ? 1 : -1;
          render();
        });
      });
    } else {
      pager.innerHTML = '<span class="info">Showing ' + rows.length + " of " + U.num(rows.length) + "</span>";
    }
  }

  /* -------------------------------------------------------------- detail */
  function scoreBreakdown(r) {
    const parts = [];
    if (r.offering >= 100e6) parts.push(["+28", "$100M+ target"]);
    else if (r.offering >= 25e6) parts.push(["+22", "$25M+ target"]);
    else if (r.offering >= 5e6) parts.push(["+14", "$5M+ target"]);
    else if (r.offering) parts.push(["+7", "smaller target"]);
    if (r.first_time) parts.push(["+25", "first-time issuer"]);
    else if (r.prior_form_d_count === 0) parts.push(["+8", "no prior filing"]);
    else parts.push(["+4", "repeat filer"]);
    if ((r.exemptions || []).indexOf("506C") >= 0) parts.push(["+15", "506(c)"]);
    if (r.first_sale_pending) parts.push(["+8", "no sale yet"]);
    if (r.has_external_marketer) parts.push(["+6", "external marketer"]);
    if (r.is_amendment) parts.push(["−10", "amendment"]);
    return parts;
  }

  function priorDate(iso) {
    if (!iso) return "—";
    const year = (iso.split("-")[0] || "");
    const current = ((state.data && state.data.meta && state.data.meta.window_end) || "").slice(0, 4);
    return year === current ? U.shortDate(iso) : U.shortDate(iso) + ", " + year;
  }

  function detailHtml(r) {
    const offering = r.offering || 0;
    const sold = r.sold || 0;
    const soldPct = offering ? Math.min(100, Math.round((sold / offering) * 100)) : 0;
    const persons = (r.persons || []).map((p) =>
      "<li><span>" + U.esc(p.name) + '</span><span class="role">' + U.esc((p.roles || []).join(", ")) + "</span></li>"
    ).join("");
    const parts = scoreBreakdown(r).map((p) =>
      '<div style="display:flex;justify-content:space-between;gap:12px;font-family:var(--mono);font-size:12px">' +
      "<span>" + p[1] + "</span><span>" + p[0] + "</span></div>").join("");
    const kv = [
      ["Filed", U.longDate(r.filed) + " · Form " + U.esc(r.form || "D")],
      ["CIK", U.esc(r.cik)],
      ["Entity", U.esc([r.entity_type, r.year_of_inc ? "inc. " + r.year_of_inc : ""].filter(Boolean).join(" · "))],
      ["Jurisdiction", U.esc(r.jurisdiction ? U.titleCase(r.jurisdiction) : "—")],
      ["Industry group", U.esc(r.industry_group || "—")],
      ["Fund type", U.esc(r.fund_type || "—")],
      ["Exemptions", U.esc((r.exemptions || []).join(", ") || "—")],
      ["Investors so far", U.num(r.investors)],
      ["Min. investment", U.money(r.min_investment, { zeroDash: true })],
      ["Prior Form D", r.first_time ? "none on record" : U.num(r.prior_form_d_count) + (r.last_prior_filing ? " (last " + priorDate(r.last_prior_filing) + ")" : "")],
      ["Strategy basis", U.esc({ "name": "fund name", "filing type": "SEC fund type", "industry group": "industry group" }[r.strategy_source] || r.strategy_source || "—")],
    ].map((kvp) => "<dt>" + kvp[0] + "</dt><dd>" + kvp[1] + "</dd>").join("");

    const opener =
      (r.principal ? "Hi " + r.principal.split(" ")[0] + ",\n\n" : "Hello,\n\n") +
      "I saw the Form D " + (r.entity_name || "your fund") + " filed on " + U.longDate(r.filed) +
      (r.offering ? " — a " + r.strategy.toLowerCase() + " vehicle targeting " + U.money(r.offering) : "") +
      (r.first_time ? ", and that it is the first filing on record for the issuer" : "") +
      ". [One line on what you do and why it matters in the first 90 days.]\n\n" +
      "Worth 15 minutes this week or next?\n\n[Your name]";

    return (
      "<div>" +
      '<h4>What the filing says</h4>' +
      '<p class="lede">' + U.esc(r.headline || "") + "</p>" +
      '<div class="cap-bar"><div class="sold" style="width:' + soldPct + '%"></div><div class="left" style="width:' +
      (100 - soldPct) + '%"></div></div>' +
      '<div class="legend"><span>sold ' + U.money(sold) + " (" + soldPct + "%)</span><span>left " +
      U.money(offering ? offering - sold : null) + "</span><span>offering " + U.money(r.offering) + "</span></div>" +
      '<dl class="kv" style="margin-top:16px">' + kv + "</dl>" +
      '<div class="detail-actions">' +
      '<a class="btn ghost tiny" href="' + U.esc(r.doc_url) + '" target="_blank" rel="noopener">Original XML ↗</a>' +
      '<a class="btn ghost tiny" href="' + U.esc(r.edgar_url) + '" target="_blank" rel="noopener">All filings ↗</a>' +
      '<button class="btn tiny" type="button" data-copy="' + U.esc(r.accession) + '">Copy outreach opener</button>' +
      "</div>" +
      '<div class="pitch" id="pitch-' + U.esc(r.accession) + '" hidden></div>' +
      "</div>" +
      "<div>" +
      '<h4>People on the filing</h4>' +
      (persons ? '<ul class="persons">' + persons + "</ul>" : '<p class="hero-note">No related persons reported.</p>') +
      '<h4 style="margin-top:18px">Mandate score ' + (r.score || 0) + " / 100 · tier " + (r.tier || "C") + "</h4>" +
      '<div style="display:grid;gap:4px;margin-top:8px">' + parts + "</div>" +
      '<p class="hero-note" style="margin-top:10px">Transparent additive formula; amendments subtract. ' +
      "A ≥ 65, B ≥ 45.</p>" +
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
      if (box.checked && state.watch.size === 0) B.toast("Watchlist is empty — star a filing to save it.");
    });
    document.getElementById("export").addEventListener("click", exportCsv);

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
        if (row) copyOpener(row);
        return;
      }
      const tr = e.target.closest("tr[data-acc]");
      if (tr) toggleRow(tr.getAttribute("data-acc"));
    });
    document.addEventListener("fdw:plan", render);
  }

  function copyOpener(r) {
    const text =
      (r.principal ? "Hi " + r.principal.split(" ")[0] + ",\n\n" : "Hello,\n\n") +
      "I saw the Form D " + (r.entity_name || "") + " filed on " + U.longDate(r.filed) +
      (r.offering ? " — a " + r.strategy.toLowerCase() + " vehicle targeting " + U.money(r.offering) : "") +
      (r.first_time ? ", and that it is the first filing on record for the issuer" : "") +
      ". [One line on what you do and why it matters in the first 90 days.]\n\n" +
      "Worth 15 minutes this week or next?\n\n[Your name]";
    const done = () => B.toast("Outreach opener copied to the clipboard.");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    } else fallbackCopy(text, done);
  }

  function fallbackCopy(text, done) {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); done(); } catch (e) { B.modal({ title: "Copy this opener", body: "<p>Select and copy the text below.</p><textarea style='width:100%;height:180px'>" + U.esc(text) + "</textarea>" }); }
    ta.remove();
  }

  function exportCsv() {
    if (!isPro()) {
      B.modal({
        title: "CSV export is a Pro feature",
        body: "<p>Pro exports the current filtered view — every column the filing reports, plus the score and tier — as a CSV you can open in Excel or push into a CRM.</p>" +
          '<p>In this build you can preview the Pro view to test it; no payment is taken.</p>',
        actions: '<button class="btn accent" type="button" id="csv-preview">Preview Pro and export</button>' +
          '<button class="btn ghost" type="button" data-close="1">Close</button>',
      });
      const btn = document.getElementById("csv-preview");
      if (btn) btn.addEventListener("click", () => { B.setPlan("pro"); B.closeModal(); render(); B.toast("Preview mode on — exporting."); setTimeout(exportCsv, 60); });
      return;
    }
    const rows = filtered();
    const cols = [
      ["Issuer", "entity_name"], ["CIK", "cik"], ["Strategy", "strategy"], ["State", "state"], ["City", "city"],
      ["Filed", "filed"], ["Form", "form"], ["Offering", "offering"], ["Sold", "sold"], ["Remaining", "remaining"],
      ["Investors", "investors"], ["MinInvestment", "min_investment"], ["Exemptions", "exemptions"],
      ["FirstTime", "first_time"], ["PriorFormD", "prior_form_d_count"], ["Tier", "tier"], ["Score", "score"],
      ["Principal", "principal"], ["EDGAR", "doc_url"],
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
      blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      if (!window.URL || !URL.createObjectURL) throw new Error("no blob support");
    } catch (e) {
      B.modal({ title: "Export not available here", body: "<p>This browser blocked the download. Open the deployed site and try again.</p>" });
      return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "formd-wire-" + (state.data.meta.window_end || "export") + ".csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    B.toast(rows.length + " rows exported.");
  }

  function renderRailSummary(rows) {
    const el = document.getElementById("rail-summary");
    if (!el) return;
    const total = (state.data.offerings || []).length;
    el.textContent = rows.length + " of " + U.num(total) + " filings in the window" +
      (isPro() ? "" : " · free tier shows 12");
  }

  document.addEventListener("DOMContentLoaded", boot);
})();
