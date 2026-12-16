const express = require("express");
const asyncHandler = require("express-async-handler");

function createOrgRouter(useCases, { protect, requireStoreAdmin }) {
  const router = express.Router();

  // Store Admin: list all B2B organizations in current tenant
  router.get(
    "/",
    protect,
    requireStoreAdmin,
    asyncHandler(async (req, res) => {
      const orgs = await useCases.listTenantOrganizations(req.tenantId);
      res.status(200).json({ status: "success", results: orgs.length, data: orgs });
    })
  );

  // Authenticated Buyer/Member: list B2B organizations I belong to in current tenant
  router.get(
    "/mine",
    protect,
    asyncHandler(async (req, res) => {
      const orgs = await useCases.listMyOrganizations(req.tenantId, req.user.id);
      res.status(200).json({ status: "success", results: orgs.length, data: orgs });
    })
  );

  // Authenticated: create a B2B organization workspace inside current tenant
  router.post(
    "/",
    protect,
    asyncHandler(async (req, res) => {
      const org = await useCases.createOrganization({
        tenantId: req.tenantId,
        creatorUserId: req.user.id,
        name: req.body.name,
        slug: req.body.slug,
        taxId: req.body.taxId,
        billingEmail: req.body.billingEmail,
        monthlyBudget: req.body.monthlyBudget,
        approvalThreshold: req.body.approvalThreshold,
      });
      res.status(201).json({ status: "success", data: org });
    })
  );

  // Authenticated: inspect organization details, members, and B2B orders
  router.get(
    "/:orgId",
    protect,
    asyncHandler(async (req, res) => {
      const details = await useCases.getOrganizationDetails(req.tenantId, req.params.orgId);
      res.status(200).json({ status: "success", data: details });
    })
  );

  // Add member to B2B organization
  router.post(
    "/:orgId/members",
    protect,
    asyncHandler(async (req, res) => {
      const actorIsStoreAdmin = ["admin", "manager"].includes(req.user.role) || ["owner", "admin"].includes(req.tenantRole);
      const member = await useCases.addMember({
        tenantId: req.tenantId,
        orgId: req.params.orgId,
        actorUserId: req.user.id,
        actorIsStoreAdmin,
        email: req.body.email,
        role: req.body.role || "buyer",
        spendingLimit: req.body.spendingLimit,
      });
      res.status(201).json({ status: "success", data: member });
    })
  );

  // Update monthly budget & approval threshold
  router.patch(
    "/:orgId/budget",
    protect,
    asyncHandler(async (req, res) => {
      const actorIsStoreAdmin = ["admin", "manager"].includes(req.user.role) || ["owner", "admin"].includes(req.tenantRole);
      const updated = await useCases.updateBudget({
        tenantId: req.tenantId,
        orgId: req.params.orgId,
        actorUserId: req.user.id,
        actorIsStoreAdmin,
        monthlyBudget: req.body.monthlyBudget,
        approvalThreshold: req.body.approvalThreshold,
      });
      res.status(200).json({ status: "success", data: updated });
    })
  );

  // Approve or reject a pending B2B order
  router.post(
    "/:orgId/orders/:orderId/decision",
    protect,
    asyncHandler(async (req, res) => {
      const actorIsStoreAdmin = ["admin", "manager"].includes(req.user.role) || ["owner", "admin"].includes(req.tenantRole);
      const updatedOrder = await useCases.decideOrderApproval({
        tenantId: req.tenantId,
        orgId: req.params.orgId,
        orderId: req.params.orderId,
        actorUserId: req.user.id,
        actorIsStoreAdmin,
        decision: req.body.decision,
      });
      res.status(200).json({ status: "success", data: updatedOrder });
    })
  );

  return router;
}

module.exports = { createOrgRouter };
