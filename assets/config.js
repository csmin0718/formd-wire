/* ==========================================================================
   FormD Wire — runtime configuration.

   Everything a launch needs to change lives in this one file:

   1. CHECKOUT LINKS
      Paste the hosted checkout URL of each plan. Any hosted checkout works:
        Paddle       → Checkout link per price
        Polar        → Products → [Product] → Checkout link
        Creem        → Products → Checkout URL
        Stripe       → Payment Links (stripe.com/payment-links)
        Toss Payments → 결제 링크 (requires a Korean business registration)
      Stripe Payment Links and Toss Payments payment links work the same way:
      any URL that opens a hosted checkout page.

   2. LICENSING
      A static site cannot keep a secret. Real gating needs a tiny serverless
      function that validates the licence key the checkout provider issues
      (Paddle / Polar / Creem all expose a licence or subscription API; see
      README, "Wiring the paywall"). `licenseApi` is the endpoint the app calls.

   3. DEMO MODE
      When a plan link is empty, demoMode lets a visitor preview the Pro view
      from the browser with no payment. Set it to false once checkout is live.
   ========================================================================== */

window.FDW = {
  brand: "FormD Wire",
  contact: "hello@formdwire.com",
  demoMode: false,
  trialDays: 7,
  licenseApi: "", // e.g. "/api/license" — serverless function, see README
  checkoutProvider: "polar",
  plans: {
    free: { name: "Free", monthly: 0, annual: 0, checkout: { monthly: "", annual: "" } },
    pro: {
      name: "Pro",
      monthly: 79,
      annual: 790,
      checkout: {
        monthly: "https://buy.polar.sh/polar_cl_94qrL5skWYoasAPBpHsh6MpaH4aSLd1tAEhYg4LIr9c",
        annual: "https://buy.polar.sh/polar_cl_5z4bHitLgSDl4mcLBprp37W6aG9sBGxzuMKAr1R9Epa",
      },
    },
    studio: {
      name: "Studio",
      monthly: 249,
      annual: 2490,
      checkout: {
        monthly: "https://buy.polar.sh/polar_cl_W7yBl6vejxLnaq8nf6u8oMWMfkyxUJjgMJ8Mk0oW2Ta",
        annual: "https://buy.polar.sh/polar_cl_LHCp4O7V2s55agjsJ7B73aXXqyAjR14XeezBp3cu7sh",
      },
    },
  },
  // Rows the free tier can read without a subscription.
  freeRowLimit: 12,
};
