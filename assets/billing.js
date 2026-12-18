/* ==========================================================================
   결제·페이월 훅.
   호스팅 결제 페이지 URL(Paddle, Polar, Creem, Stripe Payment Links, Toss
   Payments)과 연동됩니다. URL이 비어 있고 demoMode가 켜져 있으면, 결제를
   흉내 내지 않고 '미리보기' 화면만 열어 줍니다.
   ========================================================================== */
(function () {
  const KEY = "fdw:plan";
  const PERIOD_KEY = "fdw:period";
  const cfg = window.FDW || { plans: {}, demoMode: true };

  function getPlan() {
    try { return localStorage.getItem(KEY) || "free"; } catch (e) { return "free"; }
  }
  function setPlan(plan) {
    try { localStorage.setItem(KEY, plan); } catch (e) {}
    document.dispatchEvent(new CustomEvent("fdw:plan", { detail: { plan } }));
  }
  function getPeriod() {
    try { return localStorage.getItem(PERIOD_KEY) || "monthly"; } catch (e) { return "monthly"; }
  }
  function setPeriod(period) {
    try { localStorage.setItem(PERIOD_KEY, period); } catch (e) {}
    document.dispatchEvent(new CustomEvent("fdw:period", { detail: { period } }));
  }
  function isPro() {
    const plan = getPlan();
    return plan === "pro" || plan === "studio";
  }

  function toast(message, ms) {
    const el = document.createElement("div");
    el.className = "toast";
    el.setAttribute("role", "status");
    el.textContent = message;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), ms || 2600);
  }

  function closeModal() {
    const root = document.getElementById("modal-root");
    if (root) root.innerHTML = "";
    document.removeEventListener("keydown", onKey);
  }
  function onKey(e) {
    if (e.key === "Escape") closeModal();
  }
  function modal(opts) {
    const root = document.getElementById("modal-root");
    if (!root) return;
    root.innerHTML =
      '<div class="modal-backdrop" data-close="1">' +
      '<div class="modal" role="dialog" aria-modal="true" aria-label="' + (opts.title || "안내") + '">' +
      '<button class="close" type="button" aria-label="닫기" data-close="1">×</button>' +
      "<h3>" + opts.title + "</h3>" +
      opts.body +
      (opts.actions ? '<div class="modal-actions">' + opts.actions + "</div>" : "") +
      "</div></div>";
    root.querySelectorAll("[data-close]").forEach((node) => {
      node.addEventListener("click", (e) => {
        if (e.target === node) closeModal();
      });
    });
    document.addEventListener("keydown", onKey);
    const focusable = root.querySelector(".modal-actions .btn, .modal .close");
    if (focusable) focusable.focus();
  }

  function startCheckout(planId, period, email) {
    const plan = (cfg.plans || {})[planId];
    const billingPeriod = period || getPeriod();
    if (!plan) return;
    if (planId === "free") {
      window.location.href = "app.html";
      return;
    }
    const url = plan.checkout && plan.checkout[billingPeriod];
    if (url) {
      const link = new URL(url, window.location.href);
      if (email) link.searchParams.set("checkout[email]", email);
      link.searchParams.set("checkout[custom][plan]", planId);
      link.searchParams.set("checkout[custom][period]", billingPeriod);
      window.location.href = link.toString();
      return;
    }
    // 아직 결제 URL이 없을 때: 결제를 흉내 내지 않고 안내만 합니다.
    const price = plan[billingPeriod];
    modal({
      title: "아직 결제 연동 전입니다",
      body:
        "<p>이 시연 버전에는 실제 결제 링크가 연결되어 있지 않아, 실수로 금액이 청구되지 않습니다. " +
        "선택하신 요금제는 <strong>" + plan.name + " · $" + price +
        (billingPeriod === "annual" ? "/년" : "/월") + "</strong>입니다.</p>" +
        "<p>이 버튼을 실제 결제로 바꾸려면:</p>" +
        "<ol>" +
        "<li>Paddle, Polar, Creem 또는 Stripe 결제 페이지에서 이 요금의 상품을 만듭니다.</li>" +
        "<li>호스팅 결제 페이지 URL을 복사합니다.</li>" +
        "<li><code>assets/config.js</code>의 <code>plans." + planId + ".checkout." + billingPeriod + "</code>에 붙여 넣습니다.</li>" +
        "</ol>" +
        "<p>그 전까지는 결제 없이 이 브라우저에서만 Pro 화면을 미리 열어 볼 수 있습니다.</p>",
      actions:
        (cfg.demoMode
          ? '<button class="btn accent" type="button" data-preview="' + planId + '">Pro 화면 미리보기</button>'
          : "") +
        '<button class="btn ghost" type="button" data-close="1">닫기</button>',
    });
    const previewBtn = document.querySelector("[data-preview]");
    if (previewBtn) {
      previewBtn.addEventListener("click", () => {
        setPlan(previewBtn.getAttribute("data-preview"));
        closeModal();
        toast("미리보기 모드가 켜졌습니다 — 이 브라우저에서만 Pro 화면이 열립니다.");
        document.dispatchEvent(new CustomEvent("fdw:plan", { detail: { plan: getPlan(), preview: true } }));
      });
    }
  }

  let pricingBound = false;
  function bindPricing() {
    if (pricingBound) return;
    pricingBound = true;
    const buttons = document.querySelectorAll("[data-period]");
    buttons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const period = btn.getAttribute("data-period");
        setPeriod(period);
        buttons.forEach((b) => b.classList.toggle("active", b === btn));
        document.querySelectorAll("[data-price]").forEach((node) => {
          const planId = node.getAttribute("data-price");
          const plan = (cfg.plans || {})[planId];
          if (!plan) return;
          if (planId === "free") return;
          const amount = node.querySelector("[data-amount]");
          const suffix = node.querySelector("[data-suffix]");
          if (amount) amount.textContent = "$" + plan[period].toLocaleString("en-US");
          if (suffix) suffix.textContent = period === "annual" ? "/년" : "/월";
        });
        document.querySelectorAll("[data-note]").forEach((node) => {
          const planId = node.getAttribute("data-note");
          const plan = (cfg.plans || {})[planId];
          if (!plan) return;
          node.textContent =
            period === "annual"
              ? "연 결제 — 정가 $" + plan.monthly * 12 + " 대비 $" + (plan.monthly * 12 - plan.annual) + " 절약"
              : "월 결제, 언제든 해지";
        });
      });
    });

    document.querySelectorAll("[data-checkout]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        startCheckout(btn.getAttribute("data-checkout"));
      });
    });
    document.querySelectorAll('[data-plan="free"]').forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        window.location.href = "app.html";
      });
    });
    // 저장해 둔 결제 주기를 불러옵니다.
    const saved = getPeriod();
    const active = document.querySelector('[data-period="' + saved + '"]');
    if (active && !active.classList.contains("active")) active.click();
  }

  window.FDWBilling = {
    startCheckout, isPro, getPlan, setPlan, getPeriod, modal, toast, closeModal,
  };

  document.addEventListener("DOMContentLoaded", bindPricing);
})();
