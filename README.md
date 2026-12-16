# BillMeter — Multi-tenant SaaS billing & usage tracker

MSc IT project. A working front-end demo of a multi-tenant SaaS platform that meters usage, bills tenants by plan + overage, and keeps a tamper-evident (SHA-256 hash-chained) audit ledger of billing events.

## Features
- Multi-tenant workspaces (sign in to a demo tenant or create a new workspace; each tenant's data is isolated by `tenantId`)
- Usage metering (API calls, storage, seats) with limit warnings at 80% and 100%
- Billing engine: base plan fee + overage + coupon discount -> invoice; pay / failed-payment simulation; invoice download
- Plan upgrade/downgrade, team & seat management (seat limits tied to plan), API keys, 2FA toggle
- Notifications center
- Audit ledger: every billing event is hashed with the previous block's hash; "Simulate tampering" shows detection
- Platform admin panel: MRR, tenants, past-due status, coupons, plan configuration, drill-down into any tenant

## Run locally
```
npm install
npm run dev
```

## Build
```
npm run build      # output in dist/
```

## Deploy
**Vercel (recommended):** push to GitHub -> vercel.com -> Add New Project -> import the repo -> Deploy (framework auto-detected as Vite, no settings needed).
**GitHub Pages:** not configured; use Vercel or Netlify for zero-config hosting.

## Notes
This is a front-end demo: data is stored in the browser (localStorage) and billing/payments are simulated. A production version would add a backend API, a database with tenant-scoped queries, and a real payment gateway (Stripe/Razorpay). Use "Reset demo data" in the admin panel to restore the sample data.

## Tech
React 18, Vite, React Router (hash routing), Web Crypto API (SHA-256).
