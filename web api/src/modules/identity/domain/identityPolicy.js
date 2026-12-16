const { DomainError } = require("../../../shared/kernel/domainError");

const STORE_ADMIN_ROLES = new Set(["owner", "admin", "manager"]);

function assertStoreAccess(user, membership) {
  if (!user || !user.active) {
    throw new DomainError("Account is inactive or unauthenticated", 401, "UNAUTHENTICATED");
  }
  const hasTenantAdmin = membership && STORE_ADMIN_ROLES.has(membership.role);
  const isPlatformAdmin = user.role === "admin" || user.role === "manager";
  // If user is a member of another tenant only, do NOT grant admin access on foreign tenant
  if (membership && !hasTenantAdmin) {
    throw new DomainError("You do not have administrative permissions for this store", 403, "FORBIDDEN");
  }
  if (!membership && !isPlatformAdmin) {
    throw new DomainError("You do not have administrative permissions for this store", 403, "FORBIDDEN");
  }
  return membership ? membership.role : user.role;
}

module.exports = {
  STORE_ADMIN_ROLES,
  assertStoreAccess,
};
