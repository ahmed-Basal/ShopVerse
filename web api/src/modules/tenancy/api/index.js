// Public API contract for the Tenancy module (the ONLY entry point other modules may import)

function createTenancyApi(useCases) {
  return {
    checkQuota: (tenantId, resource) => useCases.checkQuota(tenantId, resource),
    checkFeature: (tenantId, featureKey) => useCases.checkFeature(tenantId, featureKey),
    getCurrentStore: (tenantId) => useCases.getCurrentStore(tenantId),
    getMembership: (tenantId, userId) => useCases.getMembership(tenantId, userId),
  };
}

module.exports = { createTenancyApi };
