<div align="center">

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="docs/assets/shopverse-logo-animated.gif" />
  <img src="docs/assets/shopverse-logo-static.png" alt="ShopVerse — Multi-Tenant Commerce SaaS & B2B Platform" width="460" height="110" />
</picture>

**A Multi-Tenant Commerce SaaS & B2B Organization Workspaces platform built as a Well-Architected Modular Monolith with Angular 17, Node.js/Express, PostgreSQL Row-Level Security (RLS), Prisma ORM, and Dual-Layer Stripe Billing.**

[![Angular 17](https://img.shields.io/badge/Angular-17-DD0031?style=flat-square&logo=angular&logoColor=white)](https://angular.dev/)
[![Node.js & Express](https://img.shields.io/badge/Node.js-Modular_Monolith-339933?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![PostgreSQL RLS](https://img.shields.io/badge/PostgreSQL-RLS_%2B_Prisma-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://www.prisma.io/)
[![Stripe Dual-Layer](https://img.shields.io/badge/Stripe-Subscriptions_%2B_Checkout-635BFF?style=flat-square&logo=stripe&logoColor=white)](https://stripe.com/)
[![Well-Architected](https://img.shields.io/badge/Well--Architected-4%2F4_Passed-0F6B50?style=flat-square)](web%20api/architecture/blueprint.yaml)
[![Playwright E2E](https://img.shields.io/badge/Playwright_E2E-11%2F11_Passed-2EAD33?style=flat-square&logo=playwright&logoColor=white)](frontend/e2e/saas-e2e.spec.ts)

<br />

<img src="docs/screenshots/01-home.png" alt="ShopVerse Light Editorial Storefront Home" width="100%" />

</div>

---

## Overview

ShopVerse turns a single-store codebase into a production-ready **Multi-Tenant E-Commerce SaaS** that supports both **Shopify-style isolated merchant storefronts** and **B2B corporate purchasing workspaces**:

- **Multi-Tenant SaaS Isolation (Defence-in-Depth)** — Every merchant store runs inside an isolated tenant (`shopverse`, `techvault`, or newly onboarded stores) with `AsyncLocalStorage` context propagation, a fail-closed Prisma tenant extension (`$extends`), PostgreSQL `FORCE ROW LEVEL SECURITY` (`web api/prisma/rls.sql`), tenant-leading composite indexes, per-tenant rate limiting, and plan quota enforcement.
- **Modular Monolith Architecture (Well-Architected Verified)** — 7 strict business modules (`tenancy`, `billing`, `organizations`, `identity`, `catalog`, `commerce`, `governance`) wired via a single Composition Root (`web api/src/bootstrap/index.js`) with public `api/` contracts, Clean Architecture inward dependency rules, and automated CI checks (`npm run arch:check`).
- **B2B Organization Workspaces (`/dashboard/organizations`)** — Pro & Enterprise storefronts can onboard corporate buyers with monthly spending budgets, per-member spending limits, PO numbers, and multi-role approval workflows (`org_owner`, `approver`, `buyer`) that automatically restore stock and budget when rejected.
- **Dual-Layer Stripe Architecture** —
  1. **SaaS Subscriptions & Billing (`/dashboard/billing`):** `Free`, `Pro`, and `Enterprise` tiers, Stripe Checkout (`mode: "subscription"`), Customer Billing Portal, grace-period handling on `invoice.payment_failed`, and automatic entitlement sync.
  2. **Hardened Storefront Checkout & Refunds:** Atomic `InventoryReservation` locks before opening Stripe Checkout (released automatically on `checkout.session.expired` or session creation failure), integer-cent monetary math (`src/shared/kernel/money.js`), `StripeWebhookEvent` Event-ID Idempotency Inbox, and idempotent conditional refunds.
- **Light Editorial Storefront & SaaS UI (`frontend/`)** — Angular 17 SSR storefront with live multi-tenant store switcher and merchant onboarding (`/saas`), Billing & Plan Quota meters (`/dashboard/billing`), B2B Org management (`/dashboard/organizations`), dark mode, Arabic RTL toggle, and full admin CRUD.

---

## Architecture

### Modular Monolith & Layer Boundaries

```text
ShopVerse-master/
├── web api/
│   ├── architecture/                  # Well-Architected deterministic specs (verified via `wa check`)
│   │   ├── blueprint.yaml             # 7-module Modular Monolith boundary & data-ownership manifest
│   │   ├── tenancy-model.yaml         # Free (pool/RLS), Pro (pool/RLS), Enterprise (bridge/silo) tiers
│   │   ├── tenancy-scope.yaml         # 21 tenant-scoped tables enforced by tenant_id + RLS
│   │   └── layer-rules.yaml           # Clean Architecture inward dependency rules (zero ORM/HTTP in domain)
│   ├── prisma/
│   │   ├── schema.prisma              # Multi-tenant SaaS + B2B + Stripe Inbox + InventoryReservation schema
│   │   ├── rls.sql                    # PostgreSQL ENABLE & FORCE ROW LEVEL SECURITY policies
│   │   └── applyRls.js                # Idempotent RLS policy runner (`npm run db:rls`)
│   ├── src/
│   │   ├── bootstrap/index.js         # Single Composition Root (DI wiring for all 7 modules)
│   │   ├── shared/
│   │   │   ├── kernel/                # tenantContext (AsyncLocalStorage), money (cents), domainError
│   │   │   └── platform/              # tenantPrisma ($extends + RLS), stripeClient, tenantMiddleware, tenantRateLimiter
│   │   └── modules/
│   │       ├── tenancy/               # Store directory, onboarding, memberships, plan quotas
│   │       ├── billing/               # Plans, Stripe Subscriptions, Billing Portal, entitlement sync
│   │       ├── organizations/         # B2B workspaces, monthly budgets, PO order approvals
│   │       ├── identity/              # Tenant-aware JWT (`tid` + `tenantRole`) & cross-tenant anti-spoofing
│   │       ├── catalog/               # Tenant-scoped products, categories, brands, product quota guard
│   │       ├── commerce/              # InventoryReservation, Dual-Stripe Webhook Inbox, safe refunds
│   │       └── governance/            # Tenant-scoped audit logs, redaction, Prometheus metrics
│   ├── scripts/run-wa-checks.js       # Runs all 4 Dr. Hazem Ali `wa check` architecture gates
│   └── tests/
│       ├── api.test.js                # Security, auth rotation, API keys & concurrent checkout suite
│       └── saas.test.js               # Two-tenant isolation, B2B budgets/approvals & signed Stripe webhooks
├── frontend/                          # Angular 17 + Tailwind CSS Client & SaaS Dashboard
│   ├── e2e/
│   │   ├── saas-e2e.spec.ts           # Multi-tenant switching, merchant onboarding, billing & B2B E2E
│   │   └── full-site.spec.ts          # Full storefront, auth, customer, manager, admin & mobile E2E
│   └── src/app/
│       ├── core/service/tenant.service.ts
│       └── pages/
│           ├── saas-hub/              # `/saas` — Storefront Directory & Launch New Store onboarding
│           ├── billing-management/    # `/dashboard/billing` — Plan quotas, upgrades & Stripe Portal
│           └── organizations-management/ # `/dashboard/organizations` — B2B budgets & order approvals
├── docker-compose.yml                 # PostgreSQL 16 + Redis 7 + API + Angular SSR containers
└── package.json
```

---

## SaaS Tiers, Seeded Tenants & Demo Accounts

### Seeded Tenants & Roles

| Storefront Slug | Plan & Isolation | Demo Account | Password | Scope |
| :--- | :--- | :--- | :--- | :--- |
| `shopverse` | **Growth Pro** (`pool` + RLS, B2B enabled) | `admin@gmail.com` | `adminpassword123` | Store `owner` + full Admin, Billing & B2B Org approvals |
| `shopverse` | **Growth Pro** | `manager@gmail.com` | `managerpassword123` | Store `manager` (catalog, orders, coupons; blocked from `/dashboard/users`) |
| `shopverse` | **Growth Pro** | `ahmed@gmail.com` | `userpassword123` | Shopper + `org_owner` of **Acme Corp Egypt** B2B Org (`$5,000/mo` budget) |
| `techvault` | **Starter Free** (`pool` + RLS) | `owner@techvault.io` | `vaultpassword123` | Isolated 2nd tenant owner (blocked `403` from `shopverse` admin/billing) |

### SaaS Plan Matrix

| Plan (`code`) | Price | Isolation Tier | Quotas | Key Entitlements |
| :--- | :--- | :--- | :--- | :--- |
| **Starter Free** (`free`) | `$0/mo` | `pool` + RLS | 25 products · 2 staff · 100 orders/mo · 20 RPS | Storefront, Stripe Checkout & COD |
| **Growth Pro** (`pro`) | `$49/mo` (`$470/yr`) | `pool` + RLS | 500 products · 15 staff · 25 B2B orgs · 5,000 orders/mo · 100 RPS | B2B Workspaces, Custom Domain, Analytics, Billing Portal |
| **Enterprise Bridge** (`enterprise`) | `$199/mo` (`$1,900/yr`) | `bridge` (silo DB ready) | 50,000 products · 500 staff · 1,000 B2B orgs · 500 RPS | Dedicated isolation bridge, full audit trails |

---

## Key SaaS, B2B & Stripe API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/v1/tenants/public` | List active multi-tenant storefronts |
| `POST` | `/api/v1/tenants` | Onboard a new isolated merchant storefront (returns owner JWT with `tid` claim) |
| `POST` | `/api/v1/tenants/switch` | Switch active tenant workspace and issue scoped JWT |
| `GET` | `/api/v1/s/:tenantSlug/products` | Browse tenant-isolated catalog via storefront slug prefix (or `x-tenant-slug` header) |
| `GET` | `/api/v1/billing/plans` | List SaaS subscription plans & quota matrix |
| `GET` | `/api/v1/billing/summary` | Inspect tenant plan, isolation tier, and live quota usage |
| `POST` | `/api/v1/billing/checkout` | Start Stripe Subscription Checkout (`monthly`/`yearly`) or dev sandbox upgrade |
| `POST` | `/api/v1/billing/portal` | Open Stripe Customer Billing Portal session |
| `GET` / `POST` | `/api/v1/organizations` | List or create B2B organizations (gated by `b2bEnabled` plan entitlement) |
| `POST` | `/api/v1/organizations/:orgId/members` | Add `org_owner` / `approver` / `buyer` with optional spending limit |
| `POST` | `/api/v1/organizations/:orgId/orders/:orderId/decision` | Approve or reject pending B2B purchase orders (reject restores stock & budget) |
| `POST` | `/api/v1/webhooks/stripe` (and `/webhook-checkout`) | Unified signed Stripe webhook endpoint (Subscriptions + Storefront Checkout + Expiry + Refunds) |
| `GET` | `/health` · `/ready` · `/metrics` | Liveness, PostgreSQL/Redis readiness, and Prometheus per-tenant metrics |

---

## Quick Start

### Prerequisites

- **Node.js** `v18+` and **npm** `v9+`
- **PostgreSQL** `15+` (and optional **Redis** `7+` for BullMQ async emails)
- *(Optional for architecture gate checks)* **Python 3** with `pyyaml` and `well-architected-cli` (`wa`)

### 1. Install Dependencies

```bash
npm run install:all
```

### 2. Configure Environment Variables

Copy `web api/.env.example` to `web api/.env` and configure at minimum:

```env
PORT=8000
NODE_ENV=development
BASE_URL=http://localhost:8000
FRONTEND_URL=http://localhost:4200
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/ecommerce?schema=public"
JWT_SECRET=replace_with_a_64_char_random_secret
JWT_SECRET_KEY=replace_with_a_64_char_random_secret
```

| Variable | Required | Description |
| :--- | :--- | :--- |
| `DATABASE_URL` | Yes | PostgreSQL connection string used by Prisma & `applyRls.js` |
| `JWT_SECRET` / `JWT_SECRET_KEY` | Yes | Signing secret for access tokens carrying `userId`, `tid`, and `tenantRole` |
| `STRIPE_SECRET` | Optional | Stripe secret key (`sk_test_...`). When omitted in dev/test, SaaS plan upgrades run in safe sandbox mode |
| `STRIPE_WEBHOOK_SECRET` | Optional | Stripe webhook signing secret (`whsec_...`) verified via `stripe.webhooks.constructEvent` |
| `REDIS_URL` | Optional | Enables Redis/BullMQ async email queue (automatic direct-send fallback when unset) |

> **Local Stripe Webhook Forwarding:** Run `stripe listen --forward-to localhost:8000/api/v1/webhooks/stripe` and paste the printed `whsec_...` into `web api/.env`.

### 3. Push Schema, Seed Multi-Tenant Data & Apply PostgreSQL RLS

```bash
cd "web api"
npm run db:generate
npm run db:push
npm run db:reset
npm run db:rls
```

### 4. Run Locally (or with Docker Compose)

```bash
# Option A: Local dev servers from repo root
npm start
```

```bash
# Option B: Full containerized stack (PostgreSQL + Redis + API + Angular SSR)
docker compose up --build
```

| Service | Local Dev URL | Docker URL |
| :--- | :--- | :--- |
| **Storefront & SaaS Hub (`/saas`)** | `http://localhost:4200` | `http://localhost:4000` |
| **Admin, Billing & B2B Dashboard** | `http://localhost:4200/dashboard` | `http://localhost:4000/dashboard` |
| **REST API & Swagger Docs** | `http://localhost:8000/api/v1` · `/api/docs` | `http://localhost:8000/api/v1` |

---

## Verification & Automated Testing

### 1. Well-Architected Architecture Gates (`wa check`)

Validates the tenancy tier model, tenant SQL scoping, 7-module Modular Monolith boundaries, and Clean Architecture inward layer dependencies:

```bash
cd "web api"
npm run arch:check
```

### 2. Backend Integration, Isolation & Signed Stripe Tests (Vitest)

Runs both `tests/api.test.js` and `tests/saas.test.js` (two-tenant isolation, cross-tenant admin spoofing prevention, merchant onboarding, B2B budgets & order approvals, signed Stripe subscription & storefront webhooks, replay idempotency, and refund stock restoration):

```bash
cd "web api"
npm test
```

### 3. Full-Stack Browser E2E Tests (Playwright)

With backend (`:8000`) and frontend (`:4200`) running:

```bash
cd frontend
npx playwright test --reporter=list
```

---

## Visual Tour

### 1. Customer Storefront (Public)

| Home (`/home`) | All Products (`/products`) |
| :---: | :---: |
| <img src="docs/screenshots/01-home.png" alt="Home Page" width="100%" /> | <img src="docs/screenshots/02-products.png" alt="Products Catalog" width="100%" /> |

| Product Details (`/details/:id`) | Categories (`/categories`) |
| :---: | :---: |
| <img src="docs/screenshots/03-product-details.png" alt="Product Details" width="100%" /> | <img src="docs/screenshots/04-categories.png" alt="Categories" width="100%" /> |

| Category Detail (`/categories/:id`) | Brands (`/brands`) | Brand Products (`/brands/:id`) |
| :---: | :---: | :---: |
| <img src="docs/screenshots/05-category-detail.png" alt="Category Detail" width="100%" /> | <img src="docs/screenshots/06-brands.png" alt="Brands" width="100%" /> | <img src="docs/screenshots/07-brand-products.png" alt="Brand Products" width="100%" /> |

### 2. Authentication & Customer Experience

| Sign In (`/login`) | Shopping Cart (`/cart`) | Orders (`/orders`) |
| :---: | :---: | :---: |
| <img src="docs/screenshots/08-login.png" alt="Sign In" width="100%" /> | <img src="docs/screenshots/11-cart.png" alt="Shopping Cart" width="100%" /> | <img src="docs/screenshots/14-orders.png" alt="Orders" width="100%" /> |

### 3. Admin Dashboard & Mobile Responsive

| Overview (`/dashboard/home`) | Products (`/dashboard/products`) | Orders (`/dashboard/orders`) |
| :---: | :---: | :---: |
| <img src="docs/screenshots/15-admin-overview.png" alt="Admin Overview" width="100%" /> | <img src="docs/screenshots/16-admin-products.png" alt="Admin Products" width="100%" /> | <img src="docs/screenshots/20-admin-orders.png" alt="Admin Orders" width="100%" /> |

| Mobile Storefront (`375x812`) | Mobile Admin Dashboard (`375x812`) |
| :---: | :---: |
| <img src="docs/screenshots/23-mobile-home.png" alt="Mobile Storefront" width="280" /> | <img src="docs/screenshots/24-mobile-admin.png" alt="Mobile Admin Dashboard" width="280" /> |

---

## License

This project is licensed under the **ISC License**.
