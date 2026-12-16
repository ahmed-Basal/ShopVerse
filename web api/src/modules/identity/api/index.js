// Public API contract for the Identity module

function createIdentityApi(useCases) {
  return {
    resolveTenantRoleForUser: (tenantId, user) => useCases.resolveTenantRoleForUser(tenantId, user),
    assertStoreAdminAccess: (tenantId, user) => useCases.assertStoreAdminAccess(tenantId, user),
  };
}

module.exports = { createIdentityApi };
