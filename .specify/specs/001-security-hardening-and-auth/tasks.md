# Task Breakdown: Security Hardening & Authentication Lifecycle

- **Feature ID**: `001-security-hardening-and-auth`
- **Plan Reference**: `./plan.md`

---

## Phase 1 â€” P0 Security Hotfixes (Backend)
- [x] **T001** Enforce order ownership check in `getSpecificOrder` so `user` role can only read own orders (`web api/services/orderService.js`, `web api/routes/orderRoute.js`)
- [x] **T002** Remove unverified `JSON.parse` fallback in `webhookCheckout` and enforce strict `stripe.webhooks.constructEvent` signature check (`web api/services/orderService.js`)
- [x] **T003** Reject `active === false` users in `login` and `protect` middleware (`web api/services/authService.js`)
- [x] **T004** Harden password reset flow: use `crypto.randomInt`, scope verify by `email`, enforce max 5 attempts, re-check expiry and set `passwordChangedAt` in `resetPassword`, remove prod `devResetCode` leak, add validators (`web api/services/authService.js`, `web api/utils/validators/authValidator.js`, `web api/routes/authRoute.js`)
- [x] **T005** Require `currentPassword` in `updateLoggedUserPassword` with validator; fix admin `changeUserPasswordValidator` to not require target's `currentPassword`; persist `slug` and `profileImg` on user creation (`web api/services/userService.js`, `web api/utils/validators/userValidator.js`)
- [x] **T006** Add `allowedTo("admin", "manager")` to `POST /api/v1/upload` and remove arbitrary unvalidated URL echo (`web api/routes/uploadRoute.js`, `web api/services/uploadService.js`)
- [x] **T007** Install and configure `helmet`, `express-rate-limit`, `cookie-parser`, strict CORS allowlist, `1mb` JSON body cap, `404` unmatched route handler, production error sanitization, and dev-only auto-seeding (`web api/server.js`, `web api/middlewares/errorMiddleware.js`)

## Phase 2 â€” API Keys, Uploads & Complete Validation
- [x] **T008** Add Prisma migration for `User` email verification/attempts, `RefreshToken`, and hashed `ApiKey` (`keyHash`, `keyPrefix`, `lastUsedAt`) (`web api/prisma/schema.prisma`)
- [x] **T009** Refactor API key creation/auth to store SHA-256 hashes, show raw key once, require explicit permissions, and match parameterized route patterns cleanly (`web api/services/apiKeyService.js`, `web api/services/authService.js`)
- [x] **T010** Add Multer `5MB` file-size cap and reorder route middleware so validators run BEFORE `resizeImage` writes to disk across `brand`, `category`, `subcategory`, `product`, and `user` routes (`web api/middlewares/uploadImageMiddleware.js`, `web api/routes/*Route.js`)
- [x] **T011** [P] Create `utils/pagination.js` (`page >= 1`, `1 <= limit <= 100`) and apply to every `get*` list service (`web api/services/*.js`)
- [x] **T012** [P] Add `express-validator` schemas for `addressRoute`, `cartRoute`, `wishlistRoute`, `orderRoute`, and `couponRoute` (`web api/utils/validators/*.js`, `web api/routes/*Route.js`)
- [x] **T013** Replace `?token=`/`?apiKey=` query auth with single-use `POST /api/v1/notifications/ticket` SSE ticket exchange (`web api/routes/notificationRoute.js`, `web api/services/notificationService.js`, `web api/services/authService.js`)

## Phase 3 â€” Refresh Tokens, Email Verification & Frontend Auth Hardening
- [x] **T014** Implement `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/verify-email/:token`, and `POST /api/v1/auth/resend-verification` (`web api/services/authService.js`, `web api/routes/authRoute.js`)
- [x] **T015** Create Angular `authErrorInterceptor` for silent refresh on `401` and automatic logout redirect (`frontend/src/app/core/interceptors/auth-error.interceptor.ts`, `frontend/src/app/app.config.ts`)
- [x] **T016** Update Angular `AuthService`, add `/verify-email/:token` component, persist `resetEmail` in `sessionStorage`, fix login/register/reset password validation messages & `maxLength(64)`, and update `NotificationService` to use SSE ticket + `environment.apiUrl` (`frontend/src/app/...`)

## Phase 4 â€” Security Verification
- [x] **T017** Add automated security regression tests covering IDOR, forged Stripe webhook, deactivated user login, reset token expiry, rate limits, and refresh token reuse detection (`web api/tests/security.test.js`)
- [x] **T018** Run Playwright auth & RBAC E2E tests and verify zero console/network regressions.
