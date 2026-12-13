# Technical Implementation Plan: Commerce Integrity, Order Lifecycle & Payments

- **Feature ID**: `002-commerce-integrity-and-orders`
- **Spec Reference**: `./spec.md`

---

## 1. Constitution Check
- [x] **Article I**: Eliminates hardcoded `localhost:4200` redirects; uses env vars for `FRONTEND_URL`, `CURRENCY`, `TAX_RATE`, `SHIPPING_FEE`, `FREE_SHIPPING_THRESHOLD`.
- [x] **Article II**: Order cancel enforces ownership (`order.userId === req.user.id`); status/refund restricted to `admin`/`manager`.
- [x] **Article III**: Fully enforces atomic stock transactions, live pricing, idempotent webhooks, immutable financial records, and coupon integrity.
- [x] **Article IV**: Removes side-effectful `GET /checkout-session/:cartId`.

---

## 2. Schema Changes (`web api/prisma/schema.prisma`)
1. **Enums**:
   - `enum OrderStatus { pending confirmed processing shipped delivered cancelled refunded }`
   - `enum DiscountType { percentage fixed }`
2. **`Order` Updates**:
   - Change `user` relation to `onDelete: Restrict`.
   - Add `orderNumber String @unique`, `status OrderStatus @default(pending)`, `currency String @default("USD")`, `stripeSessionId String? @unique`, `paymentIntentId String?`, `couponId String?`, `discountAmount Float @default(0)`, `trackingNumber String?`, `carrier String?`, `cancelledAt DateTime?`, `cancelReason String?`, `refundedAt DateTime?`.
3. **`OrderItem` Updates**:
   - Change `productId String?` + `product Product? @relation(..., onDelete: SetNull)`.
   - Add `productTitle String`, `productImage String?`.
4. **`Cart`, `Coupon`, `CouponRedemption`, `Address` Updates**:
   - `Cart.couponId String?`.
   - `Coupon`: add `discountType DiscountType @default(percentage)`, `maxUses Int?`, `usedCount Int @default(0)`, `perUserLimit Int? @default(1)`, `minOrderAmount Float?`, `maxDiscountAmount Float?`, `isActive Boolean @default(true)`.
   - New model `CouponRedemption` (`id`, `couponId`, `userId`, `orderId`, `createdAt`, `@@index([couponId, userId])`).
   - `Address.isDefault Boolean @default(false)`.

---

## 3. Backend Implementation Design (`web api/`)
- **`services/cartService.js`**:
  - Validate `product.quantity >= desiredQty` on `addProductToCart` and `updateCartItemQuantity`.
  - Always recalculate item price from live `product.priceAfterDiscount ?? product.price` inside `calcTotalCartPrice`.
  - Match `PUT/DELETE /cart/:itemId` strictly by `cartItem.id`.
  - Persist `cart.couponId` when `applyCoupon` succeeds and validate `isActive`, `expire`, `maxUses`, `perUserLimit`, `minOrderAmount`.
- **`services/orderService.js` & `routes/orderRoute.js`**:
  - Remove `GET` route from `/checkout-session/:cartId` (keep `POST` only).
  - Extract shared `computeOrderTotals(cart, coupon)` computing live subtotal, coupon discount, tax, and shipping.
  - Wrap `createCashOrder` and `createCardOrder` in `prisma.$transaction(async (tx) => { ... })`:
    1. For each cart item, run `tx.product.updateMany({ where: { id, quantity: { gte: qty } }, data: { quantity: { decrement: qty }, sold: { increment: qty } } })` — throw `409 Conflict` if `count === 0`.
    2. Validate & increment coupon redemption atomically if `cart.couponId` exists.
    3. Create `Order` (with snapshotted `OrderItem`s and `stripeSessionId` for card orders).
    4. Delete `Cart`.
  - `webhookCheckout`: `await` event handlers inside `try/catch`, handle `checkout.session.completed`, `checkout.session.expired`, `payment_intent.payment_failed`, `charge.refunded`.
  - Add `cancelOrder` (`PUT /api/v1/orders/:id/cancel`), `updateOrderStatus` (`PUT /api/v1/orders/:id/status`), `refundOrder` (`POST /api/v1/orders/:id/refund`).
  - Trigger notification + confirmation email for both COD and Card orders.

---

## 4. Frontend Implementation Design (`frontend/`)
- **Currency Standardization**: Create `AppCurrencyPipe` (`core/pipes/app-currency.pipe.ts`) reading currency code/symbol from `environment.currency` (`USD` or `EGP`) and replace all hardcoded `$` symbols across `home`, `card`, `details`, `cart`, `category-detail`, `brand-products`, `orders`, `dashboard-home`, `orders-management`, `products-management`.
- **Checkout Modal (`shared/checkout-form/`)**:
  - Inject `AddressService` to load saved addresses as selectable cards (auto-selecting `isDefault`), with toggle to enter a new address + optional "Save this address" checkbox + `postalCode` input.
- **Order Tracking & Invoice (`pages/order-confirmation/` & `pages/orders-management/`)**:
  - Fix Stripe return polling: pass `session_id={CHECKOUT_SESSION_ID}` in Stripe `success_url`, query by `session_id` or order ID instead of checking `orders[0].isPaid`.
  - Render visual 5-step Order Progress Bar (`Pending -> Confirmed -> Processing -> Shipped -> Delivered` / `Cancelled` / `Refunded`), tracking number badge, **Cancel Order** button (for `pending`/`confirmed`), and **Print Receipt** view (`@media print` styled invoice).
  - Fix `orders-management.component.html:68` so COD orders can transition status cleanly without requiring `isPaid` before `isDelivered`.
- **Stock Guard in UI**: Disable Add to Cart when `product.quantity <= 0` and cap quantity stepper at `product.quantity` in `details.component.html` and `cart.component.html`.
