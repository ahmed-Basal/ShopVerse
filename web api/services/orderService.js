const crypto = require("crypto");
const stripeFactory = require("stripe");
const asyncHandler = require("express-async-handler");
const ApiError = require("../utils/apiError");
const prisma = require("../config/prismaClient");
const logger = require("../utils/logger");
const { buildImageUrl } = require("../utils/storage");
const { parsePagination, buildPaginationResult } = require("../utils/pagination");
const { validateAndCalculateCoupon } = require("./couponService");
const { enqueueEmail } = require("../utils/emailQueue");
const notificationService = require("./notificationService");
const { logAudit } = require("./auditLogService");

const getStripe = () => stripeFactory(process.env.STRIPE_SECRET || "");

const CURRENCY = (process.env.CURRENCY || "USD").toUpperCase();
const SHIPPING_FEE = parseFloat(process.env.SHIPPING_FEE ?? "10");
const FREE_SHIPPING_THRESHOLD = parseFloat(process.env.FREE_SHIPPING_THRESHOLD ?? "100");
const TAX_RATE = parseFloat(process.env.TAX_RATE ?? "0"); // 0% default per spec
const LOW_STOCK_THRESHOLD = 5;

const ALLOWED_STATUS_TRANSITIONS = {
  pending: ["confirmed", "processing", "shipped", "delivered", "cancelled"],
  confirmed: ["processing", "shipped", "delivered", "cancelled"],
  processing: ["shipped", "delivered", "cancelled"],
  shipped: ["delivered"],
  delivered: ["refunded"],
  cancelled: [],
  refunded: [],
};

const generateOrderNumber = () => {
  const yr = new Date().getFullYear();
  const rnd = crypto.randomInt(100000, 999999);
  return `SV-${yr}-${rnd}`;
};

const getLiveItemPrice = (item) => {
  if (item.variant && item.variant.price !== null && item.variant.price !== undefined) {
    return item.variant.price;
  }
  if (
    item.product?.priceAfterDiscount !== null &&
    item.product?.priceAfterDiscount !== undefined &&
    item.product.priceAfterDiscount < item.product.price
  ) {
    return item.product.priceAfterDiscount;
  }
  return item.product?.price ?? item.price;
};

const formatOrder = (order) => {
  if (!order) return null;
  const items = (order.orderItems || []).map((item) => {
    const rawImg = item.productImage || item.product?.imageCover || "";
    const imageCover = buildImageUrl(rawImg, "products") || "";
    return {
      ...item,
      _id: item.id,
      product: item.product
        ? {
            ...item.product,
            _id: item.product.id || item.productId,
            title: item.product.title || item.productTitle,
            imageCover,
          }
        : {
            id: item.productId,
            _id: item.productId,
            title: item.productTitle || "Removed Product",
            imageCover,
          },
    };
  });

  return {
    ...order,
    _id: order.id,
    user: order.user || (order.customerName ? { name: order.customerName, email: order.customerEmail } : null),
    orderItems: items,
    cartItems: items,
    shippingAddress: {
      details: order.shippingDetails,
      phone: order.shippingPhone,
      city: order.shippingCity,
      postalCode: order.shippingPostalCode,
    },
  };
};

// Shared pricing engine (live prices + coupon + shipping + tax)
async function calculateOrderBreakdown(cart, userId, db = prisma) {
  let subtotal = 0;
  const pricedItems = cart.cartItems.map((item) => {
    const unitPrice = getLiveItemPrice(item);
    subtotal += unitPrice * item.quantity;
    return { item, unitPrice };
  });
  subtotal = Math.round(subtotal * 100) / 100;

  let discountAmount = 0;
  let couponDoc = null;
  if (cart.couponId && cart.coupon) {
    const res = await validateAndCalculateCoupon(cart.coupon.name, subtotal, userId, db);
    couponDoc = res.coupon;
    discountAmount = res.discountAmount;
  }

  const discountedSubtotal = Math.max(0, Math.round((subtotal - discountAmount) * 100) / 100);
  const shippingPrice =
    discountedSubtotal === 0 || discountedSubtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
  const taxPrice = Math.round(discountedSubtotal * TAX_RATE * 100) / 100;
  const totalOrderPrice = Math.round((discountedSubtotal + shippingPrice + taxPrice) * 100) / 100;

  return {
    pricedItems,
    subtotal,
    discountAmount,
    couponDoc,
    discountedSubtotal,
    shippingPrice,
    taxPrice,
    totalOrderPrice,
  };
}

// Atomic inventory deduction & order creation inside prisma.$transaction
async function executeAtomicOrder({
  cartId,
  userId,
  shippingAddress = {},
  paymentMethodType = "cash",
  isPaid = false,
  stripeSessionId = null,
  paymentIntentId = null,
}) {
  return prisma.$transaction(async (tx) => {
    // Idempotency guard for Stripe webhooks
    if (stripeSessionId) {
      const existing = await tx.order.findUnique({
        where: { stripeSessionId },
        include: {
          orderItems: { include: { product: true } },
          user: { select: { id: true, name: true, email: true, phone: true } },
        },
      });
      if (existing) return { order: existing, deduplicated: true, lowStockProducts: [] };
    }

    const cart = await tx.cart.findUnique({
      where: { id: cartId },
      include: {
        coupon: true,
        user: { select: { id: true, name: true, email: true } },
        cartItems: { include: { product: true, variant: true } },
      },
    });

    if (!cart || (userId && cart.userId !== userId)) {
      throw new ApiError(`There is no such cart with id ${cartId}`, 404);
    }
    if (!cart.cartItems || cart.cartItems.length === 0) {
      throw new ApiError("Your cart is empty", 400);
    }

    const ownerId = cart.userId;
    const breakdown = await calculateOrderBreakdown(cart, ownerId, tx);

    // Atomic conditional stock decrements (prevents negative inventory & overselling)
    const lowStockProducts = [];
    for (const { item } of breakdown.pricedItems) {
      if (item.variantId) {
        const varResult = await tx.productVariant.updateMany({
          where: { id: item.variantId, quantity: { gte: item.quantity } },
          data: { quantity: { decrement: item.quantity } },
        });
        if (varResult.count === 0) {
          throw new ApiError(
            `Insufficient stock for "${item.product?.title || "product"}" selected variant`,
            409
          );
        }
      }

      const prodResult = await tx.product.updateMany({
        where: { id: item.productId, quantity: { gte: item.quantity } },
        data: {
          quantity: { decrement: item.quantity },
          sold: { increment: item.quantity },
        },
      });
      if (prodResult.count === 0) {
        throw new ApiError(
          `Insufficient stock for "${item.product?.title || "product"}"`,
          409
        );
      }

      const updatedProd = await tx.product.findUnique({
        where: { id: item.productId },
        select: { id: true, title: true, quantity: true },
      });
      if (updatedProd && updatedProd.quantity <= LOW_STOCK_THRESHOLD) {
        lowStockProducts.push(updatedProd);
      }
    }

    const order = await tx.order.create({
      data: {
        orderNumber: generateOrderNumber(),
        userId: ownerId,
        customerName: cart.user?.name || null,
        customerEmail: cart.user?.email || null,
        shippingDetails: shippingAddress?.details || null,
        shippingPhone: shippingAddress?.phone || null,
        shippingCity: shippingAddress?.city || null,
        shippingPostalCode: shippingAddress?.postalCode || null,
        taxPrice: breakdown.taxPrice,
        shippingPrice: breakdown.shippingPrice,
        discountAmount: breakdown.discountAmount,
        totalOrderPrice: breakdown.totalOrderPrice,
        currency: CURRENCY,
        couponId: breakdown.couponDoc?.id || null,
        paymentMethodType,
        status: isPaid ? "confirmed" : "pending",
        isPaid,
        paidAt: isPaid ? new Date() : null,
        stripeSessionId,
        paymentIntentId,
        orderItems: {
          create: breakdown.pricedItems.map(({ item, unitPrice }) => ({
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

    if (breakdown.couponDoc) {
      await tx.coupon.update({
        where: { id: breakdown.couponDoc.id },
        data: { usedCount: { increment: 1 } },
      });
      await tx.couponRedemption.create({
        data: {
          couponId: breakdown.couponDoc.id,
          userId: ownerId,
          orderId: order.id,
        },
      });
    }

    await tx.cart.delete({ where: { id: cart.id } });

    return { order, deduplicated: false, lowStockProducts };
  });
}

async function postOrderSideEffects(order, lowStockProducts = []) {
  if (order.userId) {
    await notificationService.createAndBroadcastNotification({
      userId: order.userId,
      type: "order_confirmed",
      title: "Order Confirmed",
      message: `Order ${order.orderNumber} (${order.currency} ${order.totalOrderPrice.toFixed(2)}) has been placed.`,
      link: `/orders/${order.id}`,
    });
  }

  await notificationService.notifyAdmins({
    type: "new_order",
    title: "New Order Received",
    message: `${order.customerName || "Customer"} placed order ${order.orderNumber} ($${order.totalOrderPrice.toFixed(2)}).`,
    link: "/dashboard/orders",
  });

  if (lowStockProducts.length > 0) {
    await notificationService.notifyAdmins({
      type: "low_stock",
      title: "Low Stock Alert",
      message: lowStockProducts.map((p) => `${p.title} (${p.quantity} left)`).join(", "),
      link: "/dashboard/products",
    });
  }

  if (order.customerEmail) {
    await enqueueEmail({
      type: "ORDER_CONFIRMATION_EMAIL",
      to: order.customerEmail,
      subject: `ShopVerse Order Confirmation — ${order.orderNumber}`,
      data: {
        orderId: order.id,
        orderNumber: order.orderNumber,
        amount: order.totalOrderPrice.toFixed(2),
        currency: order.currency,
        paymentMethod: order.paymentMethodType,
      },
      userId: order.userId,
    });
  }
}

// ─── CREATE CASH ORDER ───────────────────────────────────────────────────────
exports.createCashOrder = asyncHandler(async (req, res) => {
  const { order, lowStockProducts } = await executeAtomicOrder({
    cartId: req.params.cartId,
    userId: req.user.id,
    shippingAddress: req.body.shippingAddress || {},
    paymentMethodType: "cash",
    isPaid: false,
  });

  await postOrderSideEffects(order, lowStockProducts);
  res.status(201).json({ status: "success", data: formatOrder(order) });
});

exports.filterOrderForLoggedUser = asyncHandler(async (req, res, next) => {
  if (req.user.role === "user") req.filterObj = { userId: req.user.id };
  next();
});

exports.findAllOrders = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, 50, 100);
  const where = { ...(req.filterObj || {}) };

  if (req.query.status) {
    where.status = req.query.status;
  }
  if (req.query.stripeSessionId) {
    where.stripeSessionId = req.query.stripeSessionId;
  }
  if (req.query.keyword) {
    const kw = req.query.keyword.trim();
    where.OR = [
      { orderNumber: { contains: kw, mode: "insensitive" } },
      { customerName: { contains: kw, mode: "insensitive" } },
      { customerEmail: { contains: kw, mode: "insensitive" } },
    ];
  }

  const [total, orders] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { id: true, name: true, email: true, phone: true, profileImg: true } },
        orderItems: { include: { product: { select: { id: true, title: true, imageCover: true } } } },
      },
    }),
  ]);

  res.status(200).json({
    results: orders.length,
    paginationResult: buildPaginationResult(total, page, limit),
    data: orders.map(formatOrder),
  });
});

// ─── GET SPECIFIC ORDER (Strict Ownership Enforcement — Fixes IDOR) ──────────
exports.findSpecificOrder = asyncHandler(async (req, res, next) => {
  const order = await prisma.order.findUnique({
    where: { id: req.params.id },
    include: {
      user: { select: { id: true, name: true, email: true, phone: true, profileImg: true } },
      coupon: { select: { name: true, discount: true, discountType: true } },
      orderItems: { include: { product: { select: { id: true, title: true, imageCover: true } } } },
    },
  });

  if (!order) {
    return next(new ApiError(`No order for this id ${req.params.id}`, 404));
  }

  if (req.user.role === "user" && order.userId !== req.user.id) {
    return next(new ApiError("You are not authorized to view this order", 403));
  }

  res.status(200).json({ data: formatOrder(order) });
});

// ─── UPDATE ORDER STATUS (State Machine + Tracking) ──────────────────────────
exports.updateOrderStatus = asyncHandler(async (req, res, next) => {
  const existing = await prisma.order.findUnique({
    where: { id: req.params.id },
    include: { orderItems: true },
  });
  if (!existing) return next(new ApiError(`No order for this id ${req.params.id}`, 404));

  const nextStatus = req.body.status;
  if (nextStatus !== existing.status) {
    const allowed = ALLOWED_STATUS_TRANSITIONS[existing.status] || [];
    if (!allowed.includes(nextStatus)) {
      return next(
        new ApiError(`Cannot transition order from "${existing.status}" to "${nextStatus}"`, 400)
      );
    }
  }

  const updateData = {
    status: nextStatus,
    ...(req.body.trackingNumber !== undefined ? { trackingNumber: req.body.trackingNumber } : {}),
    ...(req.body.carrier !== undefined ? { carrier: req.body.carrier } : {}),
  };

  if (nextStatus === "delivered") {
    updateData.isDelivered = true;
    updateData.deliveredAt = existing.deliveredAt || new Date();
  }
  if (nextStatus === "cancelled") {
    updateData.cancelledAt = new Date();
    updateData.cancelReason = req.body.reason || "Cancelled by store";
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (nextStatus === "cancelled" && existing.status !== "cancelled") {
      await restoreOrderStock(tx, existing.orderItems);
    }
    return tx.order.update({
      where: { id: existing.id },
      data: updateData,
      include: {
        user: { select: { id: true, name: true, email: true, phone: true } },
        orderItems: { include: { product: { select: { id: true, title: true, imageCover: true } } } },
      },
    });
  });

  if (updated.userId) {
    await notificationService.createAndBroadcastNotification({
      userId: updated.userId,
      type: `order_${nextStatus}`,
      title: `Order ${nextStatus.charAt(0).toUpperCase() + nextStatus.slice(1)}`,
      message: `Your order ${updated.orderNumber} is now ${nextStatus}.${updated.trackingNumber ? ` Tracking: ${updated.trackingNumber}` : ""}`,
      link: `/orders/${updated.id}`,
    });
  }

  if (updated.customerEmail) {
    await enqueueEmail({
      type: "ORDER_STATUS_EMAIL",
      to: updated.customerEmail,
      subject: `ShopVerse Order ${updated.orderNumber} — ${nextStatus}`,
      data: {
        orderId: updated.id,
        orderNumber: updated.orderNumber,
        status: nextStatus,
        carrier: updated.carrier,
        trackingNumber: updated.trackingNumber,
      },
      userId: updated.userId,
    });
  }

  await logAudit({
    actor: req.user,
    action: "ORDER_STATUS_UPDATE",
    entityType: "Order",
    entityId: updated.id,
    metadata: { from: existing.status, to: nextStatus, trackingNumber: updated.trackingNumber },
  });

  res.status(200).json({ status: "success", data: formatOrder(updated) });
});

async function restoreOrderStock(tx, orderItems) {
  for (const item of orderItems) {
    if (item.productId) {
      await tx.product.updateMany({
        where: { id: item.productId },
        data: {
          quantity: { increment: item.quantity },
          sold: { decrement: item.quantity },
        },
      });
    }
    if (item.variantId) {
      await tx.productVariant.updateMany({
        where: { id: item.variantId },
        data: { quantity: { increment: item.quantity } },
      });
    }
  }
}

// ─── CANCEL ORDER (Customer or Admin + Atomic Stock Restoration) ─────────────
exports.cancelOrder = asyncHandler(async (req, res, next) => {
  const existing = await prisma.order.findUnique({
    where: { id: req.params.id },
    include: { orderItems: true },
  });
  if (!existing) return next(new ApiError(`No order for this id ${req.params.id}`, 404));

  if (req.user.role === "user" && existing.userId !== req.user.id) {
    return next(new ApiError("You are not authorized to cancel this order", 403));
  }

  if (!["pending", "confirmed"].includes(existing.status)) {
    return next(
      new ApiError(`Order in status "${existing.status}" can no longer be cancelled`, 400)
    );
  }

  const cancelled = await prisma.$transaction(async (tx) => {
    await restoreOrderStock(tx, existing.orderItems);
    return tx.order.update({
      where: { id: existing.id },
      data: {
        status: "cancelled",
        cancelledAt: new Date(),
        cancelReason: req.body.reason || (req.user.role === "user" ? "Cancelled by customer" : "Cancelled by admin"),
      },
      include: {
        user: { select: { id: true, name: true, email: true, phone: true } },
        orderItems: { include: { product: { select: { id: true, title: true, imageCover: true } } } },
      },
    });
  });

  if (cancelled.userId) {
    await notificationService.createAndBroadcastNotification({
      userId: cancelled.userId,
      type: "order_cancelled",
      title: "Order Cancelled",
      message: `Order ${cancelled.orderNumber} has been cancelled and inventory restored.`,
      link: `/orders/${cancelled.id}`,
    });
  }

  await logAudit({
    actor: req.user,
    action: "ORDER_CANCEL",
    entityType: "Order",
    entityId: cancelled.id,
    metadata: { reason: cancelled.cancelReason },
  });

  res.status(200).json({ status: "success", data: formatOrder(cancelled) });
});

// ─── REFUND ORDER (Admin + Stripe Refund + Stock Restoration) ────────────────
exports.refundOrder = asyncHandler(async (req, res, next) => {
  const existing = await prisma.order.findUnique({
    where: { id: req.params.id },
    include: { orderItems: true },
  });
  if (!existing) return next(new ApiError(`No order for this id ${req.params.id}`, 404));
  if (!existing.isPaid) {
    return next(new ApiError("Only paid orders can be refunded", 400));
  }
  if (existing.status === "refunded") {
    return next(new ApiError("Order has already been refunded", 400));
  }

  if (existing.paymentMethodType === "card" && existing.paymentIntentId && process.env.STRIPE_SECRET) {
    await getStripe().refunds.create({ payment_intent: existing.paymentIntentId });
  }

  const refunded = await prisma.$transaction(async (tx) => {
    await restoreOrderStock(tx, existing.orderItems);
    return tx.order.update({
      where: { id: existing.id },
      data: {
        status: "refunded",
        refundedAt: new Date(),
      },
      include: {
        user: { select: { id: true, name: true, email: true, phone: true } },
        orderItems: { include: { product: { select: { id: true, title: true, imageCover: true } } } },
      },
    });
  });

  if (refunded.userId) {
    await notificationService.createAndBroadcastNotification({
      userId: refunded.userId,
      type: "order_refunded",
      title: "Order Refunded",
      message: `Order ${refunded.orderNumber} ($${refunded.totalOrderPrice.toFixed(2)}) has been refunded.`,
      link: `/orders/${refunded.id}`,
    });
  }

  await logAudit({
    actor: req.user,
    action: "ORDER_REFUND",
    entityType: "Order",
    entityId: refunded.id,
    metadata: { amount: refunded.totalOrderPrice },
  });

  res.status(200).json({ status: "success", data: formatOrder(refunded) });
});

// ─── MARK PAID / DELIVERED (Backward-compatible endpoints) ───────────────────
exports.updateOrderToPaid = asyncHandler(async (req, res, next) => {
  const existing = await prisma.order.findUnique({ where: { id: req.params.id } });
  if (!existing) return next(new ApiError(`No order for this id ${req.params.id}`, 404));

  const nextStatus = existing.status === "pending" ? "confirmed" : existing.status;
  const order = await prisma.order.update({
    where: { id: req.params.id },
    data: { isPaid: true, paidAt: new Date(), status: nextStatus },
    include: {
      user: { select: { id: true, name: true, email: true, phone: true } },
      orderItems: { include: { product: { select: { id: true, title: true, imageCover: true } } } },
    },
  });

  await logAudit({ actor: req.user, action: "ORDER_MARK_PAID", entityType: "Order", entityId: order.id });
  res.status(200).json({ status: "success", data: formatOrder(order) });
});

exports.updateOrderToDelivered = asyncHandler(async (req, res, next) => {
  const existing = await prisma.order.findUnique({ where: { id: req.params.id } });
  if (!existing) return next(new ApiError(`No order for this id ${req.params.id}`, 404));

  const order = await prisma.order.update({
    where: { id: req.params.id },
    data: { isDelivered: true, deliveredAt: new Date(), status: "delivered" },
    include: {
      user: { select: { id: true, name: true, email: true, phone: true } },
      orderItems: { include: { product: { select: { id: true, title: true, imageCover: true } } } },
    },
  });

  if (order.userId) {
    await notificationService.createAndBroadcastNotification({
      userId: order.userId,
      type: "order_delivered",
      title: "Order Delivered",
      message: `Your order ${order.orderNumber} has been marked as delivered.`,
      link: `/orders/${order.id}`,
    });
  }

  await logAudit({ actor: req.user, action: "ORDER_MARK_DELIVERED", entityType: "Order", entityId: order.id });
  res.status(200).json({ status: "success", data: formatOrder(order) });
});

// ─── STRIPE CHECKOUT SESSION (POST only, USD, dynamic FRONTEND_URL, postalCode) ─
exports.checkoutSession = asyncHandler(async (req, res, next) => {
  if (!process.env.STRIPE_SECRET || process.env.STRIPE_SECRET.includes("your_")) {
    return next(
      new ApiError(
        "Stripe checkout is not configured in this environment. Please use Cash on Delivery.",
        503
      )
    );
  }

  const cart = await prisma.cart.findUnique({
    where: { id: req.params.cartId },
    include: {
      coupon: true,
      cartItems: { include: { product: true, variant: true } },
    },
  });
  if (!cart || cart.userId !== req.user.id) {
    return next(new ApiError(`There is no such cart with id ${req.params.cartId}`, 404));
  }
  if (!cart.cartItems || cart.cartItems.length === 0) {
    return next(new ApiError("Your cart is empty", 400));
  }

  // Pre-verify stock before opening Stripe session
  for (const item of cart.cartItems) {
    const avail = item.variant ? item.variant.quantity : item.product?.quantity ?? 0;
    if (item.quantity > avail) {
      return next(
        new ApiError(`Insufficient stock for "${item.product?.title}" (${avail} left)`, 409)
      );
    }
  }

  const breakdown = await calculateOrderBreakdown(cart, req.user.id);
  const discountRatio =
    breakdown.subtotal > 0 ? breakdown.discountedSubtotal / breakdown.subtotal : 0;

  const line_items = breakdown.pricedItems.map(({ item, unitPrice }) => ({
    price_data: {
      currency: CURRENCY.toLowerCase(),
      unit_amount: Math.max(0, Math.round(unitPrice * discountRatio * 100)),
      product_data: {
        name: item.product?.title || "Product",
        description: [item.color, item.size, item.storage].filter(Boolean).join(" / ") || undefined,
      },
    },
    quantity: item.quantity,
  }));

  if (breakdown.shippingPrice > 0) {
    line_items.push({
      price_data: {
        currency: CURRENCY.toLowerCase(),
        unit_amount: Math.round(breakdown.shippingPrice * 100),
        product_data: { name: "Standard Shipping" },
      },
      quantity: 1,
    });
  }

  if (breakdown.taxPrice > 0) {
    line_items.push({
      price_data: {
        currency: CURRENCY.toLowerCase(),
        unit_amount: Math.round(breakdown.taxPrice * 100),
        product_data: { name: "Estimated Tax" },
      },
      quantity: 1,
    });
  }

  const frontendUrl = (process.env.FRONTEND_URL || "http://localhost:4200").replace(/\/$/, "");
  let session;
  try {
    session = await getStripe().checkout.sessions.create({
      line_items,
      mode: "payment",
      success_url: `${frontendUrl}/orders?stripe=true&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${frontendUrl}/cart`,
      customer_email: req.user.email,
      client_reference_id: req.params.cartId,
      metadata: {
        userId: req.user.id,
        details: req.body.shippingAddress?.details || "",
        phone: req.body.shippingAddress?.phone || "",
        city: req.body.shippingAddress?.city || "",
        postalCode: req.body.shippingAddress?.postalCode || "",
      },
    });
  } catch (err) {
    logger.error({ err: err.message }, "Stripe session creation failed");
    return next(
      new ApiError("Stripe checkout is unavailable right now. Please use Cash on Delivery.", 503)
    );
  }

  res.status(200).json({ status: "success", session });
});

// ─── STRIPE WEBHOOK (Strict Signature Verification + Awaited + Idempotent) ───
exports.webhookCheckout = asyncHandler(async (req, res) => {
  const sig = req.headers["stripe-signature"];
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!webhookSecret || webhookSecret === "whsec_replace_me" || !sig) {
    logger.warn("Rejected Stripe webhook: missing STRIPE_WEBHOOK_SECRET or stripe-signature header");
    return res.status(400).json({ status: "fail", message: "Webhook signature verification failed" });
  }

  let event;
  try {
    event = getStripe().webhooks.constructEvent(req.body, sig, webhookSecret);
  } catch (err) {
    logger.warn({ err: err.message }, "Invalid Stripe webhook signature");
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  try {
    if (event.type === "checkout.session.completed") {
      const session = event.data.object;
      const { order, deduplicated, lowStockProducts } = await executeAtomicOrder({
        cartId: session.client_reference_id,
        userId: session.metadata?.userId || null,
        shippingAddress: {
          details: session.metadata?.details || null,
          phone: session.metadata?.phone || null,
          city: session.metadata?.city || null,
          postalCode: session.metadata?.postalCode || null,
        },
        paymentMethodType: "card",
        isPaid: true,
        stripeSessionId: session.id,
        paymentIntentId: typeof session.payment_intent === "string" ? session.payment_intent : null,
      });

      if (!deduplicated && order) {
        await postOrderSideEffects(order, lowStockProducts);
      }
    } else if (event.type === "charge.refunded") {
      const charge = event.data.object;
      const pi = typeof charge.payment_intent === "string" ? charge.payment_intent : null;
      if (pi) {
        const order = await prisma.order.findFirst({
          where: { paymentIntentId: pi },
          include: { orderItems: true },
        });
        if (order && order.status !== "refunded") {
          await prisma.$transaction(async (tx) => {
            await restoreOrderStock(tx, order.orderItems);
            await tx.order.update({
              where: { id: order.id },
              data: { status: "refunded", refundedAt: new Date() },
            });
          });
        }
      }
    } else if (event.type === "payment_intent.payment_failed" || event.type === "checkout.session.expired") {
      logger.info({ eventType: event.type, id: event.id }, "Stripe payment failed or expired");
    }
  } catch (err) {
    logger.error({ err: err.message, eventType: event.type }, "Error handling Stripe webhook event");
    return res.status(500).json({ received: false, message: "Webhook handler error" });
  }

  return res.status(200).json({ received: true });
});

exports.executeAtomicOrder = executeAtomicOrder;
