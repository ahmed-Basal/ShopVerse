const express = require("express");
const asyncHandler = require("express-async-handler");

function createBillingRouter(useCases, { protect, requireStoreAdmin }) {
  const router = express.Router();

  // Public: list SaaS subscription plans & feature matrix
  router.get(
    "/plans",
    asyncHandler(async (req, res) => {
      const plans = await useCases.listPlans();
      res.status(200).json({ status: "success", results: plans.length, data: plans });
    })
  );

  // Authenticated Store Admin/Owner: view current subscription, quotas, and usage
  router.get(
    "/summary",
    protect,
    requireStoreAdmin,
    asyncHandler(async (req, res) => {
      const summary = await useCases.getBillingSummary(req.tenantId);
      res.status(200).json({ status: "success", data: summary });
    })
  );

  // Authenticated Store Admin/Owner: create Stripe Subscription Checkout (or sandbox switch)
  router.post(
    "/checkout",
    protect,
    requireStoreAdmin,
    asyncHandler(async (req, res) => {
      const frontendUrl = process.env.FRONTEND_URL || "http://localhost:4200";
      const result = await useCases.createSubscriptionCheckout({
        tenantId: req.tenantId,
        userEmail: req.user.email,
        planCode: req.body.planCode,
        interval: req.body.interval || "monthly",
        frontendUrl,
      });
      res.status(200).json({ status: "success", data: result });
    })
  );

  // Authenticated Store Admin/Owner: open Stripe Customer Billing Portal
  router.post(
    "/portal",
    protect,
    requireStoreAdmin,
    asyncHandler(async (req, res) => {
      const frontendUrl = process.env.FRONTEND_URL || "http://localhost:4200";
      const result = await useCases.createPortalSession({
        tenantId: req.tenantId,
        frontendUrl,
      });
      res.status(200).json({ status: "success", data: result });
    })
  );

  // Authenticated Store Admin/Owner: cancel subscription at end of billing period
  router.post(
    "/cancel",
    protect,
    requireStoreAdmin,
    asyncHandler(async (req, res) => {
      const updated = await useCases.cancelSubscription({ tenantId: req.tenantId });
      res.status(200).json({ status: "success", data: updated });
    })
  );

  return router;
}

module.exports = { createBillingRouter };
