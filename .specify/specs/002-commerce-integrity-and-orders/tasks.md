# Task Breakdown: Commerce Integrity, Order Lifecycle & Payments

- **Feature ID**: `002-commerce-integrity-and-orders`
- **Plan Reference**: `./plan.md`

---

## Phase 1 â€” Schema & Data Integrity
- [x] **T001** Update `prisma/schema.prisma` with `OrderStatus`, `DiscountType`, `Order` tracking/Stripe/coupon fields, snapshotted `OrderItem` fields, `Restrict`/`SetNull` cascades, `Coupon` limits, `CouponRedemption`, `Cart.couponId`, and `Address.isDefault`; run migration (`web api/prisma/schema.prisma`)

## Phase 2 â€” Cart, Stock & Coupon Engine (Backend)
- [x] **T002** Enforce real-time stock checks, live product price recalculation, and strict `cartItem.id` matching in `cartService.js` (`web api/services/cartService.js`)
- [x] **T003** Implement upgraded coupon rules (`discountType`, `maxUses`, `perUserLimit`, `minOrderAmount`, `maxDiscountAmount`, `isActive`) and full validation in `couponService.js` + `cartService.js` (`web api/services/couponService.js`, `web api/services/cartService.js`)

## Phase 3 â€” Atomic Orders, State Machine & Stripe Webhooks (Backend)
- [x] **T004** Refactor `createCashOrder` and `createCardOrder` to use `prisma.$transaction` with atomic conditional stock decrements, live totals, tax/shipping calculation, and `CouponRedemption` recording (`web api/services/orderService.js`)
- [x] **T005** Fix Stripe `checkoutSession` and `webhookCheckout`: remove `GET` route, `await` handler cleanly, enforce `stripeSessionId` idempotency, use `FRONTEND_URL` + `{CHECKOUT_SESSION_ID}`, save `postalCode`, fix 100% discount (`0` falsy) bug, and handle `expired`/`payment_failed`/`charge.refunded` events (`web api/services/orderService.js`, `web api/routes/orderRoute.js`)
- [x] **T006** Implement `PUT /api/v1/orders/:id/cancel` (with atomic stock restoration), `PUT /api/v1/orders/:id/status` (with carrier/trackingNumber & state transition rules), and `POST /api/v1/orders/:id/refund` (Stripe Refund API + stock restoration) (`web api/services/orderService.js`, `web api/routes/orderRoute.js`)
- [x] **T007** Emit order notifications and enqueue confirmation/status emails for both COD and Card orders (`web api/services/orderService.js`)
- [x] **T008** Persist `Address.isDefault` in `addressService.js` (unsetting previous default in transaction) (`web api/services/addressService.js`)

## Phase 4 â€” Frontend Checkout, Currency & Order Lifecycle
- [x] **T009** [P] Create `AppCurrencyPipe` backed by `environment.currency` and replace hardcoded `$` across all storefront & admin templates (`frontend/src/app/core/pipes/app-currency.pipe.ts`, `frontend/src/environments/*`)
- [x] **T010** [P] Wire `AddressService` saved addresses + `postalCode` into `CheckoutFormComponent` (`frontend/src/app/shared/checkout-form/`)
- [x] **T011** Enforce out-of-stock button disabling and max-stock quantity stepper limits on `DetailsComponent`, `CardComponent`, `HomeComponent`, and `CartComponent` (`frontend/src/app/pages/...`)
- [x] **T012** Fix Stripe return polling in `OrderConfirmationComponent` using `session_id`, add visual Order Tracking Timeline, **Cancel Order** button, and **Print Receipt** modal (`frontend/src/app/pages/order-confirmation/`)
- [x] **T013** Update `OrdersManagementComponent` with full status dropdown, tracking number/carrier inputs, Refund action, and fix COD delivery gating (`frontend/src/app/pages/orders-management/`)
- [x] **T014** Update `CouponsManagementComponent` form to support `discountType`, `maxUses`, `perUserLimit`, `minOrderAmount`, `maxDiscountAmount`, and `isActive` (`frontend/src/app/pages/coupons-management/`)

## Phase 5 â€” Verification
- [x] **T015** Write concurrency integration tests proving 2 simultaneous checkouts for the last unit result in 1 success and 1 `409 Conflict` with `quantity === 0` (`web api/tests/order-concurrency.test.js`)
- [x] **T016** Write Stripe webhook idempotency & cancellation stock-restoration integration tests (`web api/tests/stripe-orders.test.js`)
- [x] **T017** Add Playwright E2E test covering saved-address checkout, order cancellation, and admin status progression (`frontend/e2e/full-site.spec.ts`)
