// Public API contract for the B2B Organizations module

function createOrganizationsApi(useCases) {
  return {
    validateOrderForOrganization: (input) => useCases.validateOrderForOrganization(input),
    recordSpend: (tenantId, organizationId, amountCents) =>
      useCases.recordSpend(tenantId, organizationId, amountCents),
    releaseSpend: (tenantId, organizationId, amountCents) =>
      useCases.releaseSpend(tenantId, organizationId, amountCents),
  };
}

module.exports = { createOrganizationsApi };
