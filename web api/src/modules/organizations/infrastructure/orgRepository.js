const { rawPrisma } = require("../../../shared/platform/prisma");
const { DomainError } = require("../../../shared/kernel/domainError");

function createOrgRepository() {
  return {
    async findAllByTenant(tenantId) {
      return rawPrisma.organization.findMany({
        where: { tenantId },
        include: {
          members: { include: { user: { select: { id: true, name: true, email: true } } } },
          _count: { select: { members: true, orders: true } },
        },
        orderBy: { createdAt: "desc" },
      });
    },

    async findByUser(tenantId, userId) {
      return rawPrisma.organization.findMany({
        where: {
          tenantId,
          members: { some: { userId } },
        },
        include: {
          members: { include: { user: { select: { id: true, name: true, email: true } } } },
          _count: { select: { members: true, orders: true } },
        },
        orderBy: { createdAt: "desc" },
      });
    },

    async findById(tenantId, id) {
      return rawPrisma.organization.findFirst({ where: { id, tenantId } });
    },

    async findByIdWithDetails(tenantId, id) {
      return rawPrisma.organization.findFirst({
        where: { id, tenantId },
        include: {
          members: { include: { user: { select: { id: true, name: true, email: true } } } },
          orders: {
            where: { tenantId },
            orderBy: { createdAt: "desc" },
            take: 30,
            include: {
              user: { select: { id: true, name: true, email: true } },
              orderItems: true,
            },
          },
          _count: { select: { members: true, orders: true } },
        },
      });
    },

    async findBySlug(tenantId, slug) {
      return rawPrisma.organization.findUnique({
        where: { tenantId_slug: { tenantId, slug } },
      });
    },

    async createWithOwner({
      tenantId,
      creatorUserId,
      name,
      slug,
      taxId,
      billingEmail,
      monthlyBudgetCents,
      approvalThresholdCents,
    }) {
      return rawPrisma.organization.create({
        data: {
          tenantId,
          name,
          slug,
          taxId,
          billingEmail,
          monthlyBudgetCents,
          approvalThresholdCents,
          members: {
            create: {
              tenantId,
              userId: creatorUserId,
              role: "org_owner",
            },
          },
        },
        include: {
          members: { include: { user: { select: { id: true, name: true, email: true } } } },
          _count: { select: { members: true, orders: true } },
        },
      });
    },

    async findMember(tenantId, organizationId, userId) {
      return rawPrisma.organizationMember.findFirst({
        where: { tenantId, organizationId, userId },
      });
    },

    async upsertMember({ tenantId, organizationId, userId, role, spendingLimitCents }) {
      return rawPrisma.organizationMember.upsert({
        where: { organizationId_userId: { organizationId, userId } },
        update: { role, spendingLimitCents },
        create: { tenantId, organizationId, userId, role, spendingLimitCents },
        include: { user: { select: { id: true, name: true, email: true } } },
      });
    },

    async updateBudget(tenantId, organizationId, data) {
      const existing = await rawPrisma.organization.findFirst({
        where: { id: organizationId, tenantId },
      });
      if (!existing) throw new DomainError("Organization not found in this tenant", 404, "ORG_NOT_FOUND");

      return rawPrisma.organization.update({
        where: { id: organizationId },
        data,
        include: {
          members: { include: { user: { select: { id: true, name: true, email: true } } } },
          _count: { select: { members: true, orders: true } },
        },
      });
    },

    async incrementSpend(tenantId, organizationId, amountCents) {
      return rawPrisma.organization.updateMany({
        where: { id: organizationId, tenantId },
        data: { spentThisMonthCents: { increment: amountCents } },
      });
    },

    async decrementSpend(tenantId, organizationId, amountCents) {
      const org = await rawPrisma.organization.findFirst({ where: { id: organizationId, tenantId } });
      if (!org) return;
      const nextSpent = Math.max(0, org.spentThisMonthCents - amountCents);
      await rawPrisma.organization.update({
        where: { id: organizationId },
        data: { spentThisMonthCents: nextSpent },
      });
    },

    async applyOrderApprovalDecision({ tenantId, organizationId, orderId, approverId, decision }) {
      return rawPrisma.$transaction(async (tx) => {
        const order = await tx.order.findFirst({
          where: { id: orderId, tenantId, organizationId },
          include: { orderItems: true },
        });
        if (!order) throw new DomainError("Organization order not found", 404, "ORDER_NOT_FOUND");
        if (order.approvalStatus !== "pending_approval") {
          throw new DomainError(
            `Order approval status is already "${order.approvalStatus}"`,
            400,
            "ORDER_ALREADY_DECIDED"
          );
        }

        if (decision === "approved") {
          return tx.order.update({
            where: { id: order.id },
            data: {
              approvalStatus: "approved",
              approvedById: approverId,
              approvedAt: new Date(),
              status: "confirmed",
            },
          });
        }

        // Rejected: restore stock & release org monthly spend atomically
        for (const item of order.orderItems) {
          if (item.variantId) {
            await tx.productVariant.updateMany({
              where: { id: item.variantId, tenantId },
              data: { quantity: { increment: item.quantity } },
            });
          }
          if (item.productId) {
            await tx.product.updateMany({
              where: { id: item.productId, tenantId },
              data: {
                quantity: { increment: item.quantity },
                sold: { decrement: item.quantity },
              },
            });
          }
        }

        const org = await tx.organization.findFirst({ where: { id: organizationId, tenantId } });
        if (org) {
          const releaseCents = order.totalOrderCents || Math.round(order.totalOrderPrice * 100);
          await tx.organization.update({
            where: { id: organizationId },
            data: { spentThisMonthCents: Math.max(0, org.spentThisMonthCents - releaseCents) },
          });
        }

        return tx.order.update({
          where: { id: order.id },
          data: {
            approvalStatus: "rejected",
            approvedById: approverId,
            approvedAt: new Date(),
            status: "cancelled",
            cancelledAt: new Date(),
            cancelReason: "Rejected by organization approver",
          },
        });
      });
    },

    async findUserByEmail(email) {
      return rawPrisma.user.findUnique({ where: { email } });
    },
  };
}

module.exports = { createOrgRepository };
