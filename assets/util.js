/* Formatting helpers shared by the landing page and the feed. */
(function () {
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function money(value, opts) {
    opts = opts || {};
    if (value === null || value === undefined || Number.isNaN(value)) return "—";
    if (value === 0 && opts.zeroDash) return "—";
    const abs = Math.abs(value);
    let out;
    if (abs >= 1e9) out = "$" + (value / 1e9).toFixed(abs >= 1e10 ? 1 : 2) + "B";
    else if (abs >= 1e6) out = "$" + (value / 1e6).toFixed(abs >= 1e8 ? 0 : 1) + "M";
    else if (abs >= 1e3) out = "$" + Math.round(value / 1e3) + "K";
    else out = "$" + value.toLocaleString("en-US");
    return out.replace(".0M", "M").replace(".0B", "B");
  }

  function num(value) {
    if (value === null || value === undefined) return "—";
    return Number(value).toLocaleString("en-US");
  }

  function shortDate(iso) {
    if (!iso) return "—";
    const [y, m, d] = iso.split("-").map(Number);
    return MONTHS[(m || 1) - 1] + " " + d;
  }

  function longDate(iso) {
    if (!iso) return "—";
    const [y, m, d] = iso.split("-").map(Number);
    return MONTHS[(m || 1) - 1] + " " + d + ", " + y;
  }

  function relDate(iso, today) {
    if (!iso) return "—";
    const then = Date.parse(iso + "T00:00:00Z");
    const now = today ? Date.parse(today + "T00:00:00Z") : Date.now();
    const days = Math.round((now - then) / 86400000);
    if (days <= 0) return "today";
    if (days === 1) return "1d ago";
    if (days < 7) return days + "d ago";
    return shortDate(iso);
  }

  function esc(s) {
    return String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
  }

  function titleCase(s) {
    return String(s || "").toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase());
  }

  window.FDWUtil = { money, num, shortDate, longDate, relDate, esc, titleCase, MONTHS };
})();
