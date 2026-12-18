/* Landing page: hydrate live numbers, the latest-filings tape, the Form D capital chart and the radar status from data/meta.json. */
(function () {
  const U = window.FDWUtil;
  const I = window.FDWI18n;
  const T = (key, vars) => (I ? I.t(key, vars) : key);
  let lastMeta = null;

  function setText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  }
  function isKo() { return I ? I.getLang() === "ko" : false; }

  // One-line "direction (read)" for a Form D row: where the capital is in its raise.
  function flowDirection(r) {
    const ko = isKo();
    const ratio = (r.offering && r.sold) ? r.sold / r.offering : 0;
    const open = (r.exemptions || []).indexOf("506C") >= 0;
    if (r.is_amendment) return ko ? "정정 공시 — 기존 모집 업데이트" : "Amendment — update to an existing raise";
    if (r.first_time && open) return ko ? "신생 운용사 공개 모집 — 가장 이른 유입 신호" : "New manager, openly raising — earliest inflow signal";
    if (r.first_time) return ko ? "신생 운용사 — 첫 자금 모집" : "New manager — first capital raise";
    if (ratio >= 0.8) return ko ? "마감 임박 — 자금 대부분 확보" : "Nearly closed — most capital already raised";
    if (r.sold === 0) return ko ? "막 시작 — 아직 판매 전" : "Just opened — nothing sold yet";
    if (r.tier === "A") return ko ? "A등급 — 자금 유입 가시성 높음" : "Tier A — high-visibility inflow";
    return ko ? "모집 진행 중" : "Raising in progress";
  }

  function esc(s) { return U.esc(s); }

  // Simple horizontal SVG bar chart of stated capital by strategy.
  function strategyChart(rows) {
    const list = (rows || []).filter((r) => r.capital > 0).slice(0, 7);
    if (!list.length) return "";
    const rowH = 24, labelW = 150, valW = 72, W = 620;
    const max = Math.max.apply(null, list.map((r) => r.capital).concat([1]));
    const chartW = W - labelW - valW;
    const H = list.length * rowH + 6;
    const chartLabel = isKo() ? "이번 주 분야별 자금조달 — SEC Form D" : "Capital raised by strategy this week — SEC Form D";
    let out = '<svg class="hb" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(chartLabel) + '" preserveAspectRatio="xMinYMin meet">';
    list.forEach((r, i) => {
      const y = i * rowH;
      const bw = Math.max(2, Math.round(r.capital / max * chartW));
      out += '<text class="hb-label" x="' + (labelW - 8) + '" y="' + (y + 16) + '" text-anchor="end">' + esc(U.strategyLabel(r.label)) + "</text>";
      out += '<rect class="hb-pos" x="' + labelW + '" y="' + (y + 5) + '" width="' + bw + '" height="12" rx="2"></rect>';
      out += '<text class="hb-val" x="' + (labelW + bw + 6) + '" y="' + (y + 16) + '">' + esc(U.money(r.capital)) + "</text>";
    });
    out += "</svg>";
    return out;
  }

  function mount(meta) {
    lastMeta = meta;
    const stats = meta.stats || {};
    const window_ = meta.meta || {};
    setText("year", new Date().getFullYear());
    if (window_.window_start) {
      setText("tape-window", U.shortDate(window_.window_start) + " – " + U.shortDate(window_.window_end));
    }
    setText("stat-funds", U.num(stats.pooled_new || stats.new_filings));
    setText("stat-funds-sub", T("landing.statFundsSub", {
      op: U.num(stats.operating_new),
      am: U.num(stats.amendments)
    }));
    setText("stat-capital", U.money(stats.stated_capital));
    setText("stat-emerging", U.num(stats.emerging_managers));
    setText("stat-median", U.money(stats.median_offering));

    const preview = meta.preview || [];
    const latest = meta.latest || preview;
    // --- side tape (4 latest) ---
    const tape = document.getElementById("tape-rows");
    if (tape && latest.length) {
      tape.innerHTML = latest
        .slice(0, 4)
        .map((r) => {
          const sub = [U.strategyLabel(r.strategy), r.state].filter(Boolean).join(" · ");
          return (
            '<div class="tape-row">' +
            '<div><div class="tape-name">' + U.esc(r.entity_name) + "</div>" +
            '<div class="tape-meta">' + U.esc(sub) + (r.first_time ? T("landing.firstSuffix") : "") + "</div></div>" +
            '<div class="tape-amt">' + U.money(r.offering) + "</div>" +
            "</div>"
          );
        })
        .join("");
    }

    // --- table preview (6 rows) with a direction reading ---
    const tbody = document.getElementById("tape-table");
    if (tbody && preview.length) {
      tbody.innerHTML = preview
        .slice(0, 6)
        .map((r) => {
          const signals = [];
          if (r.tier) signals.push('<span class="badge ' + r.tier + '" title="' + U.esc(T("landing.badgeTierTitle", { tier: r.tier })) + '">' + r.tier + "</span>");
          if (r.first_time) signals.push('<span class="badge flag">' + U.esc(T("landing.badgeFirst")) + "</span>");
          if ((r.exemptions || []).indexOf("506C") >= 0) signals.push('<span class="badge flag warm">' + U.esc(T("landing.badge506c")) + "</span>");
          return (
            "<tr>" +
            '<td><div class="cell-name">' + U.esc(r.entity_name) + "</div>" +
            '<div class="cell-sub">' + U.esc([r.city, r.state].filter(Boolean).join(", ")) + "</div></td>" +
            "<td>" + U.esc(U.strategyLabel(r.strategy)) + "</td>" +
            '<td class="num">' + U.shortDate(r.filed) + "</td>" +
            '<td class="right num">' + U.money(r.offering) + "</td>" +
            '<td class="right num">' + U.money(r.sold, { zeroDash: true }) + "</td>" +
            "<td>" + signals.join(" ") + "</td>" +
            '<td><span class="sig">' + U.esc(flowDirection(r)) + "</span></td>" +
            "</tr>"
          );
        })
        .join("");
    }
    // --- capital by strategy chart ---
    const chart = document.getElementById("strategy-chart");
    if (chart) chart.innerHTML = strategyChart(stats.by_strategy);

    setText("tape-count", T("landing.tapeCount", {
      n: U.num(stats.new_filings),
      pooled: U.num(stats.pooled_new),
      gen: U.num(stats.general_solicitation)
    }));
    if (window_.generated_at) {
      const caption = document.getElementById("tape-caption");
      if (caption) caption.textContent = T("landing.caption", { time: U.dateTime(window_.generated_at) });
    }

    // --- monthly radar auto-refresh status ---
    const radar = document.getElementById("radar-status");
    if (radar && window_.generated_at) {
      radar.innerHTML = T("radar.status", {
        time: U.dateTime(window_.generated_at),
        start: U.shortDate(window_.window_start),
        end: U.shortDate(window_.window_end),
        records: U.num(window_.records || stats.filings_total),
        failures: U.num(window_.failures === undefined ? 0 : window_.failures)
      });
    }
  }

  function fallback() {
    const tbody = document.getElementById("tape-table");
    if (tbody) {
      tbody.innerHTML = '<tr><td colspan="7" class="empty">' + T("landing.fallback") + "</td></tr>";
    }
    ["stat-funds", "stat-capital", "stat-emerging", "stat-median"].forEach((id) => setText(id, "—"));
    const radar = document.getElementById("radar-status");
    if (radar) radar.innerHTML = T("radar.status", {
      time: "—", start: "—", end: "—", records: "—", failures: "—"
    });
  }

  fetch("data/meta.json", { cache: "no-store" })
    .then((r) => {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    })
    .then(mount)
    .catch(fallback);

  document.addEventListener("fdw:lang", () => {
    if (lastMeta) mount(lastMeta); else fallback();
  });
})();
