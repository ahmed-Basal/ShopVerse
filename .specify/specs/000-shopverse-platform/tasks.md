# Master Roadmap Index: ShopVerse Platform

This master task index tracks completion across all **5 gap-closure & feature specs** derived from the full ShopVerse audit.

---

## Execution Order & Dependencies

```mermaid
flowchart LR
    S001["001 Security & Auth\n(P0)"] --> S002["002 Commerce & Orders\n(P0/P1)"]
    S002 --> S003["003 Backend-Frontend Parity\n(P1)"]
    S003 --> S004["004 Storefront UX & Discovery\n(P2)"]
    S001 --> S005["005 Prod Ops & Observability\n(P2/P3)"]
```

---

## Spec Checklist

- [x] **Spec `001`** â€” [Security Hardening & Auth Lifecycle](../001-security-hardening-and-auth/tasks.md) (`P0` â€” 18 tasks)
  - Fix IDOR, Stripe webhook bypass, deactivated-user login, password reset/change flaws, unrestricted `/upload`, API key hashing + permission matching, edge security (`helmet`, CORS, rate limits, upload caps, validators), refresh tokens + logout + email verification + Angular 401 interceptor.
- [x] **Spec `002`** â€” [Commerce Integrity, Orders & Payments](../002-commerce-integrity-and-orders/tasks.md) (`P0/P1` â€” 17 tasks)
  - Atomic `prisma.$transaction` stock checks, await + idempotent Stripe webhooks, Order `status` state machine, cancellation & stock restoration, Stripe refunds, coupon usage limits, live cart pricing, EGP/USD currency alignment, saved addresses in checkout, printable invoices.
- [x] **Spec `003`** â€” [Backend-to-Frontend Parity & UI Bug Fixes](../003-backend-to-frontend-parity/tasks.md) (`P1` â€” 19 tasks)
  - Profile Edit, Change Password, Deactivate Account, Admin User CRUD/Roles/Password, Admin Coupon Edit, Review Edit/Delete & Admin Moderation, Product Admin Brand/Subcategory selectors, Single Order Detail view, API Keys UI, Manager RBAC UI alignment, CSS contrast / `imageUrl` / `priceAfterDiscount` / footer fixes.
- [x] **Spec `004`** â€” [Storefront UX, Discovery, i18n & Dark Mode](../004-storefront-ux-and-discovery/tasks.md) (`P2` â€” 15 tasks)
  - Faceted filters + pagination on `/products`, global navbar search, product variants/SKUs, Dark Mode, Arabic i18n + RTL, dedicated 404 + legal/help pages, SSR SEO titles/meta, DB-backed persistent notifications.
- [x] **Spec `005`** â€” [Production Ops, Observability, Analytics & Testing](../005-production-ops-and-observability/tasks.md) (`P2/P3` â€” 17 tasks)
  - Wire Redis/BullMQ/Pino/Prometheus/SSE Hub, remove Mongoose `models/` & dead dependencies, single `PrismaClient`, cloud media storage (S3/R2), DB indexes, `/health` & `/ready` + graceful shutdown, Admin Analytics charts & CSV export, Docker, GitHub Actions CI, backend Jest/Supertest + refreshed Playwright E2E suite.
