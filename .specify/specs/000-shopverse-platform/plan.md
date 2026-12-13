# Platform Architecture Plan: ShopVerse

- **Feature ID**: `000-shopverse-platform`
- **Spec Reference**: `./spec.md`

---

## 1. System Topology

```mermaid
flowchart LR
    Browser["Browser / Mobile Client"] -->|HTTP :4200| Angular["Angular 17 + SSR\n(frontend/)"]
    Angular -->|REST + Bearer JWT\n/api/v1/*| Express["Node.js / Express API\n(web api/ :8000)"]
    Angular -->|EventSource SSE\n/api/v1/notifications/stream| Express
    Express -->|Prisma ORM| PG[("PostgreSQL")]
    Express -.->|Target: Wired in Spec 005| Redis[("Redis + BullMQ")]
    Express -->|Checkout + Webhooks| Stripe["Stripe API"]
    Express -->|Nodemailer / Resend| Email["Email Provider"]
    Express -->|Local uploads/ -> Target S3/R2| Storage["Media Storage"]
```

---

## 2. Component Architecture

### 2.1 Backend (`web api/`)
- **Entry Point**: `server.js` — mounts CORS, compression, Stripe raw-body webhook (`POST /webhook-checkout`), `express.json`, static uploads, `mountRoutes(app)`, error handler, and startup `dbConnection()` + `ensureSeeded()`.
- **Routing (`routes/`)**: 16 route modules mounted in `routes/index.js` under `/api/v1/*`.
- **Services (`services/`)**: 15 active service files containing Prisma queries and business logic (`handlersFactory.js` is unused).
- **Middlewares (`middlewares/`)**: `uploadImageMiddleware.js` (Multer memoryStorage), `validatorMiddleware.js` (express-validator), `errorMiddleware.js`.
- **Utilities (`utils/`)**: `apiError.js`, `createToken.js`, `sendEmail.js`, `validators/*`, `dummyData/seeder.js`.
- **Unwired / Legacy Modules**:
  - Dead Mongoose legacy: `models/*.js` (10 files), `utils/apiFeatures.js`.
  - Unwired infrastructure: `config/redis.js`, `utils/emailQueue.js`, `utils/sseHub.js`, `utils/metrics.js`, `utils/logger.js`.

### 2.2 Frontend (`frontend/`)
- **Architecture**: Standalone Angular 17 components, lazy-loaded routes (`app.routes.ts`), `provideClientHydration()`, Express SSR (`server.ts`).
- **Layouts**: `UserLayoutComponent` (storefront + user account), `AuthLayoutComponent` (auth flows), `AdminLayoutComponent` (operations console).
- **State**: Service-level RxJS `BehaviorSubject` (`AuthService`, `CartService`, `UserDataService`, `NotificationService`) + `localStorage`.
- **Design System**: Tailwind CSS 3 (`tailwind.config.js`, `styles.scss`) with Light Editorial design tokens + selective PrimeNG 17 components (`Toast`, `Paginator`, `Password`).

---

## 3. Baseline Constitution Check (Current Audit Results)

| Constitution Article | Current Status | Blocking Findings |
|---|---|---|
| **Art. I — Stack & Config** | **FAIL** | Dead Mongoose `models/`, duplicate `PrismaClient` in `config/database.js`, `@prisma/client` in `devDependencies`, hardcoded `localhost:8000` in `environment.prod.ts`, `notification.service.ts`, `orderService.js`, unguarded auto-seeding |
| **Art. II — Security & RBAC** | **FAIL** | IDOR on `GET /orders/:id`, bypassable Stripe webhook signature, deactivated users can login, optional `currentPassword` on password change, reset password skips `passwordChangedAt`, unrestricted `/upload`, plaintext API keys, missing `helmet`/rate-limiter/validators |
| **Art. III — Commerce Integrity** | **FAIL** | No stock check or `prisma.$transaction` on checkout, negative inventory possible, unhandled rejection crashes server on Stripe webhook, no idempotency, EGP vs `$` mismatch, cascade deletes on `Order`/`OrderItem`, stale cart prices |
| **Art. IV — API Standards** | **PARTIAL** | Side-effectful `GET /orders/checkout-session/:cartId`, 400 on unknown routes instead of 404, unbounded `?limit=` pagination, missing UI for 12+ backend endpoints |
| **Art. V — Design & UX** | **PARTIAL** | White-on-white contrast bugs (`subcategory-form`, `details`), missing `| imageUrl` pipe on 5 templates, broken footer links + Lorem Ipsum in `aut-footer`, `priceAfterDiscount` hidden on cards, unimported PrimeFlex in `coupons-management`, generic `<title>Ecommerce</title>` |
| **Art. VI — Quality & Testing** | **FAIL** | 0 backend unit/integration tests, 0 Angular unit tests, unwired Redis/BullMQ/Pino/Metrics/SSE Hub, no Docker/CI/CD, stale failed Playwright snapshot in `test-results/` |

---

## 4. Phased Remediation Strategy

1. **Phase 1 — Stabilize & Secure (`Spec 001` + `Spec 002`)**: Close every P0 security vulnerability, enforce transactional inventory/Stripe integrity, and align currency & order lifecycle.
2. **Phase 2 — Full-Stack Feature Parity (`Spec 003`)**: Expose all existing backend capabilities in the Angular UI and resolve all contrast, image, RBAC, and template bugs.
3. **Phase 3 — Customer Experience & Growth (`Spec 004`)**: Add faceted search/filtering, pagination, product variants, dark mode, Arabic i18n/RTL, persistent notifications, and SEO/static pages.
4. **Phase 4 — Production Hardening (`Spec 005`)**: Wire observability & async email queues, delete dead code, move uploads to cloud storage, add Admin Analytics charts, Dockerize, and establish automated test & CI gates.
