const { rawPrisma } = require("../../../shared/platform/prisma");
const { invalidateTenantCache } = require("../../../shared/platform/tenantMiddleware");

function createTenantRepository() {
  return {
    async findActiveTenants() {
      return rawPrisma.tenant.findMany({
        where: { status: "active" },
        include: { subscription: { include: { plan: true } } },
        orderBy: { createdAt: "asc" },
      });
    },

    async findBySlug(slug) {
      return rawPrisma.tenant.findUnique({
        where: { slug: String(slug).toLowerCase() },
        include: { subscription: { include: { plan: true } } },
      });
    },

    async findPlanByCode(code) {
      return rawPrisma.plan.findUnique({ where: { code: String(code).toLowerCase() } });
    },

    async findTenantWithUsage(tenantId) {
      const tenant = await rawPrisma.tenant.findUnique({
        where: { id: tenantId },
        include: { subscription: { include: { plan: true } } },
      });
      if (!tenant) return null;

      const startOfMonth = new Date();
      startOfMonth.setDate(1);
      startOfMonth.setHours(0, 0, 0, 0);

      const [productCount, staffCount, organizationCount, ordersThisMonth] = await Promise.all([
        rawPrisma.product.count({ where: { tenantId } }),
        rawPrisma.tenantMembership.count({
          where: { tenantId, role: { in: ["owner", "admin", "manager", "staff"] } },
        }),
        rawPrisma.organization.count({ where: { tenantId } }),
        rawPrisma.order.count({ where: { tenantId, createdAt: { gte: startOfMonth } } }),
      ]);

      return {
        ...tenant,
        usage: { productCount, staffCount, organizationCount, ordersThisMonth },
      };
    },

    async createTenantWithDefaults({
      userId,
      name,
      slug,
      tagline,
      description,
      primaryColor,
      currency,
      planId,
    }) {
      const now = new Date();
      const periodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

      return rawPrisma.$transaction(async (tx) => {
        const tenant = await tx.tenant.create({
          data: {
            name,
            slug,
            tagline,
            description,
            primaryColor,
            currency,
            isolationTier: "pool",
            status: "active",
            subscription: {
              create: {
                planId,
                status: "active",
                billingInterval: "monthly",
                currentPeriodStart: now,
                currentPeriodEnd: periodEnd,
              },
            },
            memberships: {
              create: {
                userId,
                role: "owner",
              },
            },
          },
          include: { subscription: { include: { plan: true } } },
        });

        // Seed starter category and brand so the new store is immediately usable
        await tx.category.create({
          data: { tenantId: tenant.id, name: "Featured Collection", slug: "featured-collection" },
        });
        await tx.brand.create({
          data: { tenantId: tenant.id, name, slug },
        });

        return tenant;
      });
    },

    async updateTenant(tenantId, data) {
      const updated = await rawPrisma.tenant.update({
        where: { id: tenantId },
        data,
        include: { subscription: { include: { plan: true } } },
      });
      invalidateTenantCache(updated.id, updated.slug);
      return updated;
    },

    async findMembershipsByUser(userId) {
      return rawPrisma.tenantMembership.findMany({
        where: { userId },
        include: { tenant: { include: { subscription: { include: { plan: true } } } } },
        orderBy: { createdAt: "asc" },
      });
    },

    async findMembership(tenantId, userId) {
      return rawPrisma.tenantMembership.findUnique({
        where: { tenantId_userId: { tenantId, userId } },
      });
    },

    async upsertMembership(tenantId, userId, role, invitedById = null) {
      return rawPrisma.tenantMembership.upsert({
        where: { tenantId_userId: { tenantId, userId } },
        update: { role },
        create: { tenantId, userId, role, invitedById },
        include: {
          user: { select: { id: true, name: true, email: true, role: true } },
        },
      });
    },

    async findTenantMembers(tenantId) {
      return rawPrisma.tenantMembership.findMany({
        where: { tenantId },
        include: {
          user: { select: { id: true, name: true, email: true, role: true, active: true } },
        },
        orderBy: { createdAt: "asc" },
      });
    },

    async findUserByEmail(email) {
      return rawPrisma.user.findUnique({ where: { email } });
    },
  };
}

module.exports = { createTenantRepository };
