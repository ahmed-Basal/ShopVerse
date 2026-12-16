// Public API contract for the Commerce module

function createCommerceApi(useCases) {
  return {
    reserveCartForStripeCheckout: (input) => useCases.reserveCartForStripeCheckout(input),
    bindSessionToReservations: (ids, sessionId) => useCases.bindSessionToReservations(ids, sessionId),
    releaseReservationsByIds: (tenantId, ids) => useCases.releaseReservationsByIds(tenantId, ids),
    releaseExpiredReservations: (tenantId) => useCases.releaseExpiredReservations(tenantId),
    handleUnifiedStripeWebhook: (input) => useCases.handleUnifiedStripeWebhook(input),
  };
}

module.exports = { createCommerceApi };
