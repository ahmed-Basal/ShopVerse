// Public API contract for the Catalog module

function createCatalogApi(useCases) {
  return {
    getCatalogStats: (tenantId) => useCases.getCatalogStats(tenantId),
    assertCanCreateProduct: (tenantId, input) => useCases.assertCanCreateProduct(tenantId, input),
  };
}

module.exports = { createCatalogApi };
