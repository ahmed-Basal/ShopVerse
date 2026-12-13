# ShopVerse Project Constitution

> **Status**: Active  
> **Version**: 1.0.0  
> **Scope**: Entire ShopVerse Monorepo (`frontend/`, `web api/`, `docs/`)

This constitution defines the non-negotiable architectural principles, security invariants, technology constraints, and quality gates governing all development on **ShopVerse**. Every feature specification (`spec.md`), technical plan (`plan.md`), and task breakdown (`tasks.md`) MUST comply with these articles.

---

## Article I — Core Stack & Single Source of Truth

1. **Monorepo Boundaries**:
   - **Frontend (`frontend/`)**: Angular 17 (100% standalone components, `@if`/`@for` control flow, `@angular/ssr`), Tailwind CSS 3 ("Light Editorial" token palette), PrimeNG 17, TypeScript 5.4+.
   - **Backend (`web api/`)**: Node.js (`>=18`), Express, PostgreSQL, **Prisma ORM** (`prisma/schema.prisma`) as the **sole** persistence layer.
2. **No Legacy Dual-ORM Drift**:
   - Mongoose (`models/*.js`) and MongoDB helpers (`utils/apiFeatures.js`) are **deprecated** and MUST NOT be used in new code; they are slated for complete removal in Spec `005`.
   - There MUST be **one** shared `PrismaClient` singleton (`web api/config/prismaClient.js`), never multiple instantiated clients.
3. **Environment & Configuration Discipline**:
   - No hardcoded `localhost` URLs, test keys, or credentials in production builds or service code (`notification.service.ts`, `orderService.js`, `environment.prod.ts`).
   - All secrets (`DATABASE_URL`, `JWT_SECRET`, `STRIPE_SECRET`, `STRIPE_WEBHOOK_SECRET`, SMTP/Resend, Redis, S3/R2) MUST be injected via environment variables and documented in `.env.example`.
   - Default demo seeding (`admin@gmail.com` / `adminpassword123`) MUST NEVER execute when `NODE_ENV === "production"`.

---

## Article II — Security & Access Control Invariants

1. **Deny-by-Default Authorization (RBAC + Ownership)**:
   - Every non-public endpoint MUST explicitly declare authentication middleware (`protect` or `protectOrApiKey`) AND role constraints (`allowedTo(...)`).
   - Any resource owned by a customer (`Order`, `Address`, `Cart`, `WishlistItem`, `Review`, `ApiKey`) MUST enforce `resource.userId === req.user.id` unless the caller holds `admin`/`manager` privileges (explicitly documented per route).
   - Frontend UI MUST mirror backend RBAC (e.g., `manager` MUST NOT see `admin`-only Delete actions or `/dashboard/users`).
2. **Account & Credential Hygiene**:
   - Deactivated accounts (`active === false`) MUST be rejected on login, JWT `protect`, and `protectApiKey`.
   - Password changes and password resets MUST update `passwordChangedAt`, require `currentPassword` (for self-service change), enforce password complexity, and immediately invalidate older tokens.
   - OTP/reset codes MUST use cryptographically secure randomness (`crypto.randomInt`), be scoped per email, enforce expiry + attempt limits, and NEVER leak in HTTP responses in production.
   - API keys MUST be stored hashed (e.g., SHA-256) in PostgreSQL and shown to the user only once at creation time.
   - Credentials MUST NOT be accepted in URL query parameters (`?token=`, `?apiKey=`) except via short-lived, single-use SSE ticket exchanges.
3. **Edge & Input Hardening**:
   - Every mutating endpoint (`POST`, `PUT`, `PATCH`, `DELETE`) MUST have explicit request validation (`express-validator` or Zod) running **before** any disk I/O or database write.
   - Security headers (`helmet`), strict CORS allow-lists, bounded JSON payloads (`<= 1mb`), bounded file upload sizes (`<= 5mb` + magic-byte validation), and rate limiting (especially on `/auth/*`) are mandatory.
   - Stripe webhooks MUST strictly verify `stripe-signature` in all environments (no raw `JSON.parse` fallback).
   - Production error responses MUST NEVER expose raw database/Prisma error messages or stack traces.

---

## Article III — Commerce, Financial & Data Integrity

1. **Atomic Inventory & Order Creation**:
   - All order creation, stock deduction, stock restoration (cancellation/refund), and cart clearing MUST execute inside a single `prisma.$transaction(...)` with conditional atomic stock checks (`quantity >= requestedQty`). Negative inventory is strictly forbidden.
2. **Authoritative Pricing & Currency Consistency**:
   - Prices MUST always be recalculated from live `Product` records (`priceAfterDiscount ?? price`) at checkout time — never trusted from stale `CartItem` snapshots or client payloads.
   - A single canonical currency (configurable, e.g. `EGP` or `USD`, consistent across Stripe, database, and Angular currency pipe) MUST be used everywhere.
3. **Immutable Financial History**:
   - `Order` and `OrderItem` records MUST NOT be cascade-deleted when a `User` or `Product` is removed (`onDelete: Restrict` or `SetNull` with snapshotted `productTitle`, `productImage`, `unitPrice`).
   - Stripe webhooks MUST be idempotent via unique `stripeSessionId` / `paymentIntentId` constraints.
4. **Coupon Integrity**:
   - Coupons MUST be re-validated at checkout (expiry, active flag, global usage cap, per-user cap, minimum spend) and linked to the resulting `Order`.

---

## Article IV — API Design & Pagination Standards

1. **RESTful Conventions**:
   - `GET` endpoints MUST be safe and side-effect-free (no Stripe session creation on `GET`).
   - Unknown routes MUST return HTTP `404` (not `400`).
   - Every list endpoint MUST clamp pagination (`page >= 1`, `1 <= limit <= 100`) and return consistent `paginationResult` metadata (`currentPage`, `limit`, `numberOfPages`, `totalResults`).
2. **Backend-Frontend Contract Parity**:
   - Every backend endpoint exposed for user/admin workflows MUST either have a working Angular UI or be explicitly flagged as API-only (e.g., headless API key consumers).
   - Responses should standardize on `id` (phasing out legacy `_id` duplication cleanly with typed Angular interfaces).

---

## Article V — Design System, UX & Accessibility

1. **Light Editorial Visual Identity**:
   - Maintain `#F6F5F1` canvas, `#FFFFFF` surface, `#16181D` ink, `#0F6B50` brand emerald, and `Bricolage Grotesque` + `Manrope` typography (with clean semantic dark-mode tokens when Dark Mode is enabled in Spec `004`).
   - Never mix unimported utility frameworks (remove dead PrimeFlex classes) or rely on legacy `bg-ocean-800` + `text-white` contrast traps.
2. **Media & Asset Integrity**:
   - All backend-served images MUST pass through `ImageUrlPipe` (or a canonical absolute URL helper) with graceful fallback placeholders.
   - Uploaded files MUST only persist after validation passes, and replaced/deleted media MUST be cleaned up from storage.
3. **Responsive & Accessible by Default**:
   - Zero horizontal overflow across `375×812` (mobile), `768×1024` (tablet), and `1440×900` (desktop).
   - Every route MUST define an accurate `<title>` and meta description (SSR-friendly SEO).

---

## Article VI — Quality Gates, Observability & Testing

1. **No Dead Infrastructure**:
   - Every installed library and utility module (Redis, BullMQ, Pino, Prometheus, SSE Hub) MUST either be actively wired and verified or removed from `package.json`.
2. **Mandatory Verification Before Merge**:
   - Backend: Unit + integration tests (Vitest/Jest + Supertest against test DB) covering auth, RBAC, cart/coupon math, atomic order creation, and Stripe webhooks.
   - Frontend: Angular build (`ng build`) passes with zero errors + Playwright E2E suite (`npx playwright test`) passes cleanly with zero leaked test data.
   - CI pipeline runs linting, type-checking, build, and automated tests on every pull request.
