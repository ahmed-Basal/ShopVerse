// Public API contract for the Billing module

function createBillingApi(useCases) {
  return {
    handleBillingWebhookEvent: (event) => useCases.handleBillingWebhookEvent(event),
    getBillingSummary: (tenantId) => useCases.getBillingSummary(tenantId),
    listPlans: () => useCases.listPlans(),
  };
}

module.exports = { createBillingApi };
