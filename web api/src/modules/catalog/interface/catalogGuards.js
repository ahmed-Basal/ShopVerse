const asyncHandler = require("express-async-handler");

function createCatalogGuards(useCases) {
  return {
    enforceProductQuota: asyncHandler(async (req, res, next) => {
      await useCases.assertCanCreateProduct(req.tenantId, {
        price: req.body.price ?? 1,
        priceAfterDiscount: req.body.priceAfterDiscount,
        quantity: req.body.quantity ?? 0,
      });
      next();
    }),
  };
}

module.exports = { createCatalogGuards };
