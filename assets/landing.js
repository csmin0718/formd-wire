/* Landing page: hydrate live numbers, the latest-filings tape and the radar status from data/meta.json. */
(function () {
  const U = window.FDWUtil;
  const I = window.FDWI18n;
  const T = (key, vars) => (I ? I.t(key, vars) : key);
  let lastMeta = null;

  function setText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  function mount(meta) {
    lastMeta = meta;
    const stats = meta.stats || {};
    const window_ = meta.meta || {};
    setText("year", new Date().getFullYear());
    if (window_.window_start) {
      setText("hero-updated", T("landing.heroUpdated", {
        days: window_.days || 7,
        start: U.shortDate(window_.window_start),
        end: U.shortDate(window_.window_end)
      }));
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

    // --- table preview (6 rows) ---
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
            "</tr>"
          );
        })
        .join("");
    }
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
      tbody.innerHTML = '<tr><td colspan="6" class="empty">' + T("landing.fallback") + "</td></tr>";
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
