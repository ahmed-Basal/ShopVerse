const { assertStoreAccess } = require("../domain/identityPolicy");

function createIdentityUseCases({ repo }) {
  return {
    async resolveTenantRoleForUser(tenantId, user) {
      const membership = await repo.findMembership(tenantId, user.id);
      return membership ? membership.role : null;
    },

    async assertStoreAdminAccess(tenantId, user) {
      const membership = await repo.findMembership(tenantId, user.id);
      // Enforce strict tenant isolation: if user owns/manages another tenant, they MUST have a membership in THIS tenant
      const hasAnyMemberships = await repo.countUserMemberships(user.id);
      if (hasAnyMemberships > 0 && !membership) {
        return assertStoreAccess(user, { role: "customer" });
      }
      return assertStoreAccess(user, membership);
    },
  };
}

module.exports = { createIdentityUseCases };
