# Task Breakdown: Production Operations, Observability, Analytics & Automated Testing

- **Feature ID**: `005-production-ops-and-observability`
- **Plan Reference**: `./plan.md`

---

## Phase 1 â€” Dead Code Removal & Package Hygiene
- [x] **T001** Delete legacy Mongoose `web api/models/`, `web api/utils/apiFeatures.js`, and unused `web api/services/handlersFactory.js`; remove `mongoose` from `web api/package.json` and move `@prisma/client` to `dependencies` (`web api/`)
- [x] **T002** Deduplicate `PrismaClient` by importing `config/prismaClient.js` inside `config/database.js` (`web api/config/database.js`)
- [x] **T003** [P] Remove unused `ngx-spinner` and `primeflex` from frontend and add `fileReplacements` for `environment.prod.ts` in `angular.json` (`frontend/package.json`, `frontend/angular.json`, `frontend/src/app/app.component.*`, `frontend/src/app/shared/module/shared/shared.module.ts`)

## Phase 2 â€” Database Indexes, Observability & Async Infrastructure
- [x] **T004** Add secondary `@@index` annotations across Prisma models + `AuditLog` model and generate migration (`web api/prisma/schema.prisma`)
- [x] **T005** Wire `utils/logger.js` (`pino-http`, install `pino-pretty` as devDep) and `utils/metrics.js` (`metricsMiddleware` + protected `GET /metrics`) into `server.js` (`web api/server.js`, `web api/utils/logger.js`, `web api/utils/metrics.js`)
- [x] **T006** Add `GET /health`, `GET /ready`, and graceful `SIGTERM`/`SIGINT` shutdown (`server.close`, BullMQ worker close, Redis quit, `prisma.$disconnect`) (`web api/server.js`)
- [x] **T007** Wire `config/redis.js` + `utils/emailQueue.js` (BullMQ worker with safe non-Redis dev fallback) and unify SSE via `utils/sseHub.js` with `try/catch` write protection & optional Redis Pub/Sub (`web api/utils/emailQueue.js`, `web api/utils/sseHub.js`, `web api/services/notificationService.js`)
- [x] **T008** Implement pluggable `utils/storage.js` (`LocalStorageAdapter` with auto `mkdirSync` + `S3StorageAdapter` for S3/R2) and delete old assets on update/delete across media services (`web api/utils/storage.js`, `web api/services/*Service.js`)
- [x] **T009** Mount live Swagger/OpenAPI UI at `/api/docs` synchronized with all active endpoints (`web api/server.js`, `web api/docs/openapi.json`)

## Phase 3 â€” Admin Analytics & Audit Logs
- [x] **T010** Implement `GET /api/v1/dashboard/analytics`, `GET /api/v1/dashboard/export/:type` (CSV), and `AuditLog` middleware/service + `GET /api/v1/audit-logs` (`web api/routes/dashboardRoute.js`, `web api/services/auditLogService.js`)
- [x] **T011** Upgrade `DashboardHomeComponent` with Revenue/Order trend charts, Category breakdown chart, Low Stock alert panel, Top Sellers list, and CSV export buttons (`frontend/src/app/pages/dashboard-home/`)
- [x] **T012** Add `/dashboard/audit-logs` page (`superAdminGuard`) in Admin Console (`frontend/src/app/pages/audit-logs/`, `frontend/src/app/layouts/admin-layout/`)

## Phase 4 â€” Docker, CI/CD & Automated Test Suites
- [x] **T013** [P] Create `web api/.env.example`, `web api/Dockerfile`, `frontend/Dockerfile`, and root `docker-compose.yml` (`postgres`, `redis`, `api`, `frontend`)
- [x] **T014** [P] Add Vitest/Jest + Supertest harness and `npm test` script in `web api/` with unit & integration tests for auth, RBAC, catalog, cart, coupons, orders, and webhooks (`web api/tests/`, `web api/package.json`)
- [x] **T015** [P] Add GitHub Actions CI workflow (`.github/workflows/ci.yml`) running lint, Prisma validate, backend tests, `ng build`, and Playwright E2E
- [x] **T016** Clean up stale `frontend/test-results/`, fix `E2E Cat` teardown leak in `frontend/e2e/full-site.spec.ts`, and expand E2E coverage to newly added features
- [x] **T017** Run full verification pass: Docker compose boot, backend test suite, `ng build --configuration production`, and full Playwright E2E suite.
