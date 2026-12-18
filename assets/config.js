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
      Polar's License Key benefits issue a key for every Pro and Studio
      purchase. The app validates the key the customer pastes in with Polar's
      public, unauthenticated customer-portal endpoint (no secret is shipped):
        POST https://api.polar.sh/v1/customer-portal/license-keys/validate
      No serverless function is needed. `polar.proBenefitId` unlocks Pro,
      `polar.studioBenefitId` unlocks Studio; a key that is invalid, revoked
      or expired comes back 404 and the browser drops back to the Free tier.

   3. DEMO MODE
      When a plan link is empty, demoMode lets a visitor preview the Pro view
      from the browser with no payment. Set it to false once checkout is live.
   ========================================================================== */

window.FDW = {
  brand: "FormD Wire",
  contact: "csmin0718@gmail.com",
  demoMode: false,
  licenseApi: "https://api.polar.sh/v1/customer-portal/license-keys/validate",
  checkoutProvider: "polar",
  polar: {
    organizationId: "8c33f820-3e46-430d-abf9-94e7ab1b8566",
    proBenefitId: "0f4faeca-8e5e-4a01-bbf0-bade91bac8e7",
    studioBenefitId: "5d1a480e-f6de-4459-a6bb-5d7d67167d00",
  },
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
      // Studio is not on sale yet: the API, webhooks, seats and history are
      // still planned. The card is labelled "Coming soon" and the checkout
      // links below stay unused until those features ship.
      comingSoon: true,
      checkout: {
        monthly: "https://buy.polar.sh/polar_cl_W7yBl6vejxLnaq8nf6u8oMWMfkyxUJjgMJ8Mk0oW2Ta",
        annual: "https://buy.polar.sh/polar_cl_LHCp4O7V2s55agjsJ7B73aXXqyAjR14XeezBp3cu7sh",
      },
    },
  },
  // Rows the free tier can read without a subscription.
  freeRowLimit: 12,
};
