const { rawPrisma } = require("../../../shared/platform/prisma");

function createGovernanceRepository() {
  return {
    async insertAuditLog(data) {
      return rawPrisma.auditLog.create({ data });
    },

    async getRecentSummary(tenantId) {
      const [total, latest] = await Promise.all([
        rawPrisma.auditLog.count({ where: { tenantId } }),
        rawPrisma.auditLog.findMany({
          where: { tenantId },
          orderBy: { createdAt: "desc" },
          take: 10,
        }),
      ]);
      return { total, latest };
    },
  };
}

module.exports = { createGovernanceRepository };
