const { rawPrisma } = require("../../../shared/platform/prisma");

function createCatalogRepository() {
  return {
    async getStats(tenantId) {
      const [products, categories, brands, lowStock] = await Promise.all([
        rawPrisma.product.count({ where: { tenantId } }),
        rawPrisma.category.count({ where: { tenantId } }),
        rawPrisma.brand.count({ where: { tenantId } }),
        rawPrisma.product.count({ where: { tenantId, quantity: { lte: 5 } } }),
      ]);
      return { products, categories, brands, lowStock };
    },
  };
}

module.exports = { createCatalogRepository };
