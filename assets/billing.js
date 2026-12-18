/* ==========================================================================
   Checkout + paywall hooks.
   Works with any hosted checkout URL (Paddle, Polar, Creem, Stripe Payment
   Links, Toss Payments). With no URL configured and demoMode on, the CTA opens a
   clearly-labelled preview instead of pretending to charge anyone.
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
      '<div class="modal" role="dialog" aria-modal="true" aria-label="' + (opts.title || "Dialog") + '">' +
      '<button class="close" type="button" aria-label="Close" data-close="1">×</button>' +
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
    // No checkout URL configured yet: explain, never fake a charge.
    const price = plan[billingPeriod];
    modal({
      title: "Checkout is not wired up yet",
      body:
        "<p>This build ships without live payment links so nothing can be charged by accident. " +
        "The plan you picked is <strong>" + plan.name + " · $" + price +
        (billingPeriod === "annual" ? "/year" : "/month") + "</strong>.</p>" +
        "<p>To turn this button into a real checkout:</p>" +
        "<ol>" +
        "<li>Create a product for this price at Paddle, Polar, Creem or Stripe Payment Links.</li>" +
        "<li>Copy its hosted checkout URL.</li>" +
        "<li>Paste it into <code>assets/config.js</code> under <code>plans." + planId + ".checkout." + billingPeriod + "</code>.</li>" +
        "</ol>" +
        "<p>Until then you can open the full Pro view in preview mode — no payment, nothing stored but a flag in this browser.</p>",
      actions:
        (cfg.demoMode
          ? '<button class="btn accent" type="button" data-preview="' + planId + '">Preview the Pro view</button>'
          : "") +
        '<button class="btn ghost" type="button" data-close="1">Close</button>',
    });
    const previewBtn = document.querySelector("[data-preview]");
    if (previewBtn) {
      previewBtn.addEventListener("click", () => {
        setPlan(previewBtn.getAttribute("data-preview"));
        closeModal();
        toast("Preview mode on — Pro view unlocked in this browser only.");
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
          if (suffix) suffix.textContent = period === "annual" ? "/yr" : "/mo";
        });
        document.querySelectorAll("[data-note]").forEach((node) => {
          const planId = node.getAttribute("data-note");
          const plan = (cfg.plans || {})[planId];
          if (!plan) return;
          node.textContent =
            period === "annual"
              ? "Billed yearly — $" + plan.monthly * 12 + " list, you save $" + (plan.monthly * 12 - plan.annual)
              : "Billed monthly, cancel anytime";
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
    // restore the saved period on load
    const saved = getPeriod();
    const active = document.querySelector('[data-period="' + saved + '"]');
    if (active && !active.classList.contains("active")) active.click();
  }

  window.FDWBilling = {
    startCheckout, isPro, getPlan, setPlan, getPeriod, modal, toast, closeModal,
  };

  document.addEventListener("DOMContentLoaded", bindPricing);
})();
