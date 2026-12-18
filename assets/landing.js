/* 랜딩 페이지: data/meta.json에서 실시간 수치를 채워 넣습니다. */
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
      setText("hero-updated", "최근 " + (window_.days || 7) + "일 · " + U.shortDate(window_.window_start) + " – " + U.shortDate(window_.window_end));
      setText("tape-window", U.shortDate(window_.window_start) + " – " + U.shortDate(window_.window_end));
    }
    setText("stat-funds", U.num(stats.pooled_new || stats.new_filings));
    setText(
      "stat-funds-sub",
      "일반 기업 " + U.num(stats.operating_new) + "건 + 정정 공시 " + U.num(stats.amendments) + "건"
    );
    setText("stat-capital", U.money(stats.stated_capital));
    setText("stat-emerging", U.num(stats.emerging_managers));
    setText("stat-median", U.money(stats.median_offering));

    const preview = meta.preview || [];
    const latest = meta.latest || preview;
    // --- 옆쪽 최신 공시 4건 ---
    const tape = document.getElementById("tape-rows");
    if (tape && latest.length) {
      tape.innerHTML = latest
        .slice(0, 4)
        .map((r) => {
          const sub = [U.strategyLabel(r.strategy), r.state].filter(Boolean).join(" · ");
          return (
            '<div class="tape-row">' +
            '<div><div class="tape-name">' + U.esc(r.entity_name) + "</div>" +
            '<div class="tape-meta">' + U.esc(sub) + (r.first_time ? " · 첫 공시" : "") + "</div></div>" +
            '<div class="tape-amt">' + U.money(r.offering) + "</div>" +
            "</div>"
          );
        })
        .join("");
    }

    // --- 이번 주 공시 표 6건 ---
    const tbody = document.getElementById("tape-table");
    if (tbody && preview.length) {
      tbody.innerHTML = preview
        .slice(0, 6)
        .map((r) => {
          const signals = [];
          if (r.tier) signals.push('<span class="badge ' + r.tier + '" title="기회 점수 ' + r.tier + '등급">' + r.tier + "</span>");
          if (r.first_time) signals.push('<span class="badge flag">첫 공시</span>');
          if ((r.exemptions || []).indexOf("506C") >= 0) signals.push('<span class="badge flag warm">506(c) 공개모집</span>');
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
    setText(
      "tape-count",
      "이 기간 공시 " + U.num(stats.new_filings) + "건 · 새 펀드 " + U.num(stats.pooled_new) + "건 · 506(c) 공개 모집 " +
        U.num(stats.general_solicitation) + "건"
    );
    if (window_.generated_at) {
      const caption = document.getElementById("tape-caption");
      if (caption) {
        caption.textContent =
          "앱과 같은 데이터에서 가져온 값입니다. 생성 시각 " + U.dateTime(window_.generated_at) +
          ". 금액은 공시에 적힌 자기신고 값이며, ‘—’는 운용사가 금액을 비워 둔 경우입니다.";
      }
    }
  }

  function fallback() {
    const tbody = document.getElementById("tape-table");
    if (tbody) {
      tbody.innerHTML =
        '<tr><td colspan="6" class="empty">실시간 데이터를 불러오지 못했습니다. ' +
        "이 폴더를 http 서버로 열거나(예: <code>python3 -m http.server</code>) 배포된 사이트에서 새로고침해 주세요.</td></tr>";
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
