# Feature Specification: Commerce Integrity, Order Lifecycle & Payments

- **Feature ID**: `002-commerce-integrity-and-orders`
- **Priority**: `P0 / P1 (Critical Commerce Integrity)`
- **Status**: `Planned`
- **Owner / Area**: `Backend + Frontend Checkout & Orders`

---

## 1. Problem Statement & Goals

Currently, ShopVerse's shopping cart, inventory, coupon, and order/Stripe payment flows suffer from serious transactional and business-logic gaps:
- Products can be oversold into **negative inventory** (no stock check on add-to-cart or checkout, no `prisma.$transaction`).
- Stripe webhooks call `createCardOrder` without `await` (crashing Node on errors), lack idempotency deduplication, hardcode `http://localhost:4200`, drop `postalCode`, and miscalculate 100% discounts.
- Backend charges in **`EGP`** while the frontend renders **`$`** everywhere.
- Orders have no `status` state machine, no cancellation or stock restoration, no refunds, no tax/shipping rules, no confirmation emails, and no printable invoice/receipt.
- Deleting a user or product **cascade-deletes historical orders/order items**.
- Saved user addresses are completely disconnected from the Checkout modal.

This spec makes ShopVerse's commerce engine transactionally sound and feature-complete per **Constitution Article III**.

---

## 2. User Stories & Acceptance Scenarios

### US-1: Atomic Inventory Protection (Zero Overselling)
- **As a** Store Owner, **I want** cart additions and order checkouts to enforce real-time stock atomically, **so that** two concurrent buyers can never oversell the last unit.
- **Acceptance Criteria**:
  1. Adding/updating cart quantity above `product.quantity` returns `400 Bad Request` with available stock count.
  2. Checkout runs inside `prisma.$transaction` using atomic conditional decrements (`updateMany` where `quantity >= item.quantity`); if any item fails, the entire transaction rolls back cleanly with `409 Conflict`.
  3. Out-of-stock products (`quantity === 0`) disable the Add to Cart CTA on `/details/:id` and product cards.

### US-2: Reliable, Idempotent Stripe Payments & Refunds
- **As a** Customer & Admin, **I want** Stripe card checkouts to handle retries, failures, and refunds reliably, **so that** duplicate orders or server crashes never occur.
- **Acceptance Criteria**:
  1. `webhookCheckout` awaits `createCardOrder`, deduplicates via unique `stripeSessionId`, and returns `200` safely on duplicate deliveries.
  2. `checkout-session/:cartId` is `POST`-only, uses `FRONTEND_URL` env var, preserves `shippingAddress.postalCode`, handles 100% discounts (`totalPriceAfterDiscount === 0`), and handles `checkout.session.expired` / `payment_intent.payment_failed` / `charge.refunded`.
  3. Admins can trigger `POST /api/v1/orders/:id/refund` via Stripe Refunds API, updating order status to `refunded` and restoring product stock.

### US-3: Full Order Lifecycle, Cancellation & Tracking
- **As a** Customer, **I want** to track my order through clear stages and cancel pending orders before shipment, **so that** I have full visibility and control.
- **Acceptance Criteria**:
  1. Orders progress through `pending -> confirmed -> processing -> shipped -> delivered` (or `cancelled` / `refunded`) with validated state transitions.
  2. Customers can cancel their own `pending`/`confirmed` orders via `PUT /api/v1/orders/:id/cancel`; cancellation atomically restores `Product.quantity` and decrements `Product.sold`.
  3. Admins can update status, enter `carrier` + `trackingNumber`, and mark COD orders as Delivered independently of Paid (or Paid upon delivery).
  4. Both COD and Card orders emit real-time SSE notifications and enqueue an order confirmation email.

### US-4: Rich Coupon Rules & Live Pricing
- **As a** Store Manager, **I want** coupons with usage caps, per-user limits, minimum spend, and fixed/percentage types, **so that** promotions cannot be abused.
- **Acceptance Criteria**:
  1. Cart totals and checkout prices always recalculate from live `Product` prices (`priceAfterDiscount ?? price`).
  2. Coupons store `discountType`, `maxUses`, `usedCount`, `perUserLimit`, `minOrderAmount`, `maxDiscountAmount`, `isActive` and are re-validated inside the checkout transaction with a `CouponRedemption` row created.

### US-5: Seamless Checkout UX, Currency Consistency & Printable Invoices
- **As a** Customer, **I want** to select one of my saved addresses at checkout, see consistent currency across storefront and Stripe, and print/download my order receipt.
- **Acceptance Criteria**:
  1. `CheckoutFormComponent` loads saved addresses from `AddressService` (pre-selecting `isDefault`), allows choosing one or entering a new address (including `postalCode`).
  2. Single configurable currency (`EGP` or `USD`, driven by shared config) is used identically in backend Stripe sessions and Angular templates.
  3. `/orders` (and Order Detail view) fixes the Stripe return polling bug (matches specific session/order ID instead of `orders[0].isPaid`) and provides a clean **Print / Download Receipt** view.

---

## 3. Functional Requirements
- **FR-01**: Live price recalculation + atomic `prisma.$transaction` stock check & deduction in `createCashOrder` and `createCardOrder`.
- **FR-02**: Preserve historical financial integrity: change `Order.user` and `OrderItem.product` from `onDelete: Cascade` to `Restrict`/`SetNull` and snapshot `productTitle`, `productImage`, `unitPrice` on `OrderItem`.
- **FR-03**: Fix Stripe webhook (`await`, idempotency on `stripeSessionId`, remove `GET /checkout-session/:cartId`, dynamic `FRONTEND_URL`, save `postalCode`, fix `0` discount check, handle `charge.refunded`/`payment_failed`).
- **FR-04**: Add `OrderStatus` enum, `PUT /api/v1/orders/:id/status`, `PUT /api/v1/orders/:id/cancel` (with stock restoration), and `POST /api/v1/orders/:id/refund`.
- **FR-05**: Add configurable shipping & tax calculation (e.g., free shipping over threshold + flat rate + configurable tax rate) stored on `Order`.
- **FR-06**: Upgrade `Coupon` schema + `CouponRedemption` tracking + `Cart.couponId` + checkout-time re-validation + `updateCoupon` validation.
- **FR-07**: Fix `CartItem` lookup in `updateCartItemQuantity`/`removeSpecificCartItem` to match strictly by `cartItem.id` (no multi-color ambiguity).
- **FR-08**: Standardize currency across backend & frontend via a shared Angular `AppCurrencyPipe` and backend `CURRENCY` env config.
- **FR-09**: Wire `AddressService` (and DB-backed `Address.isDefault`) into `CheckoutFormComponent`.
- **FR-10**: Add Order Tracking Timeline UI and Printable Invoice/Receipt modal on `/orders` and Order Detail.
