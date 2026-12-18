/* Landing page: hydrate the live numbers from data/meta.json. */
(function () {
  const U = window.FDWUtil;

  function setText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  function mount(meta) {
    const stats = meta.stats || {};
    const window_ = meta.meta || {};
    setText("year", new Date().getFullYear());
    if (window_.window_start) {
      setText("hero-updated", "window " + U.shortDate(window_.window_start) + "–" + U.shortDate(window_.window_end));
      setText("tape-window", U.shortDate(window_.window_start) + " – " + U.shortDate(window_.window_end));
    }
    setText("stat-funds", U.num(stats.pooled_new || stats.new_filings));
    setText(
      "stat-funds-sub",
      U.num(stats.operating_new) + " operating companies + " + U.num(stats.amendments) + " amendments"
    );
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
          const meta = [r.strategy, r.state].filter(Boolean).join(" · ");
          return (
            '<div class="tape-row">' +
            '<div><div class="tape-name">' + U.esc(r.entity_name) + "</div>" +
            '<div class="tape-meta">' + U.esc(meta) + (r.first_time ? " · first-time" : "") + "</div></div>" +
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
          if (r.tier) signals.push('<span class="badge ' + r.tier + '">' + r.tier + "</span>");
          if (r.first_time) signals.push('<span class="badge flag">first-time</span>');
          if ((r.exemptions || []).indexOf("506C") >= 0) signals.push('<span class="badge flag warm">506(c)</span>');
          return (
            "<tr>" +
            "<td><div class=\"cell-name\">" + U.esc(r.entity_name) + "</div>" +
            '<div class="cell-sub">' + U.esc([r.city, r.state].filter(Boolean).join(", ")) + "</div></td>" +
            "<td>" + U.esc(r.strategy) + "</td>" +
            '<td class="num">' + U.shortDate(r.filed) + "</td>" +
            '<td class="right num">' + U.money(r.offering) + "</td>" +
            '<td class="right num">' + U.money(r.sold, { zeroDash: true }) + "</td>" +
            "<td>" + signals.join(" ") + "</td>" +
            "</tr>"
          );
        })
        .join("");
    }
    setText(
      "tape-count",
      U.num(stats.new_filings) + " filings in the window · " + U.num(stats.pooled_new) + " new funds · " +
        U.num(stats.general_solicitation) + " open to general solicitation"
    );
    if (window_.generated_at) {
      const caption = document.getElementById("tape-caption");
      if (caption) {
        caption.textContent =
          "Pulled from the feed the app runs on, generated " +
          new Date(window_.generated_at).toUTCString().replace("GMT", "UTC") +
          ". Amounts are as filed and often self-reported; “—” means the manager left it blank.";
      }
    }
  }

  function fallback() {
    const tbody = document.getElementById("tape-table");
    if (tbody) {
      tbody.innerHTML =
        '<tr><td colspan="6" class="empty">Live data could not be loaded. ' +
        "Serve this folder over http (for example <code>python3 -m http.server</code>) " +
        "or deploy it, then reload.</td></tr>";
    }
    ["stat-funds", "stat-capital", "stat-emerging", "stat-median"].forEach((id) => setText(id, "—"));
  }

  fetch("data/meta.json", { cache: "no-store" })
    .then((r) => {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    })
    .then(mount)
    .catch(fallback);
})();
