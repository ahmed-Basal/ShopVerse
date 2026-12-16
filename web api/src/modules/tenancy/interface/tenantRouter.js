const express = require("express");
const asyncHandler = require("express-async-handler");

function createTenantRouter(useCases, { protect }) {
  const router = express.Router();

  // Public: list active storefronts in the SaaS directory
  router.get(
    "/public",
    asyncHandler(async (req, res) => {
      const stores = await useCases.listPublicStores();
      res.status(200).json({ status: "success", results: stores.length, data: stores });
    })
  );

  // Public: inspect currently resolved storefront + plan & quota usage
  router.get(
    "/current",
    asyncHandler(async (req, res) => {
      const store = await useCases.getCurrentStore(req.tenantId);
      res.status(200).json({ status: "success", data: store });
    })
  );

  // Authenticated: list workspaces/stores user belongs to
  router.get(
    "/mine",
    protect,
    asyncHandler(async (req, res) => {
      const memberships = await useCases.listMyTenants(req.user.id);
      res.status(200).json({ status: "success", results: memberships.length, data: memberships });
    })
  );

  // Authenticated: SaaS Storefront Onboarding (create a new isolated merchant tenant)
  router.post(
    "/",
    protect,
    asyncHandler(async (req, res) => {
      const result = await useCases.createStoreOnboarding({
        userId: req.user.id,
        name: req.body.name,
        slug: req.body.slug,
        tagline: req.body.tagline,
        description: req.body.description,
        primaryColor: req.body.primaryColor,
        currency: req.body.currency,
        planCode: req.body.planCode,
      });
      res.status(201).json({ status: "success", data: result.tenant, role: result.role, token: result.token });
    })
  );

  // Authenticated: switch active tenant context & receive verified JWT carrying tid claim
  router.post(
    "/switch",
    protect,
    asyncHandler(async (req, res) => {
      const result = await useCases.switchTenant({
        userId: req.user.id,
        targetSlug: req.body.slug || req.body.tenantSlug,
      });
      res.status(200).json({ status: "success", data: result.tenant, role: result.role, token: result.token });
    })
  );

  // Authenticated (Owner/Admin): update store branding & settings
  router.patch(
    "/current",
    protect,
    asyncHandler(async (req, res) => {
      const membership = await useCases.getMembership(req.tenantId, req.user.id);
      const effectiveRole = membership?.role || (req.user.role === "admin" ? "owner" : null);
      const updated = await useCases.updateTenantSettings({
        tenantId: req.tenantId,
        actorRole: effectiveRole,
        updates: req.body,
      });
      res.status(200).json({ status: "success", data: updated });
    })
  );

  // Authenticated: list tenant members
  router.get(
    "/current/members",
    protect,
    asyncHandler(async (req, res) => {
      const members = await useCases.listStaffMembers(req.tenantId);
      res.status(200).json({ status: "success", results: members.length, data: members });
    })
  );

  // Authenticated (Owner/Admin): invite staff member (enforces plan maxStaff quota)
  router.post(
    "/current/members",
    protect,
    asyncHandler(async (req, res) => {
      const membership = await useCases.getMembership(req.tenantId, req.user.id);
      const effectiveRole = membership?.role || (req.user.role === "admin" ? "owner" : null);
      const member = await useCases.inviteStaffMember({
        tenantId: req.tenantId,
        actorUserId: req.user.id,
        actorRole: effectiveRole,
        email: req.body.email,
        role: req.body.role || "staff",
      });
      res.status(201).json({ status: "success", data: member });
    })
  );

  return router;
}

module.exports = { createTenantRouter };
