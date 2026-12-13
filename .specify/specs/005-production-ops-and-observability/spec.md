# Feature Specification: Production Operations, Observability, Analytics & Automated Testing

- **Feature ID**: `005-production-ops-and-observability`
- **Priority**: `P2 / P3 (Production Readiness & Operational Excellence)`
- **Status**: `Planned`
- **Owner / Area**: `Backend, DevOps, Admin Analytics & QA`

---

## 1. Problem Statement & Goals

ShopVerse has significant "half-wired" infrastructure, legacy bloat, and missing production operations:
- **Dead / Unwired Infrastructure**: `ioredis` (`config/redis.js`), `bullmq` (`utils/emailQueue.js`), `pino`/`pino-http` (`utils/logger.js` referencing uninstalled `pino-pretty`), `prom-client` (`utils/metrics.js`), `resend`, and `utils/sseHub.js` are installed/written but **never wired into `server.js`**.
- **Legacy Clutter**: 10 dead Mongoose models (`web api/models/*.js`), `mongoose` in `package.json`, dead `utils/apiFeatures.js`, unused `services/handlersFactory.js`, duplicate `PrismaClient` in `config/database.js`, `@prisma/client` misfiled in `devDependencies`, dead `ngx-spinner` & unimported `primeflex` on frontend.
- **Media Storage Fragility**: Local disk uploads (`uploads/`) crash on fresh deploys (`ENOENT` because `uploads/` is gitignored and `mkdir` isn't guaranteed), leak orphaned files on failed validation/updates/deletes, and cannot scale horizontally.
- **Missing Ops Basics**: No `/health` or `/ready` probes, no graceful `SIGTERM`/`SIGINT` shutdown, no live OpenAPI/Swagger UI (`/api/docs`), no PostgreSQL indexes, no `environment.prod.ts` fileReplacements, no `.env.example`, no `Dockerfile`/`docker-compose.yml`, and no CI/CD workflows.
- **Missing Admin Analytics**: `/dashboard/home` only shows 4 scalar numbers and 10 recent orders — no revenue/orders time-series charts, no top-selling products, no low-stock alerts, no category/brand revenue breakdown, no CSV report export, and no Admin Audit Log.
- **Missing Test Coverage**: **Zero backend tests** (no Jest/Vitest/Supertest), zero Angular unit tests, and a stale failed Playwright artifact in `frontend/test-results/` plus E2E test data leakage (`E2E Cat <stamp>` never cleaned up).

---

## 2. User Stories & Acceptance Scenarios

### US-1: Clean Architecture & Active Observability
- **As a** Backend/SRE Engineer, **I want** structured JSON logs, Prometheus metrics, Redis/BullMQ async emails, health/readiness probes, and zero dead dependencies, **so that** ShopVerse is observable and maintainable in production.
- **Acceptance Criteria**:
  1. `GET /health` (liveness) and `GET /ready` (checks PostgreSQL + Redis connectivity) return `200`/`503`.
  2. `GET /metrics` (protected by internal token or network rule) exposes Prometheus metrics from `utils/metrics.js`.
  3. `pino-http` logs every HTTP request with correlation `requestId` (replacing `morgan` and raw `console.log`); `pino-pretty` is installed as a `devDependency` only.
  4. `utils/emailQueue.js` (BullMQ + Redis) is wired for password reset, email verification, and order confirmation emails with graceful fallback when Redis is disabled in local dev.
  5. `SIGTERM`/`SIGINT` gracefully closes HTTP server, drains BullMQ worker, disconnects Redis, and runs `prisma.$disconnect()`.
  6. Legacy `web api/models/`, `mongoose`, `utils/apiFeatures.js`, duplicate `PrismaClient`, and frontend `ngx-spinner`/`primeflex` are completely removed.

### US-2: Reliable Media Storage & Cleanup
- **As a** Platform Operator, **I want** uploaded images stored reliably with automatic orphan cleanup and S3/Cloudflare R2 support, **so that** container restarts never lose product images and disk never fills with orphans.
- **Acceptance Criteria**:
  1. Pluggable storage adapter (`local` for dev with automatic `fs.mkdirSync(..., { recursive: true })`; `s3`/`r2` for production).
  2. Updating or deleting a product, category, subcategory, brand, or user avatar deletes the previous unused asset.

### US-3: Admin Analytics Dashboard & Audit Trail
- **As a** Store Admin/Manager, **I want** visual revenue/order trends, top-selling products, low-stock alerts, CSV exports, and an admin audit log, **so that** I can make data-driven business decisions.
- **Acceptance Criteria**:
  1. `GET /api/v1/dashboard/analytics?range=7d|30d|90d|12m` returns daily/monthly revenue & order time-series, top 10 selling products, low-stock products (`quantity <= 5`), and sales by category.
  2. `/dashboard/home` renders interactive charts (Revenue & Orders trend, Category breakdown), Low Stock Alert widget, Top Sellers table, and **Export CSV** buttons (Orders & Products).
  3. Sensitive admin actions (role change, user delete, order refund, coupon create/delete, product delete) write an `AuditLog` entry visible in `/dashboard/audit-logs` (`admin` only).

### US-4: Containerization, CI/CD & Automated Test Suites
- **As a** Developer, **I want** one-command Docker startup, production Angular builds with `fileReplacements`, GitHub Actions CI, and comprehensive automated tests, **so that** regressions are caught before deploy.
- **Acceptance Criteria**:
  1. `docker-compose.yml` launches PostgreSQL, Redis, Express API, and Angular SSR frontend with health checks; `web api/.env.example` documents every variable.
  2. `frontend/angular.json` configures `fileReplacements` so `ng build --configuration production` uses `environment.prod.ts` with production API URL.
  3. Backend Vitest/Jest + Supertest test suite covers auth, RBAC, catalog, cart, coupons, atomic orders, and webhooks (`npm test` in `web api/`).
  4. GitHub Actions CI workflow runs lint, Prisma validate, backend tests, Angular build, and Playwright E2E tests (with cleanup of created test entities and cleared stale `test-results/`).
  5. Live OpenAPI/Swagger UI served at `/api/docs` (in non-prod or authenticated).
