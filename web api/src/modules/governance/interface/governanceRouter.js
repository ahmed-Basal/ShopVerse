const express = require("express");
const asyncHandler = require("express-async-handler");

function createGovernanceRouter(useCases, { protect, requireStoreAdmin }) {
  const router = express.Router();

  router.get(
    "/summary",
    protect,
    requireStoreAdmin,
    asyncHandler(async (req, res) => {
      const summary = await useCases.getTenantAuditSummary(req.tenantId);
      res.status(200).json({ status: "success", data: summary });
    })
  );

  return router;
}

module.exports = { createGovernanceRouter };
