const asyncHandler = require("express-async-handler");

function createIdentityMiddlewares(useCases) {
  return {
    requireStoreAdmin: asyncHandler(async (req, res, next) => {
      const role = await useCases.assertStoreAdminAccess(req.tenantId, req.user);
      req.tenantRole = role;
      next();
    }),
  };
}

module.exports = { createIdentityMiddlewares };
