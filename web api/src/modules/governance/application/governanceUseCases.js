const { redactAuditMetadata } = require("../domain/auditPolicy");

function createGovernanceUseCases({ repo }) {
  return {
    async recordAudit({ tenantId, actor, action, entityType, entityId, metadata }) {
      return repo.insertAuditLog({
        tenantId,
        actorId: actor?.id || null,
        actorEmail: actor?.email || null,
        action,
        entityType,
        entityId: entityId || null,
        metadata: redactAuditMetadata(metadata),
      });
    },

    async getTenantAuditSummary(tenantId) {
      return repo.getRecentSummary(tenantId);
    },
  };
}

module.exports = { createGovernanceUseCases };
