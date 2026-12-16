const { DomainError } = require("../../../shared/kernel/domainError");
const { toCents, fromCents, multiplyCents } = require("../../../shared/kernel/money");

const RESERVATION_TTL_MINUTES = 15;

const ALLOWED_STATUS_TRANSITIONS = {
  pending: ["confirmed", "processing", "shipped", "delivered", "cancelled"],
  confirmed: ["processing", "shipped", "delivered", "cancelled"],
  processing: ["shipped", "delivered", "cancelled"],
  shipped: ["delivered"],
  delivered: ["refunded"],
  cancelled: [],
  refunded: [],
};

function assertValidTransition(currentStatus, nextStatus) {
  const allowed = ALLOWED_STATUS_TRANSITIONS[currentStatus] || [];
  if (!allowed.includes(nextStatus)) {
    throw new DomainError(
      `Invalid status transition from "${currentStatus}" to "${nextStatus}"`,
      400,
      "INVALID_ORDER_TRANSITION"
    );
  }
}

function getLiveUnitPrice(item) {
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
}

// Pure integer-cent breakdown calculation (eliminates floating-point penny drift)
function computeOrderBreakdownCents({
  cartItems,
  discountCents = 0,
  shippingFeeDollars = 10,
  freeShippingThresholdDollars = 100,
  taxRate = 0,
}) {
  let subtotalCents = 0;
  const pricedItems = cartItems.map((item) => {
    const unitPrice = getLiveUnitPrice(item);
    const lineCents = multiplyCents(unitPrice, item.quantity);
    subtotalCents += lineCents;
    return { item, unitPrice, unitPriceCents: toCents(unitPrice), lineCents };
  });

  const clampedDiscountCents = Math.min(subtotalCents, Math.max(0, Math.round(discountCents)));
  const discountedSubtotalCents = Math.max(0, subtotalCents - clampedDiscountCents);

  const thresholdCents = toCents(freeShippingThresholdDollars);
  const shippingCents =
    discountedSubtotalCents === 0 || discountedSubtotalCents >= thresholdCents
      ? 0
      : toCents(shippingFeeDollars);

  const taxCents = Math.round(discountedSubtotalCents * Number(taxRate || 0));
  const totalOrderCents = discountedSubtotalCents + shippingCents + taxCents;

  return {
    pricedItems,
    subtotalCents,
    discountCents: clampedDiscountCents,
    discountedSubtotalCents,
    shippingCents,
    taxCents,
    totalOrderCents,
    subtotal: fromCents(subtotalCents),
    discountAmount: fromCents(clampedDiscountCents),
    shippingPrice: fromCents(shippingCents),
    taxPrice: fromCents(taxCents),
    totalOrderPrice: fromCents(totalOrderCents),
  };
}

function getReservationExpiryDate(now = new Date()) {
  return new Date(now.getTime() + RESERVATION_TTL_MINUTES * 60 * 1000);
}

module.exports = {
  RESERVATION_TTL_MINUTES,
  ALLOWED_STATUS_TRANSITIONS,
  assertValidTransition,
  getLiveUnitPrice,
  computeOrderBreakdownCents,
  getReservationExpiryDate,
};
