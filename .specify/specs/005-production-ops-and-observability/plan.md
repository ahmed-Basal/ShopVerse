# Technical Implementation Plan: Production Operations, Observability, Analytics & Automated Testing

- **Feature ID**: `005-production-ops-and-observability`
- **Spec Reference**: `./spec.md`

---

## 1. Constitution Check
- [x] **Article I**: Removes Mongoose & duplicate `PrismaClient`, moves `@prisma/client` to `dependencies`, wires `environment.prod.ts` `fileReplacements`, adds `.env.example`.
- [x] **Article VI**: Eliminates all dead infrastructure modules by either wiring or deleting them, adds full backend/frontend test suites and CI gates.

---

## 2. Database Indexes & AuditLog (`web api/prisma/schema.prisma`)
1. Add `@@index` across hot foreign keys and query columns:
   - `Product`: `@@index([categoryId])`, `@@index([subCategoryId])`, `@@index([brandId])`, `@@index([price])`, `@@index([createdAt])`, `@@index([sold])`.
   - `Order`: `@@index([userId])`, `@@index([status])`, `@@index([isPaid])`, `@@index([createdAt])`.
   - `OrderItem`: `@@index([orderId])`, `@@index([productId])`.
   - `CartItem`: `@@index([cartId])`, `@@index([productId])`.
   - `Review`: `@@index([productId])`, `@@index([userId])`.
   - `SubCategory`: `@@index([categoryId])`.
   - `Address`: `@@index([userId])`.
2. Add `AuditLog` model (`id`, `actorId`, `action`, `entityType`, `entityId`, `metadata Json?`, `createdAt`, `@@index([createdAt])`, `@@index([entityType, entityId])`).

---

## 3. Backend Cleanup & Wiring (`web api/`)
- **Cleanup**:
  - Delete `models/` directory (10 Mongoose files), `utils/apiFeatures.js`, unused `services/handlersFactory.js` (and dead import in `productService.js:6`), and `check_db.js` if redundant.
  - Remove `mongoose` (and `resend` if using Nodemailer, or wire Resend inside `sendEmail.js` when `RESEND_API_KEY` is set) from `package.json`; move `@prisma/client` to `dependencies`; add `pino-pretty` to `devDependencies`.
  - Refactor `config/database.js` to reuse singleton `config/prismaClient.js`.
- **Observability & Lifecycle (`server.js`)**:
  - Mount `pino-http` logger (`utils/logger.js`) + `metricsMiddleware` (`utils/metrics.js`).
  - Expose `GET /health`, `GET /ready` (runs `SELECT 1` on Prisma + Redis `PING`), and protected `GET /metrics`.
  - Mount Swagger UI (`swagger-ui-express`) at `/api/docs` reading a maintained OpenAPI 3.1 spec.
  - Wire `utils/emailQueue.js` (BullMQ) and unify SSE via `utils/sseHub.js` (adding Redis Pub/Sub adapter when `REDIS_URL` is configured + `try/catch` around `res.write`).
  - Implement graceful shutdown handler for `SIGINT` / `SIGTERM`.
- **Storage Abstraction (`utils/storage.js`)**:
  - Interface `{ saveImage(buffer, folder, filename), deleteImage(keyOrPath) }` with `LocalStorageAdapter` (uses `fs.mkdirSync(..., { recursive: true })` and absolute paths via `path.join(__dirname, '../uploads', folder)`) and `S3StorageAdapter` (`@aws-sdk/client-s3` for AWS S3 / Cloudflare R2).
- **Analytics Endpoint (`routes/dashboardRoute.js`)**:
  - Add `GET /api/v1/dashboard/analytics?range=30d` (time-series revenue/orders via SQL `date_trunc`, top products, low stock `quantity <= 5`, category revenue share) and `GET /api/v1/dashboard/export/:type` (CSV streaming for orders/products).

---

## 4. Frontend, Docker & CI/CD Plan
- **Frontend (`frontend/`)**:
  - Remove unused `ngx-spinner` (from `package.json`, `angular.json`, `app.component.*`, `shared.module.ts`) and `primeflex` (`package.json`).
  - Add `fileReplacements` in `angular.json` for `production` configuration -> `src/environments/environment.prod.ts`.
  - Install `chart.js` (or PrimeNG `ChartModule`) and upgrade `DashboardHomeComponent` with Revenue/Order trend line chart, Category sales doughnut chart, Low Stock alert list, Top Products table, and CSV Export actions.
  - Add `/dashboard/audit-logs` (`superAdminGuard`).
- **Docker & CI**:
  - Multi-stage `web api/Dockerfile` and `frontend/Dockerfile` (Angular SSR), root `docker-compose.yml` (`postgres`, `redis`, `api`, `web`), and `web api/.env.example`.
  - `.github/workflows/ci.yml`: Node 20 matrix -> Prisma validate -> ESLint -> Backend Vitest/Supertest (with PostgreSQL service container) -> Angular production build -> Playwright E2E.
- **E2E Hygiene**:
  - Clear stale `frontend/test-results/`, fix `e2e/full-site.spec.ts` to clean up `E2E Cat <stamp>` after test 5, and re-run full suite green.
