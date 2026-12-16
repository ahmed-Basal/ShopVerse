const { AsyncLocalStorage } = require("async_hooks");

const tenantStorage = new AsyncLocalStorage();

// Exact list of Prisma model names that belong to a single tenant
const TENANT_SCOPED_MODELS = new Set([
  "TenantMembership",
  "Subscription",
  "Organization",
  "OrganizationMember",
  "Category",
  "SubCategory",
  "Brand",
  "Product",
  "ProductVariant",
  "Review",
  "Coupon",
  "CouponRedemption",
  "Cart",
  "CartItem",
  "InventoryReservation",
  "Order",
  "OrderItem",
  "WishlistItem",
  "ApiKey",
  "Notification",
  "AuditLog",
]);

function runWithTenant(context, fn) {
  return tenantStorage.run(context, fn);
}

function getTenantContext() {
  return tenantStorage.getStore() || null;
}

function getCurrentTenantId() {
  const ctx = tenantStorage.getStore();
  return ctx ? ctx.tenantId : null;
}

function requireTenantId() {
  const tenantId = getCurrentTenantId();
  if (!tenantId) {
    const err = new Error("Tenant context is required for this operation");
    err.statusCode = 400;
    err.code = "TENANT_CONTEXT_MISSING";
    throw err;
  }
  return tenantId;
}

function isTenantScopedModel(modelName) {
  return Boolean(modelName && TENANT_SCOPED_MODELS.has(modelName));
}

module.exports = {
  TENANT_SCOPED_MODELS,
  runWithTenant,
  getTenantContext,
  getCurrentTenantId,
  requireTenantId,
  isTenantScopedModel,
};
