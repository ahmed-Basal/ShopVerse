const crypto = require("crypto");
const { rawPrisma } = require("../../../shared/platform/prisma");
const {
  isStripeConfigured,
  getStripe,
  constructWebhookEvent,
  buildIdempotencyKey,
} = require("../../../shared/platform/stripeClient");
const { DomainError } = require("../../../shared/kernel/domainError");
const { toCents } = require("../../../shared/kernel/money");

function generateOrderNumber() {
  const yr = new Date().getFullYear();
  const rnd = crypto.randomInt(100000, 999999);
  return `SV-${yr}-${rnd}`;
}

function createCommerceRepository() {
  return {
    async findCartWithItems(tenantId, cartId, userId) {
      return rawPrisma.cart.findFirst({
        where: { id: cartId, tenantId, ...(userId ? { userId } : {}) },
        include: {
          coupon: true,
          user: { select: { id: true, name: true, email: true } },
          cartItems: { include: { product: true, variant: true } },
        },
      });
    },

    // Expire stale reservations and restore held stock atomically
    async releaseExpiredReservations(tenantId = null) {
      const now = new Date();
      const where = {
        status: "active",
        expiresAt: { lte: now },
        ...(tenantId ? { tenantId } : {}),
      };

      const expired = await rawPrisma.inventoryReservation.findMany({ where });
      if (expired.length === 0) return 0;

      await rawPrisma.$transaction(async (tx) => {
        for (const r of expired) {
          const updated = await tx.inventoryReservation.updateMany({
            where: { id: r.id, status: "active" },
            data: { status: "expired" },
          });
          if (updated.count === 0) continue;

          if (r.variantId) {
            await tx.productVariant.updateMany({
              where: { id: r.variantId, tenantId: r.tenantId },
              data: { quantity: { increment: r.quantity } },
            });
          }
          await tx.product.updateMany({
            where: { id: r.productId, tenantId: r.tenantId },
            data: { quantity: { increment: r.quantity } },
          });
        }
      });

      return expired.length;
    },

    // Atomically decrement available inventory and create active reservation rows
    async reserveCartInventory({ tenantId, cartId, items, expiresAt }) {
      return rawPrisma.$transaction(async (tx) => {
        const created = [];
        for (const item of items) {
          if (item.variantId) {
            const varRes = await tx.productVariant.updateMany({
              where: { id: item.variantId, tenantId, quantity: { gte: item.quantity } },
              data: { quantity: { decrement: item.quantity } },
            });
            if (varRes.count === 0) {
              throw new DomainError(
                `Insufficient stock for "${item.product?.title || "product"}" variant`,
                409,
                "INSUFFICIENT_STOCK"
              );
            }
          }

          const prodRes = await tx.product.updateMany({
            where: { id: item.productId, tenantId, quantity: { gte: item.quantity } },
            data: { quantity: { decrement: item.quantity } },
          });
          if (prodRes.count === 0) {
            throw new DomainError(
              `Insufficient stock for "${item.product?.title || "product"}"`,
              409,
              "INSUFFICIENT_STOCK"
            );
          }

          const row = await tx.inventoryReservation.create({
            data: {
              tenantId,
              cartId,
              productId: item.productId,
              variantId: item.variantId || null,
              quantity: item.quantity,
              status: "active",
              expiresAt,
            },
          });
          created.push(row);
        }
        return created;
      });
    },

    async attachSessionToReservations(reservationIds, stripeSessionId) {
      if (!reservationIds || reservationIds.length === 0) return;
      await rawPrisma.inventoryReservation.updateMany({
        where: { id: { in: reservationIds } },
        data: { stripeSessionId },
      });
    },

    async releaseReservationsByIds(tenantId, reservationIds) {
      if (!reservationIds || reservationIds.length === 0) return;
      const rows = await rawPrisma.inventoryReservation.findMany({
        where: { id: { in: reservationIds }, tenantId, status: "active" },
      });
      await rawPrisma.$transaction(async (tx) => {
        for (const r of rows) {
          const upd = await tx.inventoryReservation.updateMany({
            where: { id: r.id, status: "active" },
            data: { status: "released" },
          });
          if (upd.count === 0) continue;
          if (r.variantId) {
            await tx.productVariant.updateMany({
              where: { id: r.variantId, tenantId },
              data: { quantity: { increment: r.quantity } },
            });
          }
          await tx.product.updateMany({
            where: { id: r.productId, tenantId },
            data: { quantity: { increment: r.quantity } },
          });
        }
      });
    },

    async releaseReservationsBySession(stripeSessionId) {
      if (!stripeSessionId) return 0;
      const rows = await rawPrisma.inventoryReservation.findMany({
        where: { stripeSessionId, status: "active" },
      });
      if (rows.length === 0) return 0;

      await rawPrisma.$transaction(async (tx) => {
        for (const r of rows) {
          const upd = await tx.inventoryReservation.updateMany({
            where: { id: r.id, status: "active" },
            data: { status: "released" },
          });
          if (upd.count === 0) continue;
          if (r.variantId) {
            await tx.productVariant.updateMany({
              where: { id: r.variantId, tenantId: r.tenantId },
              data: { quantity: { increment: r.quantity } },
            });
          }
          await tx.product.updateMany({
            where: { id: r.productId, tenantId: r.tenantId },
            data: { quantity: { increment: r.quantity } },
          });
        }
      });
      return rows.length;
    },

    // Event-ID Idempotency Inbox: atomic insert returning false if already claimed/processed
    async claimWebhookEvent(eventId, type, tenantId = null) {
      try {
        await rawPrisma.stripeWebhookEvent.create({
          data: {
            eventId,
            type,
            tenantId,
            status: "processing",
          },
        });
        return true;
      } catch (err) {
        if (err.code === "P2002") {
          const existing = await rawPrisma.stripeWebhookEvent.findUnique({
            where: { eventId },
          });
          if (existing && existing.status === "failed") {
            await rawPrisma.stripeWebhookEvent.update({
              where: { eventId },
              data: { status: "processing", errorMessage: null },
            });
            return true;
          }
          return false;
        }
        throw err;
      }
    },

    async markWebhookEventProcessed(eventId) {
      await rawPrisma.stripeWebhookEvent.update({
        where: { eventId },
        data: { status: "processed", processedAt: new Date(), errorMessage: null },
      });
    },

    async markWebhookEventFailed(eventId, errorMessage) {
      await rawPrisma.stripeWebhookEvent.update({
        where: { eventId },
        data: { status: "failed", errorMessage: String(errorMessage || "unknown").slice(0, 500) },
      });
    },

    // Fulfill Storefront Checkout Session: commits active InventoryReservations (or deducts stock if unreserved)
    async fulfillStripeCheckoutOrder({ session, organizationsApi }) {
      const stripeSessionId = session.id;
      const cartId = session.client_reference_id;
      const paymentIntentId = typeof session.payment_intent === "string" ? session.payment_intent : null;
      const tenantIdFromMeta = session.metadata?.tenantId || null;
      const organizationId = session.metadata?.organizationId || null;
      const poNumber = session.metadata?.poNumber || null;

      return rawPrisma.$transaction(async (tx) => {
        const existing = await tx.order.findUnique({
          where: { stripeSessionId },
          include: {
            orderItems: { include: { product: true } },
            user: { select: { id: true, name: true, email: true, phone: true } },
          },
        });
        if (existing) return { order: existing, deduplicated: true, lowStockProducts: [] };

        const cart = await tx.cart.findFirst({
          where: {
            id: cartId,
            ...(tenantIdFromMeta ? { tenantId: tenantIdFromMeta } : {}),
          },
          include: {
            coupon: true,
            user: { select: { id: true, name: true, email: true } },
            cartItems: { include: { product: true, variant: true } },
          },
        });

        if (!cart || !cart.cartItems || cart.cartItems.length === 0) {
          throw new DomainError(`Cart "${cartId}" not found or already fulfilled`, 404, "CART_NOT_FOUND");
        }

        const tenantId = cart.tenantId;
        const ownerId = cart.userId;

        // Commit any active reservations for this session (stock was ALREADY decremented at reservation time!)
        const activeReservations = await tx.inventoryReservation.findMany({
          where: { stripeSessionId, tenantId, status: "active" },
        });
        const reservedByKey = new Map();
        for (const r of activeReservations) {
          reservedByKey.set(`${r.productId}:${r.variantId || ""}`, r);
        }

        let subtotalCents = 0;
        const lowStockProducts = [];
        const pricedItems = [];

        for (const item of cart.cartItems) {
          const unitPrice =
            item.variant?.price ??
            (item.product?.priceAfterDiscount && item.product.priceAfterDiscount < item.product.price
              ? item.product.priceAfterDiscount
              : item.product?.price ?? item.price);
          subtotalCents += toCents(unitPrice) * item.quantity;
          pricedItems.push({ item, unitPrice });

          const key = `${item.productId}:${item.variantId || ""}`;
          const reservation = reservedByKey.get(key);

          if (reservation) {
            // Stock already reserved -> simply mark committed and increment sold counter
            await tx.inventoryReservation.update({
              where: { id: reservation.id },
              data: { status: "committed" },
            });
            await tx.product.updateMany({
              where: { id: item.productId, tenantId },
              data: { sold: { increment: item.quantity } },
            });
          } else {
            // Fallback atomic decrement if session had no prior reservation
            if (item.variantId) {
              const vr = await tx.productVariant.updateMany({
                where: { id: item.variantId, tenantId, quantity: { gte: item.quantity } },
                data: { quantity: { decrement: item.quantity } },
              });
              if (vr.count === 0) {
                throw new DomainError("Insufficient variant stock during webhook fulfillment", 409, "INSUFFICIENT_STOCK");
              }
            }
            const pr = await tx.product.updateMany({
              where: { id: item.productId, tenantId, quantity: { gte: item.quantity } },
              data: { quantity: { decrement: item.quantity }, sold: { increment: item.quantity } },
            });
            if (pr.count === 0) {
              throw new DomainError("Insufficient product stock during webhook fulfillment", 409, "INSUFFICIENT_STOCK");
            }
          }

          const updatedProd = await tx.product.findFirst({
            where: { id: item.productId, tenantId },
            select: { id: true, title: true, quantity: true },
          });
          if (updatedProd && updatedProd.quantity <= 5) {
            lowStockProducts.push(updatedProd);
          }
        }

        const totalCents =
          typeof session.amount_total === "number" && session.amount_total > 0
            ? session.amount_total
            : subtotalCents;

        let approvalStatus = "not_required";
        if (organizationId && organizationsApi) {
          const check = await organizationsApi.validateOrderForOrganization({
            tenantId,
            organizationId,
            userId: ownerId,
            orderTotalCents: totalCents,
          });
          approvalStatus = check.approvalStatus;
        }

        const order = await tx.order.create({
          data: {
            tenantId,
            orderNumber: generateOrderNumber(),
            userId: ownerId,
            organizationId: organizationId || null,
            poNumber: poNumber || null,
            approvalStatus,
            customerName: cart.user?.name || null,
            customerEmail: cart.user?.email || null,
            shippingDetails: session.metadata?.details || null,
            shippingPhone: session.metadata?.phone || null,
            shippingCity: session.metadata?.city || null,
            shippingPostalCode: session.metadata?.postalCode || null,
            totalOrderPrice: Math.round(totalCents) / 100,
            totalOrderCents: totalCents,
            currency: (session.currency || "USD").toUpperCase(),
            couponId: cart.couponId || null,
            paymentMethodType: "card",
            status: approvalStatus === "pending_approval" ? "pending" : "confirmed",
            isPaid: true,
            paidAt: new Date(),
            stripeSessionId,
            paymentIntentId,
            orderItems: {
              create: pricedItems.map(({ item, unitPrice }) => ({
                tenantId,
                productId: item.productId,
                variantId: item.variantId || null,
                productTitle: item.product?.title || "Product",
                productImage: item.variant?.image || item.product?.imageCover || null,
                quantity: item.quantity,
                color: item.color || item.variant?.color || null,
                size: item.size || item.variant?.size || null,
                storage: item.storage || item.variant?.storage || null,
                price: unitPrice,
              })),
            },
          },
          include: {
            orderItems: { include: { product: true } },
            user: { select: { id: true, name: true, email: true, phone: true } },
          },
        });

        if (organizationId) {
          await tx.organization.updateMany({
            where: { id: organizationId, tenantId },
            data: { spentThisMonthCents: { increment: totalCents } },
          });
        }

        await tx.cart.delete({ where: { id: cart.id } });

        return { order, deduplicated: false, lowStockProducts };
      });
    },

    // Conditional atomic refund inside a single transaction (eliminates double-restore race!)
    async markOrderRefundedByPaymentIntent(paymentIntentId) {
      return rawPrisma.$transaction(async (tx) => {
        const order = await tx.order.findFirst({
          where: { paymentIntentId },
          include: { orderItems: true },
        });
        if (!order) return null;

        // Atomic conditional update: only 1 concurrent caller can win!
        const updated = await tx.order.updateMany({
          where: { id: order.id, status: { not: "refunded" } },
          data: { status: "refunded", refundedAt: new Date() },
        });
        if (updated.count === 0) return null;

        for (const item of order.orderItems) {
          if (item.variantId) {
            await tx.productVariant.updateMany({
              where: { id: item.variantId, tenantId: order.tenantId },
              data: { quantity: { increment: item.quantity } },
            });
          }
          if (item.productId) {
            await tx.product.updateMany({
              where: { id: item.productId, tenantId: order.tenantId },
              data: {
                quantity: { increment: item.quantity },
                sold: { decrement: item.quantity },
              },
            });
          }
        }

        if (order.organizationId) {
          const org = await tx.organization.findFirst({
            where: { id: order.organizationId, tenantId: order.tenantId },
          });
          if (org) {
            const releaseCents = order.totalOrderCents || Math.round(order.totalOrderPrice * 100);
            await tx.organization.update({
              where: { id: org.id },
              data: { spentThisMonthCents: Math.max(0, org.spentThisMonthCents - releaseCents) },
            });
          }
        }

        return order;
      });
    },
  };
}

function createStripeCommerceGateway() {
  return {
    isConfigured: isStripeConfigured,
    verifyWebhookSignature: constructWebhookEvent,
    async createIdempotentRefund(paymentIntentId, orderId) {
      const stripe = getStripe();
      return stripe.refunds.create(
        { payment_intent: paymentIntentId },
        { idempotencyKey: buildIdempotencyKey("order_refund", orderId) }
      );
    },
  };
}

module.exports = { createCommerceRepository, createStripeCommerceGateway };
