/* ==========================================================================
   Checkout and paywall hooks.
   Works with any hosted checkout URL (Paddle, Polar, Creem, Stripe Payment
   Links). With no URL configured and demoMode on, the CTA opens a clearly
   labelled preview instead of pretending to charge anyone.
   ========================================================================== */
(function () {
  const KEY = "fdw:plan";
  const PERIOD_KEY = "fdw:period";
  const cfg = window.FDW || { plans: {}, demoMode: true };
  const I = window.FDWI18n;
  const T = (key, vars) => (I ? I.t(key, vars) : key);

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
      '<div class="modal" role="dialog" aria-modal="true" aria-label="' + (opts.title || T("billing.notice")) + '">' +
      '<button class="close" type="button" aria-label="' + T("billing.close") + '" data-close="1">×</button>' +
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
    // Plans still marked comingSoon cannot be bought, even if a button slips in.
    if (plan.comingSoon) {
      window.location.href = "index.html#pricing";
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
    // No checkout URL configured yet: explain, never fake a charge.
    const price = plan[billingPeriod];
    const periodLabel = T(billingPeriod === "annual" ? "billing.period.annual" : "billing.period.monthly");
    modal({
      title: T("billing.checkoutTitle"),
      body: T("billing.checkoutBody", {
        plan: plan.name, price: price, period: periodLabel,
        planId: planId, billingPeriod: billingPeriod
      }),
      actions:
        (cfg.demoMode
          ? '<button class="btn accent" type="button" data-preview="' + planId + '">' + T("billing.previewBtn") + "</button>"
          : "") +
        '<button class="btn ghost" type="button" data-close="1">' + T("billing.closeBtn") + "</button>",
    });
    const previewBtn = document.querySelector("[data-preview]");
    if (previewBtn) {
      previewBtn.addEventListener("click", () => {
        setPlan(previewBtn.getAttribute("data-preview"));
        closeModal();
        toast(T("billing.previewOn"));
        document.dispatchEvent(new CustomEvent("fdw:plan", { detail: { plan: getPlan(), preview: true } }));
      });
    }
  }

  function refreshPeriodUI(period) {
    const buttons = document.querySelectorAll("[data-period]");
    buttons.forEach((b) => b.classList.toggle("active", b.getAttribute("data-period") === period));
    document.querySelectorAll("[data-price]").forEach((node) => {
      const planId = node.getAttribute("data-price");
      const plan = (cfg.plans || {})[planId];
      if (!plan) return;
      if (planId === "free") return;
      const amount = node.querySelector("[data-amount]");
      const suffix = node.querySelector("[data-suffix]");
      if (amount) amount.textContent = "$" + plan[period].toLocaleString("en-US");
      if (suffix) suffix.textContent = T(period === "annual" ? "billing.period.annual" : "billing.period.monthly");
    });
    document.querySelectorAll("[data-note]").forEach((node) => {
      const planId = node.getAttribute("data-note");
      const plan = (cfg.plans || {})[planId];
      if (!plan) return;
      node.textContent = period === "annual"
        ? T("billing.note.annual", { list: plan.monthly * 12, save: plan.monthly * 12 - plan.annual })
        : T("billing.note.monthly");
    });
  }

  let pricingBound = false;
  function bindPricing() {
    if (pricingBound) return;
    pricingBound = true;
    document.querySelectorAll("[data-period]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const period = btn.getAttribute("data-period");
        setPeriod(period);
        refreshPeriodUI(period);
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

    refreshPeriodUI(getPeriod());
  }

  window.FDWBilling = {
    startCheckout, isPro, getPlan, setPlan, getPeriod, modal, toast, closeModal,
  };

  document.addEventListener("DOMContentLoaded", bindPricing);
  document.addEventListener("fdw:lang", () => {
    if (pricingBound) refreshPeriodUI(getPeriod());
  });
})();
