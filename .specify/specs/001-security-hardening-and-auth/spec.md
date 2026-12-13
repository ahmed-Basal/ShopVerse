# Feature Specification: Security Hardening & Authentication Lifecycle

- **Feature ID**: `001-security-hardening-and-auth`
- **Priority**: `P0 (Critical — Release Blocker)`
- **Status**: `Planned`
- **Owner / Area**: `Backend + Frontend Auth`

---

## 1. Problem Statement & Goals

The codebase audit uncovered critical security vulnerabilities across authorization, webhook verification, password management, API key storage, input validation, and session lifecycle. ShopVerse also lacks essential production auth capabilities (refresh token rotation, server-side logout, email verification, and automatic 401 session recovery on the frontend).

This spec hardens the entire security perimeter and completes the authentication lifecycle so ShopVerse complies with **Constitution Article II**.

---

## 2. User Stories & Acceptance Scenarios

### US-1: Strict Resource Ownership & RBAC
- **As a** Customer (`user`), **I want** my orders and account data isolated from other customers, **so that** no unauthorized party can view my PII or order history.
- **Acceptance Criteria**:
  1. **Given** User A requests `GET /api/v1/orders/:orderId` belonging to User B, **Then** the API returns `403 Forbidden` (or `404`).
  2. **Given** an `admin` or `manager` requests `GET /api/v1/orders/:orderId`, **Then** the API returns `200 OK`.
  3. **Given** a regular `user` calls `POST /api/v1/upload`, **Then** the API returns `403 Forbidden`.

### US-2: Account Deactivation & Secure Password Lifecycle
- **As a** Customer, **I want** deactivating my account or resetting/changing my password to immediately revoke existing sessions, **so that** compromised tokens cannot remain active.
- **Acceptance Criteria**:
  1. **Given** a user has `active: false`, **When** they attempt `POST /auth/login` or call any protected endpoint with a previous JWT, **Then** the API returns `401 Unauthorized` / `403 Forbidden`.
  2. **Given** a user calls `PUT /users/changeMyPassword` without `currentPassword` (or with a wrong one), **Then** the API returns `400`/`401`.
  3. **Given** a user completes `PUT /auth/resetPassword`, **Then** `passwordChangedAt` is updated, `passwordResetExpires` is re-verified, and all pre-reset JWTs/refresh tokens are invalidated.
  4. **Given** an admin calls `PUT /users/changePassword/:id`, **Then** the admin does NOT need the target user's current password.

### US-3: Secure Sessions (Refresh Tokens, Logout & 401 Interceptor)
- **As a** Customer, **I want** short-lived access tokens with automatic refresh and real logout, **so that** stolen tokens have minimal blast radius and expired sessions gracefully sign me out.
- **Acceptance Criteria**:
  1. Access JWT expires in `15m`; `HttpOnly; Secure; SameSite=Lax` refresh token cookie rotates on `POST /auth/refresh` with reuse detection.
  2. `POST /auth/logout` revokes the refresh token family in PostgreSQL and clears cookies.
  3. Angular HTTP interceptor catches `401`, attempts silent refresh once, and logs out + redirects to `/login` if refresh fails.

### US-4: Email Verification on Signup
- **As a** Platform Operator, **I want** newly registered users to verify their email address, **so that** fake/bot accounts cannot place fraudulent orders or spam reviews.
- **Acceptance Criteria**:
  1. `POST /auth/signup` generates a cryptographically random verification token (24h expiry) and sends a verification email.
  2. `GET /auth/verify-email/:token` marks `isEmailVerified = true`.
  3. `POST /auth/resend-verification` is rate-limited (e.g., 1 per 60s).

### US-5: Edge Security & Hardened API Keys
- **As a** Security Engineer, **I want** strict Stripe webhook verification, hashed API keys, rate limiting, security headers, upload caps, and complete request validation, **so that** common OWASP and DoS vectors are mitigated.
- **Acceptance Criteria**:
  1. `POST /webhook-checkout` ALWAYS rejects missing or invalid `stripe-signature` with `400` (no `JSON.parse` fallback).
  2. API keys are stored as SHA-256 hashes (`keyHash`), displayed once on creation, and route permission checks match normalized Express route patterns rather than raw URLs.
  3. Password reset OTP uses `crypto.randomInt`, is scoped by email, enforces max 5 attempts, and NEVER returns `devResetCode` in production.

---

## 3. Functional Requirements
- **FR-01**: Enforce ownership check on `GET /api/v1/orders/:id`.
- **FR-02**: Remove unverified `JSON.parse` fallback in `webhookCheckout`.
- **FR-03**: Enforce `user.active === true` in `login` and `protect`.
- **FR-04**: Fix password reset (`crypto.randomInt`, email-scoped verify, max 5 attempts, expiry re-check on reset, set `passwordChangedAt`, add `express-validator`, never leak `devResetCode` in prod) and `changeMyPassword` (require `currentPassword` + validator).
- **FR-05**: Fix `changeUserPasswordValidator` so admins can reset a user's password without knowing `currentPassword`.
- **FR-06**: Lock `POST /api/v1/upload` to `allowedTo("admin", "manager")` and reject unvalidated arbitrary URL echoing.
- **FR-07**: Hash API keys (`keyHash`, `keyPrefix`), return raw key only on `POST`, fix parameterized route permission matching, require explicit permissions (no implicit wildcard).
- **FR-08**: Add `helmet`, strict CORS origin allowlist (`FRONTEND_URL`), `express-rate-limit` (global + strict `/auth/*`), lower JSON limit to `1mb`, add Multer `limits: { fileSize: 5 * 1024 * 1024 }` + magic-byte validation, and run validators BEFORE file resize/disk writes.
- **FR-09**: Clamp pagination (`page >= 1`, `limit <= 100`) globally, return `404` for unmatched routes, sanitize non-operational 500 errors in production, gate `ensureSeeded()` to `NODE_ENV === "development"`.
- **FR-10**: Remove `?token=` and `?apiKey=` query param auth; introduce short-lived single-use SSE ticket endpoint (`POST /api/v1/notifications/ticket`).
- **FR-11**: Implement `RefreshToken` rotation (`POST /auth/refresh`, `POST /auth/logout`), email verification (`GET /auth/verify-email/:token`, `POST /auth/resend-verification`), and Angular `error/refresh` HTTP interceptor.
- **FR-12**: Add `express-validator` schemas to all currently unvalidated routes (`address`, `cart`, `wishlist`, `order`, `coupon`, `upload`, `auth` reset routes, `changeMyPassword`).
