const { DomainError } = require("../../../shared/kernel/domainError");
const { fromCents, toCents } = require("../../../shared/kernel/money");
const {
  normalizeOrgSlug,
  evaluateB2bOrderBudget,
  assertCanApprove,
} = require("../domain/orgPolicy");

function toOrgDto(org) {
  if (!org) return null;
  const remainingCents = Math.max(0, org.monthlyBudgetCents - org.spentThisMonthCents);
  return {
    id: org.id,
    tenantId: org.tenantId,
    name: org.name,
    slug: org.slug,
    taxId: org.taxId,
    billingEmail: org.billingEmail,
    monthlyBudgetCents: org.monthlyBudgetCents,
    monthlyBudget: fromCents(org.monthlyBudgetCents),
    spentThisMonthCents: org.spentThisMonthCents,
    spentThisMonth: fromCents(org.spentThisMonthCents),
    remainingBudgetCents: remainingCents,
    remainingBudget: fromCents(remainingCents),
    approvalThresholdCents: org.approvalThresholdCents,
    approvalThreshold: fromCents(org.approvalThresholdCents),
    isActive: org.isActive,
    membersCount: org._count?.members ?? org.members?.length ?? 0,
    ordersCount: org._count?.orders ?? 0,
    members: org.members
      ? org.members.map((m) => ({
          id: m.id,
          userId: m.userId,
          role: m.role,
          spendingLimitCents: m.spendingLimitCents,
          spendingLimit: m.spendingLimitCents !== null ? fromCents(m.spendingLimitCents) : null,
          user: m.user || null,
        }))
      : undefined,
    createdAt: org.createdAt,
  };
}

function createOrgUseCases({ repo, tenancyApi }) {
  return {
    async listTenantOrganizations(tenantId) {
      const orgs = await repo.findAllByTenant(tenantId);
      return orgs.map(toOrgDto);
    },

    async listMyOrganizations(tenantId, userId) {
      const orgs = await repo.findByUser(tenantId, userId);
      return orgs.map(toOrgDto);
    },

    async getOrganizationDetails(tenantId, orgId) {
      const org = await repo.findByIdWithDetails(tenantId, orgId);
      if (!org) throw new DomainError("B2B Organization not found", 404, "ORG_NOT_FOUND");
      return {
        organization: toOrgDto(org),
        orders: org.orders || [],
      };
    },

    async createOrganization({
      tenantId,
      creatorUserId,
      name,
      slug,
      taxId,
      billingEmail,
      monthlyBudget,
      approvalThreshold,
    }) {
      // Enforce SaaS plan B2B entitlement & maxOrganizations quota via Tenancy public API
      if (tenancyApi) {
        await tenancyApi.checkFeature(tenantId, "b2bEnabled");
        await tenancyApi.checkQuota(tenantId, "organizations");
      }

      if (!name || String(name).trim().length < 2) {
        throw new DomainError("Organization name must be at least 2 characters", 400, "INVALID_ORG_NAME");
      }

      const normalizedSlug = normalizeOrgSlug(slug || name);
      const existing = await repo.findBySlug(tenantId, normalizedSlug);
      if (existing) {
        throw new DomainError(`Organization "${normalizedSlug}" already exists in this store`, 409, "ORG_EXISTS");
      }

      const created = await repo.createWithOwner({
        tenantId,
        creatorUserId,
        name: String(name).trim(),
        slug: normalizedSlug,
        taxId: taxId || null,
        billingEmail: billingEmail || null,
        monthlyBudgetCents: monthlyBudget !== undefined ? toCents(monthlyBudget) : 1000000,
        approvalThresholdCents: approvalThreshold !== undefined ? toCents(approvalThreshold) : 100000,
      });

      return toOrgDto(created);
    },

    async addMember({ tenantId, orgId, actorUserId, actorIsStoreAdmin, email, role, spendingLimit }) {
      const actorMember = await repo.findMember(tenantId, orgId, actorUserId);
      if (!actorIsStoreAdmin && (!actorMember || actorMember.role !== "org_owner")) {
        throw new DomainError("Only organization owners or store admins can add members", 403, "ORG_FORBIDDEN");
      }

      const validRoles = ["org_owner", "approver", "buyer"];
      if (!validRoles.includes(role)) {
        throw new DomainError("Org role must be one of: org_owner, approver, buyer", 400, "INVALID_ORG_ROLE");
      }

      const targetUser = await repo.findUserByEmail(String(email || "").trim().toLowerCase());
      if (!targetUser) {
        throw new DomainError("User with that email was not found", 404, "USER_NOT_FOUND");
      }

      return repo.upsertMember({
        tenantId,
        organizationId: orgId,
        userId: targetUser.id,
        role,
        spendingLimitCents: spendingLimit !== undefined && spendingLimit !== null ? toCents(spendingLimit) : null,
      });
    },

    async updateBudget({ tenantId, orgId, actorUserId, actorIsStoreAdmin, monthlyBudget, approvalThreshold }) {
      const actorMember = await repo.findMember(tenantId, orgId, actorUserId);
      if (!actorIsStoreAdmin && (!actorMember || actorMember.role !== "org_owner")) {
        throw new DomainError("Only organization owners or store admins can update budgets", 403, "ORG_FORBIDDEN");
      }

      const updated = await repo.updateBudget(tenantId, orgId, {
        ...(monthlyBudget !== undefined ? { monthlyBudgetCents: toCents(monthlyBudget) } : {}),
        ...(approvalThreshold !== undefined ? { approvalThresholdCents: toCents(approvalThreshold) } : {}),
      });
      return toOrgDto(updated);
    },

    async validateOrderForOrganization({ tenantId, organizationId, userId, orderTotalCents }) {
      const org = await repo.findById(tenantId, organizationId);
      const member = await repo.findMember(tenantId, organizationId, userId);
      return evaluateB2bOrderBudget({ organization: org, member, orderTotalCents });
    },

    async recordSpend(tenantId, organizationId, amountCents) {
      return repo.incrementSpend(tenantId, organizationId, amountCents);
    },

    async releaseSpend(tenantId, organizationId, amountCents) {
      return repo.decrementSpend(tenantId, organizationId, amountCents);
    },

    async decideOrderApproval({ tenantId, orgId, orderId, actorUserId, actorIsStoreAdmin, decision }) {
      if (!["approved", "rejected"].includes(decision)) {
        throw new DomainError("Decision must be 'approved' or 'rejected'", 400, "INVALID_DECISION");
      }

      const actorMember = await repo.findMember(tenantId, orgId, actorUserId);
      if (!actorIsStoreAdmin) {
        assertCanApprove(actorMember);
      }

      return repo.applyOrderApprovalDecision({
        tenantId,
        organizationId: orgId,
        orderId,
        approverId: actorUserId,
        decision,
      });
    },
  };
}

module.exports = { createOrgUseCases };
