const { DomainError } = require("../../../shared/kernel/domainError");
const { toCents } = require("../../../shared/kernel/money");
const {
  computeOrderBreakdownCents,
  getReservationExpiryDate,
} = require("../domain/orderPolicy");

function createCommerceUseCases({
  repo,
  stripeGateway,
  billingApi,
  organizationsApi,
  tenancyApi,
  couponEvaluator,
  postOrderNotifier,
}) {
  return {
    async reserveCartForStripeCheckout({ tenantId, cartId, userId, shippingAddress, organizationId, poNumber }) {
      if (tenancyApi) {
        await tenancyApi.checkQuota(tenantId, "ordersPerMonth");
      }

      // First expire stale reservations so abandoned checkouts never lock stock forever
      await repo.releaseExpiredReservations(tenantId);

      const cart = await repo.findCartWithItems(tenantId, cartId, userId);
      if (!cart) throw new DomainError(`Cart "${cartId}" not found`, 404, "CART_NOT_FOUND");
      if (!cart.cartItems || cart.cartItems.length === 0) {
        throw new DomainError("Your cart is empty", 400, "CART_EMPTY");
      }

      let subtotalCents = 0;
      for (const item of cart.cartItems) {
        const unit =
          item.variant?.price ??
          (item.product?.priceAfterDiscount && item.product.priceAfterDiscount < item.product.price
            ? item.product.priceAfterDiscount
            : item.product?.price ?? item.price);
        subtotalCents += toCents(unit) * item.quantity;
      }

      let discountCents = 0;
      if (cart.couponId && cart.coupon && couponEvaluator) {
        const couponRes = await couponEvaluator(cart.coupon.name, subtotalCents / 100, userId);
        discountCents = toCents(couponRes.discountAmount);
      }

      const breakdown = computeOrderBreakdownCents({
        cartItems: cart.cartItems,
        discountCents,
        shippingFeeDollars: parseFloat(process.env.SHIPPING_FEE ?? "10"),
        freeShippingThresholdDollars: parseFloat(process.env.FREE_SHIPPING_THRESHOLD ?? "100"),
        taxRate: parseFloat(process.env.TAX_RATE ?? "0"),
      });

      if (organizationId && organizationsApi) {
        await organizationsApi.validateOrderForOrganization({
          tenantId,
          organizationId,
          userId,
          orderTotalCents: breakdown.totalOrderCents,
        });
      }

      // Atomically reserve stock before opening Stripe Checkout session
      const expiresAt = getReservationExpiryDate();
      const reservations = await repo.reserveCartInventory({
        tenantId,
        cartId: cart.id,
        items: cart.cartItems,
        expiresAt,
      });

      return { cart, breakdown, reservations, expiresAt, shippingAddress, organizationId, poNumber };
    },

    async bindSessionToReservations(reservationIds, stripeSessionId) {
      return repo.attachSessionToReservations(reservationIds, stripeSessionId);
    },

    async releaseReservationsByIds(tenantId, reservationIds) {
      return repo.releaseReservationsByIds(tenantId, reservationIds);
    },

    async releaseExpiredReservations(tenantId) {
      return repo.releaseExpiredReservations(tenantId);
    },

    // Unified Dual-Layer Stripe Webhook handler with strict Event-ID Idempotency Inbox
    async handleUnifiedStripeWebhook({ rawBody, signatureHeader }) {
      const event = stripeGateway.verifyWebhookSignature(rawBody, signatureHeader);

      const obj = event.data?.object || {};
      const tenantId = obj.metadata?.tenantId || null;

      // Atomic idempotency claim on StripeWebhookEvent.eventId
      const claimed = await repo.claimWebhookEvent(event.id, event.type, tenantId);
      if (!claimed) {
        return { received: true, deduplicated: true, eventId: event.id, type: event.type };
      }

      try {
        // 1. SaaS Subscription & Billing Events -> route to Billing Module public API
        const isBillingEvent =
          event.type.startsWith("customer.subscription.") ||
          event.type.startsWith("invoice.") ||
          (event.type === "checkout.session.completed" && obj.mode === "subscription");

        if (isBillingEvent) {
          const billingResult = await billingApi.handleBillingWebhookEvent(event);
          await repo.markWebhookEventProcessed(event.id);
          return {
            received: true,
            deduplicated: false,
            domain: "billing",
            eventId: event.id,
            type: event.type,
            result: billingResult,
          };
        }

        // 2. Storefront Checkout Session Completed (mode === "payment")
        if (event.type === "checkout.session.completed") {
          const result = await repo.fulfillStripeCheckoutOrder({
            session: obj,
            organizationsApi,
          });
          if (!result.deduplicated && result.order && postOrderNotifier) {
            await postOrderNotifier(result.order, result.lowStockProducts || []);
          }
          await repo.markWebhookEventProcessed(event.id);
          return {
            received: true,
            deduplicated: Boolean(result.deduplicated),
            domain: "commerce",
            eventId: event.id,
            type: event.type,
            orderId: result.order?.id || null,
          };
        }

        // 3. Checkout Session Expired -> Release reserved inventory immediately!
        if (event.type === "checkout.session.expired") {
          await repo.releaseReservationsBySession(obj.id);
          await repo.markWebhookEventProcessed(event.id);
          return {
            received: true,
            deduplicated: false,
            domain: "commerce",
            eventId: event.id,
            type: event.type,
            action: "reservations_released",
          };
        }

        // 4. Charge Refunded -> Conditional Atomic Refund + Stock Restoration + Org Spend Release
        if (event.type === "charge.refunded") {
          const pi = typeof obj.payment_intent === "string" ? obj.payment_intent : null;
          if (pi) {
            await repo.markOrderRefundedByPaymentIntent(pi, organizationsApi);
          }
          await repo.markWebhookEventProcessed(event.id);
          return {
            received: true,
            deduplicated: false,
            domain: "commerce",
            eventId: event.id,
            type: event.type,
            action: "order_refund_synced",
          };
        }

        await repo.markWebhookEventProcessed(event.id);
        return { received: true, deduplicated: false, eventId: event.id, type: event.type };
      } catch (err) {
        await repo.markWebhookEventFailed(event.id, err.message);
        throw err;
      }
    },
  };
}

module.exports = { createCommerceUseCases };
