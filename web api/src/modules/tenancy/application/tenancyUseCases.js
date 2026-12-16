const { DomainError } = require("../../../shared/kernel/domainError");
const {
  normalizeStoreSlug,
  assertQuota,
  assertFeatureEnabled,
  hasMinimumTenantRole,
} = require("../domain/tenantPolicy");

function toTenantSummaryDto(tenant) {
  if (!tenant) return null;
  const plan = tenant.subscription?.plan || null;
  return {
    id: tenant.id,
    name: tenant.name,
    slug: tenant.slug,
    tagline: tenant.tagline,
    description: tenant.description,
    logoUrl: tenant.logoUrl,
    primaryColor: tenant.primaryColor,
    currency: tenant.currency,
    customDomain: tenant.customDomain,
    isolationTier: tenant.isolationTier,
    status: tenant.status,
    plan: plan
      ? {
          code: plan.code,
          name: plan.name,
          priceMonthlyCents: plan.priceMonthlyCents,
          maxProducts: plan.maxProducts,
          maxStaff: plan.maxStaff,
          maxOrganizations: plan.maxOrganizations,
          maxOrdersPerMonth: plan.maxOrdersPerMonth,
          b2bEnabled: plan.b2bEnabled,
          customDomainEnabled: plan.customDomainEnabled,
          analyticsEnabled: plan.analyticsEnabled,
        }
      : null,
    subscriptionStatus: tenant.subscription?.status || "active",
    createdAt: tenant.createdAt,
  };
}

function createTenancyUseCases({ repo, tokenIssuer }) {
  return {
    async listPublicStores() {
      const tenants = await repo.findActiveTenants();
      return tenants.map(toTenantSummaryDto);
    },

    async getCurrentStore(tenantId) {
      const tenant = await repo.findTenantWithUsage(tenantId);
      if (!tenant) throw new DomainError("Store not found", 404, "TENANT_NOT_FOUND");
      return {
        ...toTenantSummaryDto(tenant),
        usage: tenant.usage,
      };
    },

    async listMyTenants(userId) {
      const memberships = await repo.findMembershipsByUser(userId);
      return memberships.map((m) => ({
        membershipId: m.id,
        role: m.role,
        tenant: toTenantSummaryDto(m.tenant),
      }));
    },

    async createStoreOnboarding({ userId, name, slug, tagline, description, primaryColor, currency, planCode }) {
      if (!name || String(name).trim().length < 2) {
        throw new DomainError("Store name must be at least 2 characters", 400, "INVALID_STORE_NAME");
      }
      const normalizedSlug = normalizeStoreSlug(slug || name);
      const existing = await repo.findBySlug(normalizedSlug);
      if (existing) {
        throw new DomainError(`Store slug "${normalizedSlug}" is already taken`, 409, "SLUG_TAKEN");
      }

      const plan = await repo.findPlanByCode(planCode || "free");
      if (!plan) {
        throw new DomainError("Selected subscription plan not found", 404, "PLAN_NOT_FOUND");
      }

      const created = await repo.createTenantWithDefaults({
        userId,
        name: String(name).trim(),
        slug: normalizedSlug,
        tagline: tagline ? String(tagline).trim() : `${String(name).trim()} Storefront`,
        description: description ? String(description).trim() : null,
        primaryColor: primaryColor || "#111827",
        currency: (currency || "USD").toUpperCase(),
        planId: plan.id,
      });

      const token = tokenIssuer ? tokenIssuer(userId, created.id, "owner") : null;
      return {
        tenant: toTenantSummaryDto(created),
        role: "owner",
        token,
      };
    },

    async switchTenant({ userId, targetSlug }) {
      const tenant = await repo.findBySlug(targetSlug);
      if (!tenant) throw new DomainError(`Store "${targetSlug}" not found`, 404, "TENANT_NOT_FOUND");

      let membership = await repo.findMembership(tenant.id, userId);
      if (!membership) {
        // Automatically register authenticated shopper as customer of the store they visit
        membership = await repo.upsertMembership(tenant.id, userId, "customer");
      }

      const token = tokenIssuer ? tokenIssuer(userId, tenant.id, membership.role) : null;
      return {
        tenant: toTenantSummaryDto(tenant),
        role: membership.role,
        token,
      };
    },

    async updateTenantSettings({ tenantId, actorRole, updates }) {
      if (!hasMinimumTenantRole(actorRole, ["owner", "admin"])) {
        throw new DomainError("Only store owners or admins can update store settings", 403, "FORBIDDEN");
      }
      const tenant = await repo.findTenantWithUsage(tenantId);
      if (!tenant) throw new DomainError("Store not found", 404, "TENANT_NOT_FOUND");

      if (updates.customDomain) {
        assertFeatureEnabled("customDomainEnabled", tenant.subscription?.plan);
      }

      const updated = await repo.updateTenant(tenantId, {
        ...(updates.name ? { name: String(updates.name).trim() } : {}),
        ...(updates.tagline !== undefined ? { tagline: updates.tagline } : {}),
        ...(updates.description !== undefined ? { description: updates.description } : {}),
        ...(updates.primaryColor ? { primaryColor: updates.primaryColor } : {}),
        ...(updates.logoUrl !== undefined ? { logoUrl: updates.logoUrl } : {}),
        ...(updates.customDomain !== undefined ? { customDomain: updates.customDomain || null } : {}),
        ...(updates.currency ? { currency: String(updates.currency).toUpperCase() } : {}),
      });
      return toTenantSummaryDto(updated);
    },

    async listStaffMembers(tenantId) {
      return repo.findTenantMembers(tenantId);
    },

    async inviteStaffMember({ tenantId, actorUserId, actorRole, email, role }) {
      if (!hasMinimumTenantRole(actorRole, ["owner", "admin"])) {
        throw new DomainError("Only store owners or admins can invite staff", 403, "FORBIDDEN");
      }
      const allowedRoles = ["admin", "manager", "staff"];
      if (!allowedRoles.includes(role)) {
        throw new DomainError("Role must be one of: admin, manager, staff", 400, "INVALID_ROLE");
      }

      const tenant = await repo.findTenantWithUsage(tenantId);
      assertQuota("staff", tenant.usage.staffCount, tenant.subscription?.plan);

      const user = await repo.findUserByEmail(String(email || "").trim().toLowerCase());
      if (!user) {
        throw new DomainError("No user account found with that email address", 404, "USER_NOT_FOUND");
      }

      return repo.upsertMembership(tenantId, user.id, role, actorUserId);
    },

    async checkQuota(tenantId, resource) {
      const tenant = await repo.findTenantWithUsage(tenantId);
      if (!tenant) throw new DomainError("Store not found", 404, "TENANT_NOT_FOUND");
      const countMap = {
        products: tenant.usage.productCount,
        staff: tenant.usage.staffCount,
        organizations: tenant.usage.organizationCount,
        ordersPerMonth: tenant.usage.ordersThisMonth,
      };
      return assertQuota(resource, countMap[resource] ?? 0, tenant.subscription?.plan);
    },

    async checkFeature(tenantId, featureKey) {
      const tenant = await repo.findTenantWithUsage(tenantId);
      if (!tenant) throw new DomainError("Store not found", 404, "TENANT_NOT_FOUND");
      assertFeatureEnabled(featureKey, tenant.subscription?.plan);
      return true;
    },

    async getMembership(tenantId, userId) {
      return repo.findMembership(tenantId, userId);
    },
  };
}

module.exports = { createTenancyUseCases, toTenantSummaryDto };
