/* FormD Wire readability layer — 2026-12-24
   Splits long glued text blocks into short paragraphs (2-3 sentences each).
   Text itself is preserved word for word; only paragraph breaks are added.
   Runs after report.js renders, and again on language switch / re-render. */
(function () {
  "use strict";

  var TARGETS = [
    ".lede", ".note-box", ".chart-note", ".dc-body",
    ".plain-list li", ".takeaways li", ".dc-points li",
    ".hero-note", ".sub-note", "table td .small", ".fdw-bn-summary", ".fdw-detail-body p", ".fdw-tm-body", ".e10-detail-body p"
  ].join(",");
  var MIN_LEN = 260;      // only split blocks longer than this
  var PARA_TARGET = 200;  // aim for ~200 chars per paragraph

  function protect(s) {
    return s
      .replace(/(?:[A-Z]\.){2,}/g, function (m) { return m.replace(/\./g, "\u0001"); })
      .replace(/(\d)\.(\d)/g, "$1\u0001$2")                 // 5,246.43 / 1.34%
      .replace(/([A-Z])\.(\d)/g, "$1\u0001$2")              // S.6088
      .replace(/([A-Za-z])\.([A-Za-z])/g, "$1\u0001$2")     // Investing.com, H.I.G.
      .replace(/\bU\.S\./g, "U\u0001S\u0001")
      .replace(/\bU\.K\./g, "U\u0001K\u0001")
      .replace(/\be\.g\./g, "e\u0001g\u0001")
      .replace(/\bi\.e\./g, "i\u0001e\u0001")
      .replace(/\b(Mr|Mrs|Ms|Dr|vs|No|Inc|Corp|Ltd|St)\./g, "$1\u0001");
  }
  function restore(s) { return s.replace(/\u0001/g, "."); }

  function sentences(text) {
    var t = protect(text.replace(/\s+/g, " ").trim());
    var parts = t.match(/[^.!?。]+[.!?。]+["'”’)]*\s*/g) || [];
    var joined = parts.join("");
    if (joined.length < t.length) parts.push(t.slice(joined.length));
    var out = parts.map(function (p) { return restore(p).trim(); }).filter(Boolean);
    var norm = function (x) { return x.replace(/\s+/g, " ").trim(); };
    if (norm(out.join(" ")) !== norm(text)) return [norm(text)]; // never lose a character
    return out;
  }

  function paragraphs(text) {
  if (/\n\s*\n/.test(text)) return text.split(/\n\s*\n/).map(function (p) { return p.trim(); }).filter(Boolean);
    var out = [], cur = "";
    sentences(text).forEach(function (s) {
      var numbered = /^(\(\d+\)|[①-⑩]|\d+[.)]\s)/.test(s);
      if (cur && (numbered || cur.length + s.length > PARA_TARGET)) {
        out.push(cur); cur = s;
      } else {
        cur = cur ? cur + " " + s : s;
      }
    });
    if (cur) out.push(cur);
    return out;
  }

  function splitBlock(el) {
    if (el.dataset.fdwReadable) return;
    if (el.querySelector("a,button,table,ul,ol,svg,input,select")) return;
    var text = el.textContent || "";
    if (text.trim().length < MIN_LEN) return;
    var paras = paragraphs(text);
    if (paras.length < 2) return;
    el.dataset.fdwReadable = "1";
    el.textContent = "";
    paras.forEach(function (p) {
      var node = document.createElement("p");
      node.className = "fdw-rp";
      node.textContent = p;
      el.appendChild(node);
    });
  }

  /* Sources block: one source per line, links preserved. */
  function splitSources(el) {
    if (el.dataset.fdwReadable) return;
    var links = Array.prototype.slice.call(el.querySelectorAll("a"));
    if (links.length < 3) return;
    el.dataset.fdwReadable = "1";
    var head = el.querySelector(".src-inline-h");
    var headText = head ? head.textContent : (el.firstChild && el.firstChild.nodeType === 3 ? el.firstChild.textContent : "");
    var ul = document.createElement("ul");
    ul.className = "fdw-src-list";
    links.forEach(function (a) {
      var li = document.createElement("li");
      li.appendChild(a.cloneNode(true));
      ul.appendChild(li);
    });
    el.textContent = "";
    if (headText) {
      var h = document.createElement("span");
      h.className = "src-inline-h";
      h.textContent = headText;
      el.appendChild(h);
    }
    el.appendChild(ul);
  }

  var busy = false;
  function run() {
    if (busy) return;
    busy = true;
    try {
      document.querySelectorAll(TARGETS).forEach(splitBlock);
      document.querySelectorAll(".src-inline,.fdw-bn-foot span,.mr-foot,.fdw-tm-src,.e10-src").forEach(splitSources);
    } finally { busy = false; }
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { sentences: sentences, paragraphs: paragraphs };
    return;
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", run);
  } else { run(); }
  document.addEventListener("fdw:lang", function () { setTimeout(run, 50); });
  if (window.MutationObserver) {
    var timer = null;
    new MutationObserver(function () {
      clearTimeout(timer);
      timer = setTimeout(run, 120);
    }).observe(document.body, { childList: true, subtree: true });
  }
})();
