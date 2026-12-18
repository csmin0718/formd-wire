/* ==========================================================================
   FormD Wire — 자금 흐름 목록 애플리케이션 (바닐라 JS, 빌드 단계 없음)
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

  const SORT_LABELS = {
    name: "발행사",
    strategy: "분야",
    filed: "공시일",
    offering: "목표 투자금",
    sold: "이미 모인 금액",
    score: "점수",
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
          '<tr><td colspan="9" class="empty">data/data.json을 불러오지 못했습니다 (' + U.esc(err.message) +
          ").<br>이 폴더를 http 서버로 열거나(<code>python3 -m http.server 8000</code>) 수집 스크립트(<code>python3 scripts/collect_formd.py</code>)를 실행해 주세요.</td></tr>";
      });
  }

  function hydrateSelects() {
    const meta = state.data.meta || {};
    const chip = document.getElementById("window-chip");
    if (chip && meta.window_start) {
      chip.textContent = U.shortDate(meta.window_start) + " – " + U.shortDate(meta.window_end) + " · " +
        U.num((state.data.stats || {}).filings_total) + "건 공시";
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

    const states = {};
    state.data.offerings.forEach((r) => { if (r.state) states[r.state] = (states[r.state] || 0) + 1; });
    const sel = document.getElementById("state");
    Object.keys(states)
      .sort((a, b) => states[b] - states[a])
      .forEach((code) => {
        const opt = document.createElement("option");
        opt.value = code;
        opt.textContent = code + " (" + states[code] + "건)";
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
      if (x === null) return 1; // 금액 미기재는 항상 맨 아래로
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
      ? (window.FDWBilling.getPlan() === "studio" ? "Studio" : "Pro") + " 요금제"
      : "무료 요금제";
    document.getElementById("upgrade-btn").style.display = isPro() ? "none" : "";
    renderBanner();
    const meta = state.data.meta || {};
    document.getElementById("foot-note").textContent =
      "출처: 미국 SEC EDGAR Form D 공시 · 기간 " + U.longDate(meta.window_start) + " ~ " + U.longDate(meta.window_end) +
      " · 생성 " + U.dateTime(meta.generated_at) +
      " · Form D는 사적 모집 공시일 뿐 수익률 기록이 아니며, 금액은 발행사 자기신고 값입니다. 투자 추천이 아닙니다.";
  }

  function renderBanner() {
    const host = document.getElementById("preview-banner");
    if (!isPro()) { host.innerHTML = ""; return; }
    host.innerHTML =
      '<div class="banner"><strong>미리보기 모드</strong>&nbsp;— 이 브라우저에서만 Pro 화면이 열려 있으며, 결제는 이루어지지 않았습니다.' +
      '<button class="btn ghost tiny" type="button" id="stop-preview">끄기</button></div>';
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
      ["펀드 수", U.num(funds.length), "전체 " + U.num(rows.length) + "건 공시 중"],
      ["신고된 조달 목표액", U.money(capital), "목표 투자금 합계"],
      ["첫 공시 운용사", U.num(firstTime), "이전 Form D 이력 없음"],
      ["506(c) 공개 모집", U.num(general), "외부에 공개적으로 모집"],
      ["A등급", U.num(tierA), "점수 65점 이상"],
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
          '%" title="' + t.date + " · " + t.filings + '건 공시"></div>';
      })
      .join("");
    document.getElementById("trend-start").textContent = U.shortDate(trend[0].date);
    document.getElementById("trend-end").textContent = U.shortDate(trend[trend.length - 1].date);
    const avg = Math.round(trend.reduce((s, t) => s + t.filings, 0) / trend.length);
    document.getElementById("trend-note").textContent = avg + "건/일 평균";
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
      : '<p class="hero-note">이 필터에 맞는 펀드가 없습니다.</p>';
  }

  function signalBadges(r) {
    const out = [];
    if (r.first_time) out.push('<span class="badge flag">첫 공시</span>');
    if ((r.exemptions || []).indexOf("506C") >= 0) out.push('<span class="badge flag warm">506(c) 공개모집</span>');
    if (r.has_external_marketer) out.push('<span class="badge flag cool">외부 모집인</span>');
    if (r.first_sale_pending) out.push('<span class="badge flag cool">첫 판매 전</span>');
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

    document.getElementById("result-count").textContent = "공시 " + U.num(rows.length) + "건";
    document.getElementById("sort-note").textContent =
      "정렬: " + (SORT_LABELS[state.sort.key] || state.sort.key) + " " + (state.sort.dir === "desc" ? "↓" : "↑");

    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="9" class="empty">조건에 맞는 공시가 없습니다. 필터를 하나 지워 보세요.</td></tr>';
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
          '<td><button class="star ' + (star ? "on" : "") + '" type="button" aria-label="관심 목록에 저장" data-star="' +
          U.esc(r.accession) + '">' + (star ? "★" : "☆") + "</button></td>" +
          "<td>" + name + '<div class="flags">' + signalBadges(r) + "</div></td>" +
          '<td class="hide-sm">' + U.esc(U.strategyLabel(r.strategy)) + "</td>" +
          '<td class="num">' + U.shortDate(r.filed) + "</td>" +
          '<td class="right num">' + U.money(r.offering, { zeroDash: true }) + "</td>" +
          '<td class="right num hide-sm">' + U.money(r.sold, { zeroDash: true }) + "</td>" +
          '<td class="right num hide-sm">' + U.money(left) + "</td>" +
          '<td class="right num hide-sm">' + (r.investors === null || r.investors === undefined ? "—" : U.num(r.investors)) + "</td>" +
          '<td class="right"><span class="badge ' + (r.tier || "C") + '">' + (r.tier || "C") + "</span>" +
          '<div class="cell-sub" style="margin-top:3px">' + (r.score || 0) + "점</div></td>" +
          "</tr>";
        const detail = state.open === r.accession
          ? '<tr class="detail-row"><td colspan="9"><div class="detail">' + detailHtml(r) + "</div></td></tr>"
          : "";
        return main + detail;
      })
      .join("");

    if (!pro && rows.length > FREE_LIMIT) {
      gate.innerHTML =
        '<div class="gate"><h3>공시 ' + U.num(rows.length - FREE_LIMIT) + "건 더 있습니다</h3>" +
        "<p>무료 요금제는 가장 최근 12건만 보여 줍니다. Pro에서는 이 기간의 전체 목록, 위 필터, 관심 목록 알림, " +
        "CSV 내려받기를 모두 사용할 수 있습니다.</p>" +
        '<div class="row"><button class="btn accent" type="button" data-checkout="pro">7일 무료 체험 시작 — $' +
        (cfg.plans.pro ? cfg.plans.pro.monthly : 79) + '/월</button>' +
        '<button class="btn ghost" type="button" id="gate-preview">Pro 화면 미리보기</button>' +
        '<a class="btn ghost" href="index.html#pricing">요금제 비교</a></div></div>';
      document.getElementById("gate-preview").addEventListener("click", () => {
        B.setPlan("pro"); render(); B.toast("미리보기 모드가 켜졌습니다 — 이 브라우저에서만 전체 목록이 열립니다.");
      });
      const checkoutBtn = gate.querySelector("[data-checkout]");
      if (checkoutBtn) checkoutBtn.addEventListener("click", () => B.startCheckout("pro"));
      pager.innerHTML = "";
    } else if (pro && rows.length > state.perPage) {
      const pages = Math.ceil(rows.length / state.perPage);
      pager.innerHTML =
        '<span class="info">' + (start + 1) + "–" + end + " / " + U.num(rows.length) + "건 · " + state.page +
        " / " + pages + '페이지</span><span class="right">' +
        '<button class="btn ghost tiny" type="button" data-page="prev"' + (state.page === 1 ? " disabled" : "") + ">← 이전</button>" +
        '<button class="btn ghost tiny" type="button" data-page="next"' + (state.page >= pages ? " disabled" : "") + ">다음 →</button></span>";
      pager.querySelectorAll("[data-page]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.page += btn.getAttribute("data-page") === "next" ? 1 : -1;
          render();
        });
      });
    } else {
      pager.innerHTML = '<span class="info">전체 ' + U.num(rows.length) + "건 표시 중</span>";
    }
  }

  /* -------------------------------------------------------------- detail */
  function scoreBreakdown(r) {
    const parts = [];
    if (r.offering >= 100e6) parts.push(["+28", "$100M 이상 목표"]);
    else if (r.offering >= 25e6) parts.push(["+22", "$25M 이상 목표"]);
    else if (r.offering >= 5e6) parts.push(["+14", "$5M 이상 목표"]);
    else if (r.offering) parts.push(["+7", "소규모 목표"]);
    if (r.first_time) parts.push(["+25", "첫 공시 운용사"]);
    else if (r.prior_form_d_count === 0) parts.push(["+8", "이전 공시 없음"]);
    else parts.push(["+4", "재공시 운용사"]);
    if ((r.exemptions || []).indexOf("506C") >= 0) parts.push(["+15", "506(c) 공개 모집"]);
    if (r.first_sale_pending) parts.push(["+8", "아직 첫 판매 전"]);
    if (r.has_external_marketer) parts.push(["+6", "외부 모집인 사용"]);
    if (r.is_amendment) parts.push(["−10", "정정 공시"]);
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
    bits.push(U.strategyLabel(r.strategy) + (r.is_pooled ? " 펀드" : " 분야 기업"));
    bits.push(r.offering ? "목표 투자금 " + U.money(r.offering) : "목표 투자금 미기재");
    if (r.sold) bits.push("이미 모인 금액 " + U.money(r.sold));
    if (r.first_time) bits.push("첫 공시 운용사");
    if ((r.exemptions || []).indexOf("506C") >= 0) bits.push("506(c) 공개 모집");
    if (r.first_sale_pending) bits.push("아직 첫 판매 전");
    if (r.is_amendment) bits.push("정정 공시");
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
    const kv = [
      ["공시일", U.longDate(r.filed) + " · " + (r.form === "D/A" ? "정정 공시(D/A)" : "신규 공시(Form D)")],
      ["발행사 고유번호(CIK)", U.esc(r.cik)],
      ["법인 형태", U.esc([U.entityTypeLabel(r.entity_type), r.year_of_inc ? "설립 " + r.year_of_inc + "년" : ""].filter(Boolean).join(" · "))],
      ["등록지", U.esc(U.jurisdictionLabel(r.jurisdiction))],
      ["산업 분류", U.esc(U.industryLabel(r.industry_group || "—"))],
      ["펀드 유형", U.esc(U.fundTypeLabel(r.fund_type))],
      ["모집 방식·예외 조항", U.esc(exemptions || "—")],
      ["지금까지 투자자 수", U.num(r.investors)],
      ["최소 투자금", U.money(r.min_investment, { zeroDash: true })],
      ["과거 Form D 공시", r.first_time ? "없음(첫 공시)" : U.num(r.prior_form_d_count) + "건" + (r.last_prior_filing ? " (최근 " + priorDate(r.last_prior_filing) + ")" : "")],
      ["분야 분류 기준", U.esc(U.sourceLabel(r.strategy_source))],
    ].map((kvp) => "<dt>" + kvp[0] + "</dt><dd>" + kvp[1] + "</dd>").join("");

    return (
      "<div>" +
      "<h4>공시 내용 요약</h4>" +
      '<p class="lede">' + U.esc(summaryLine(r)) + "</p>" +
      '<div class="cap-bar"><div class="sold" style="width:' + soldPct + '%"></div><div class="left" style="width:' +
      (100 - soldPct) + '%"></div></div>' +
      '<div class="legend"><span>이미 모인 금액 ' + U.money(sold) + " (" + soldPct + "%)</span><span>남은 여력 " +
      U.money(offering ? offering - sold : null) + "</span><span>목표 투자금 " + U.money(r.offering) + "</span></div>" +
      '<dl class="kv" style="margin-top:16px">' + kv + "</dl>" +
      '<div class="detail-actions">' +
      '<a class="btn ghost tiny" href="' + U.esc(r.doc_url) + '" target="_blank" rel="noopener">원문 XML 보기 ↗</a>' +
      '<a class="btn ghost tiny" href="' + U.esc(r.edgar_url) + '" target="_blank" rel="noopener">전체 공시 보기 ↗</a>' +
      '<button class="btn tiny" type="button" data-copy="' + U.esc(r.accession) + '">공시 요약 복사</button>' +
      "</div>" +
      "</div>" +
      "<div>" +
      "<h4>공시에 오른 사람들</h4>" +
      (persons ? '<ul class="persons">' + persons + "</ul>" : '<p class="hero-note">공시에 기재된 관련자가 없습니다.</p>') +
      '<h4 style="margin-top:18px">기회 점수 ' + (r.score || 0) + " / 100 · " + (r.tier || "C") + "등급</h4>" +
      '<div style="display:grid;gap:4px;margin-top:8px">' + parts + "</div>" +
      '<p class="hero-note" style="margin-top:10px">공개된 합산 공식이며 정정 공시는 감점됩니다. ' +
      "A 65점 이상, B 45점 이상.</p>" +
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
      if (box.checked && state.watch.size === 0) B.toast("관심 목록이 비어 있습니다 — 별표를 눌러 공시를 저장해 보세요.");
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
        if (row) copySummary(row);
        return;
      }
      const tr = e.target.closest("tr[data-acc]");
      if (tr) toggleRow(tr.getAttribute("data-acc"));
    });
    document.addEventListener("fdw:plan", render);
  }

  function summaryText(r) {
    const offering = r.offering || 0;
    const sold = r.sold || 0;
    const left = offering ? Math.max(0, offering - sold) : null;
    const pct = offering ? Math.round((sold / offering) * 100) : 0;
    return [
      "[FormD Wire 공시 요약]",
      "발행사: " + (r.entity_name || ""),
      "분야: " + U.strategyLabel(r.strategy),
      "공시일: " + U.longDate(r.filed) + (r.form === "D/A" ? " (정정 공시 D/A)" : " (신규 공시 Form D)"),
      "목표 투자금: " + U.money(r.offering),
      "이미 모인 금액: " + U.money(sold) + " (" + pct + "%)",
      "남은 투자 여력: " + U.money(left),
      "첫 공시 운용사: " + (r.first_time ? "예" : "아니오"),
      "506(c) 공개 모집: " + ((r.exemptions || []).indexOf("506C") >= 0 ? "예" : "아니오"),
      "기회 점수: " + (r.score || 0) + "점 (" + (r.tier || "C") + "등급)",
      "원문: " + (r.doc_url || ""),
    ].join("\n");
  }

  function copySummary(r) {
    const text = summaryText(r);
    const done = () => B.toast("공시 요약이 클립보드에 복사되었습니다.");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    } else fallbackCopy(text, done);
  }

  function fallbackCopy(text, done) {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); done(); } catch (e) { B.modal({ title: "아래 내용을 복사하세요", body: "<p>선택한 뒤 복사해 주세요.</p><textarea style='width:100%;height:220px'>" + U.esc(text) + "</textarea>" }); }
    ta.remove();
  }

  function exportCsv() {
    if (!isPro()) {
      B.modal({
        title: "CSV 내려받기는 Pro 기능입니다",
        body: "<p>Pro에서는 지금 보고 있는 필터 결과를 공시의 모든 항목, 점수와 등급까지 포함해 CSV 파일로 내려받을 수 있습니다. 엑셀이나 구글 스프레드시트에서 바로 열 수 있습니다.</p>" +
          "<p>이 시연 버전에서는 결제 없이 Pro 화면을 미리 열어 기능을 시험해 볼 수 있습니다.</p>",
        actions: '<button class="btn accent" type="button" id="csv-preview">Pro 미리보기 후 내려받기</button>' +
          '<button class="btn ghost" type="button" data-close="1">닫기</button>',
      });
      const btn = document.getElementById("csv-preview");
      if (btn) btn.addEventListener("click", () => { B.setPlan("pro"); B.closeModal(); render(); B.toast("미리보기 모드가 켜졌습니다 — 내보내는 중."); setTimeout(exportCsv, 60); });
      return;
    }
    const rows = filtered();
    const cols = [
      ["발행사", "entity_name"], ["CIK", "cik"], ["분야", "strategy"], ["주", "state"], ["도시", "city"],
      ["공시일", "filed"], ["공시 유형", "form"], ["목표 투자금", "offering"], ["이미 모인 금액", "sold"], ["남은 금액", "remaining"],
      ["투자자 수", "investors"], ["최소 투자금", "min_investment"], ["예외 조항", "exemptions"],
      ["첫 공시", "first_time"], ["과거 공시 건수", "prior_form_d_count"], ["등급", "tier"], ["점수", "score"],
      ["대표자", "principal"], ["원문 링크", "doc_url"],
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
      B.modal({ title: "내려받기를 할 수 없습니다", body: "<p>이 브라우저에서 다운로드가 막혔습니다. 배포된 사이트에서 다시 시도해 주세요.</p>" });
      return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "formd-wire-" + (state.data.meta.window_end || "export") + ".csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    B.toast(U.num(rows.length) + "건을 내려받았습니다.");
  }

  function renderRailSummary(rows) {
    const el = document.getElementById("rail-summary");
    if (!el) return;
    const total = (state.data.offerings || []).length;
    el.textContent = U.num(rows.length) + " / 전체 " + U.num(total) + "건 공시" +
      (isPro() ? "" : " · 무료 요금제는 12건까지");
  }

  document.addEventListener("DOMContentLoaded", boot);
})();
