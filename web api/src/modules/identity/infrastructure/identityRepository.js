const { rawPrisma } = require("../../../shared/platform/prisma");

function createIdentityRepository() {
  return {
    async findMembership(tenantId, userId) {
      return rawPrisma.tenantMembership.findUnique({
        where: { tenantId_userId: { tenantId, userId } },
      });
    },

    async countUserMemberships(userId) {
      return rawPrisma.tenantMembership.count({ where: { userId } });
    },
  };
}

module.exports = { createIdentityRepository };
