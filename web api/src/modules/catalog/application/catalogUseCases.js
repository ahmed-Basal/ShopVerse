const { validateProductPricing } = require("../domain/catalogPolicy");

function createCatalogUseCases({ repo, tenancyApi }) {
  return {
    async assertCanCreateProduct(tenantId, productInput) {
      validateProductPricing(productInput);
      if (tenancyApi) {
        return tenancyApi.checkQuota(tenantId, "products");
      }
      return null;
    },

    async getCatalogStats(tenantId) {
      return repo.getStats(tenantId);
    },
  };
}

module.exports = { createCatalogUseCases };
