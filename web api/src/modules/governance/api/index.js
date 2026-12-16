// Public API contract for the Governance module

function createGovernanceApi(useCases) {
  return {
    recordAudit: (input) => useCases.recordAudit(input),
    getTenantAuditSummary: (tenantId) => useCases.getTenantAuditSummary(tenantId),
  };
}

module.exports = { createGovernanceApi };
