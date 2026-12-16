const { tenantPrisma, rawPrisma, withTenantRls } = require("../src/shared/platform/prisma");

// Export tenant-scoped Prisma client as default so every existing service & route
// automatically enforces tenant isolation via AsyncLocalStorage TenantContext.
tenantPrisma.raw = rawPrisma;
tenantPrisma.withTenantRls = withTenantRls;

module.exports = tenantPrisma;
