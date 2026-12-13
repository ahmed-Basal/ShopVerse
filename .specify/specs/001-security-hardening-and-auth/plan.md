# Technical Implementation Plan: Security Hardening & Authentication Lifecycle

- **Feature ID**: `001-security-hardening-and-auth`
- **Spec Reference**: `./spec.md`

---

## 1. Constitution Check
- [x] **Article I**: Config-driven `FRONTEND_URL`, `STRIPE_WEBHOOK_SECRET`, `JWT_REFRESH_SECRET`; seeding gated to dev.
- [x] **Article II**: Addresses every Article II invariant (RBAC, ownership, active check, hashed API keys, rate limiting, helmet, validation-before-I/O).
- [x] **Article IV**: Returns `404` on unknown routes, clamps pagination across all services.
- [x] **Article VI**: Includes integration security test plan for every patched flaw.

---

## 2. Schema Changes (`web api/prisma/schema.prisma`)
1. Add to `User`:
   - `isEmailVerified Boolean @default(false)`
   - `emailVerifyToken String? @unique`
   - `emailVerifyExpires DateTime?`
   - `passwordResetAttempts Int @default(0)`
2. Add `RefreshToken` model:
   - `id String @id @default(cuid())`, `tokenHash String @unique`, `familyId String`, `userId String` (`onDelete: Cascade`), `expiresAt DateTime`, `revokedAt DateTime?`, `createdAt DateTime @default(now())`, `@@index([userId])`, `@@index([familyId])`.
3. Update `ApiKey`:
   - Replace plaintext `key` with `keyHash String @unique`, `keyPrefix String`, `lastUsedAt DateTime?`.

---

## 3. Backend Implementation Design (`web api/`)

1. **Middleware Stack (`server.js`)**:
   - Install & mount `helmet()`, `express-rate-limit` (100 req/15m general; 10 req/15m on `/api/v1/auth/*`), `cookie-parser`, and strict CORS (`origin: process.env.ALLOWED_ORIGINS.split(',')`, `credentials: true`).
   - Reduce `express.json({ limit: '1mb' })`.
   - Change catch-all route in `server.js:48-50` from `new ApiError(..., 400)` to `new ApiError(..., 404)`.
   - Gate `ensureSeeded()` behind `if (process.env.NODE_ENV === 'development' && process.env.AUTO_SEED === 'true')`.
   - Update `middlewares/errorMiddleware.js` so `sendErrorForProd` hides non-operational `err.message` behind a generic `"Something went wrong"` message.
2. **Auth & RBAC Fixes (`services/authService.js`, `services/userService.js`, `services/orderService.js`, `routes/uploadRoute.js`)**:
   - Check `if (!user.active)` in `login` and `protect`.
   - Add `if (req.user.role === 'user' && order.userId !== req.user.id) return next(new ApiError('Forbidden', 403))` in `getSpecificOrder`.
   - Restrict `POST /api/v1/upload` with `allowedTo('admin', 'manager')` and validate URL host/protocol or remove raw URL echo.
   - Fix `forgotPassword` (`crypto.randomInt(100000, 1000000)`), `verifyPassResetCode` (require `email` + increment `passwordResetAttempts` + lock after 5), `resetPassword` (re-check `passwordResetExpires`, set `passwordChangedAt: new Date()`, validate password).
   - Require `currentPassword` in `updateLoggedUserPassword`; fix `changeUserPasswordValidator` for admin route; persist `slug` & `profileImg` in `signup`/`createUser`.
3. **API Keys (`services/apiKeyService.js`, `services/authService.js`)**:
   - Hash generated key with `crypto.createHash('sha256').update(rawKey).digest('hex')`; return raw key once on `POST /apikeys`.
   - Move permission matching to a post-routing helper or match against compiled path-to-regexp patterns (`path-to-regexp`) so `/api/v1/orders/:id` matches `/api/v1/orders/clx...`.
4. **Upload Validation Order (`middlewares/uploadImageMiddleware.js`, `routes/*Route.js`)**:
   - Add `limits: { fileSize: 5 * 1024 * 1024 }` in Multer.
   - Keep `upload*Image` (memory buffer only) -> run `*Validator` -> run `resizeImage` (disk write only AFTER validation succeeds!).
5. **Validators & Pagination Helper**:
   - Create `utils/pagination.js` (`parsePagination(query)` clamping `page >= 1`, `1 <= limit <= 100`) and adopt across all list services.
   - Add validator files: `addressValidator.js`, `cartValidator.js`, `wishlistValidator.js`, `orderValidator.js`, `couponValidator.js`.
6. **SSE Ticket Auth (`routes/notificationRoute.js`, `services/notificationService.js`)**:
   - Add `POST /api/v1/notifications/ticket` (JWT header auth) returning a 30-second single-use ticket stored in Redis/memory; `GET /notifications/stream?ticket=...` consumes it once.

---

## 4. Frontend Implementation Design (`frontend/`)
- Add `authErrorInterceptor` (`core/interceptors/auth-error.interceptor.ts`): intercepts `401`, calls `POST /api/v1/auth/refresh` (with `withCredentials: true`), retries failed request once, otherwise calls `AuthService.logout()` and routes to `/login`.
- Update `AuthService`: persist password-reset email in `sessionStorage` (survives page reload), support `logout()` API call, add email verification page (`/verify-email/:token`), fix password length error copy in `login.component.html` / `register.component.html` (`6–64` chars) and `reset-password.component.ts` (`maxLength(64)`).
- Update `NotificationService` to request a short-lived SSE ticket instead of passing JWT in query string and read base URL from `environment.apiUrl`.
