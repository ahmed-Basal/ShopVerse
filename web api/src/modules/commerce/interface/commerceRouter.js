const express = require("express");
const asyncHandler = require("express-async-handler");

function createStripeWebhookHandler(useCases) {
  return asyncHandler(async (req, res) => {
    const signatureHeader = req.headers["stripe-signature"];
    try {
      const result = await useCases.handleUnifiedStripeWebhook({
        rawBody: req.body,
        signatureHeader,
      });
      return res.status(200).json(result);
    } catch (err) {
      const status = err.statusCode || 400;
      return res.status(status).json({
        status: status >= 500 ? "error" : "fail",
        received: false,
        message: err.message,
      });
    }
  });
}

function createCommerceRouter(useCases, { protect }) {
  const router = express.Router();

  // Store admin / maintenance endpoint to release expired inventory reservations
  router.post(
    "/reservations/release-expired",
    protect,
    asyncHandler(async (req, res) => {
      const released = await useCases.releaseExpiredReservations(req.tenantId);
      res.status(200).json({ status: "success", released });
    })
  );

  return router;
}

module.exports = { createStripeWebhookHandler, createCommerceRouter };
