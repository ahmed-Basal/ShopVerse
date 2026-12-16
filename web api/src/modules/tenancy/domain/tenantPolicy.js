const { DomainError, QuotaExceededError } = require("../../../shared/kernel/domainError");

const TENANT_ROLE_RANK = {
  customer: 1,
  staff: 2,
  manager: 3,
  admin: 4,
  owner: 5,
};

const RESERVED_SLUGS = new Set([
  "api",
  "admin",
  "dashboard",
  "login",
  "register",
  "home",
  "products",
  "cart",
  "orders",
  "billing",
  "organizations",
  "onboarding",
  "s",
  "health",
  "ready",
  "metrics",
]);

function normalizeStoreSlug(raw) {
  const slug = String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);

  if (slug.length < 3) {
    throw new DomainError("Store slug must be at least 3 alphanumeric characters", 400, "INVALID_SLUG");
  }
  if (RESERVED_SLUGS.has(slug)) {
    throw new DomainError(`Store slug "${slug}" is reserved`, 400, "RESERVED_SLUG");
  }
  return slug;
}

function hasMinimumTenantRole(actualRole, requiredRoles) {
  if (!actualRole) return false;
  if (Array.isArray(requiredRoles)) {
    return requiredRoles.includes(actualRole);
  }
  return (TENANT_ROLE_RANK[actualRole] || 0) >= (TENANT_ROLE_RANK[requiredRoles] || 99);
}

function assertQuota(resource, currentCount, plan) {
  const planCode = plan?.code || "free";
  const limitMap = {
    products: plan?.maxProducts ?? 25,
    staff: plan?.maxStaff ?? 2,
    organizations: plan?.maxOrganizations ?? 1,
    ordersPerMonth: plan?.maxOrdersPerMonth ?? 100,
  };
  const limit = limitMap[resource];
  if (typeof limit === "number" && currentCount >= limit) {
    throw new QuotaExceededError(resource, limit, planCode);
  }
  return { resource, current: currentCount, limit, remaining: Math.max(0, limit - currentCount) };
}

function assertFeatureEnabled(featureKey, plan) {
  const planCode = plan?.code || "free";
  const enabled = Boolean(plan && plan[featureKey]);
  if (!enabled) {
    throw new DomainError(
      `Feature "${featureKey}" requires an upgraded plan (current plan: "${planCode}").`,
      403,
      "FEATURE_NOT_IN_PLAN",
      { featureKey, planCode }
    );
  }
}

module.exports = {
  TENANT_ROLE_RANK,
  normalizeStoreSlug,
  hasMinimumTenantRole,
  assertQuota,
  assertFeatureEnabled,
};
