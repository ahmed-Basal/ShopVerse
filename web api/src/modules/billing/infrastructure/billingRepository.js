const { rawPrisma } = require("../../../shared/platform/prisma");
const { invalidateTenantCache } = require("../../../shared/platform/tenantMiddleware");
const {
  isStripeConfigured,
  getStripe,
  buildIdempotencyKey,
} = require("../../../shared/platform/stripeClient");

function createBillingRepository() {
  return {
    async findActivePlans() {
      return rawPrisma.plan.findMany({
        where: { isActive: true },
        orderBy: { priceMonthlyCents: "asc" },
      });
    },

    async findPlanByCode(code) {
      return rawPrisma.plan.findUnique({ where: { code: String(code || "").toLowerCase() } });
    },

    async findTenantBillingOverview(tenantId) {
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

    async setTenantStripeCustomer(tenantId, stripeCustomerId) {
      const updated = await rawPrisma.tenant.update({
        where: { id: tenantId },
        data: { stripeCustomerId },
      });
      invalidateTenantCache(updated.id, updated.slug);
      return updated;
    },

    async upsertSubscription({
      tenantId,
      planId,
      stripeCustomerId,
      stripeSubscriptionId,
      status,
      billingInterval,
      currentPeriodStart,
      currentPeriodEnd,
      cancelAtPeriodEnd,
      gracePeriodEndsAt,
    }) {
      const plan = await rawPrisma.plan.findUnique({ where: { id: planId } });
      const isolationTier = plan?.code === "enterprise" ? "bridge" : "pool";

      const sub = await rawPrisma.subscription.upsert({
        where: { tenantId },
        update: {
          planId,
          ...(stripeCustomerId !== undefined ? { stripeCustomerId } : {}),
          ...(stripeSubscriptionId !== undefined ? { stripeSubscriptionId } : {}),
          ...(status !== undefined ? { status } : {}),
          ...(billingInterval !== undefined ? { billingInterval } : {}),
          ...(currentPeriodStart !== undefined ? { currentPeriodStart } : {}),
          ...(currentPeriodEnd !== undefined ? { currentPeriodEnd } : {}),
          ...(cancelAtPeriodEnd !== undefined ? { cancelAtPeriodEnd } : {}),
          ...(gracePeriodEndsAt !== undefined ? { gracePeriodEndsAt } : {}),
        },
        create: {
          tenantId,
          planId,
          stripeCustomerId: stripeCustomerId || null,
          stripeSubscriptionId: stripeSubscriptionId || null,
          status: status || "active",
          billingInterval: billingInterval || "monthly",
          currentPeriodStart: currentPeriodStart || new Date(),
          currentPeriodEnd:
            currentPeriodEnd || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          cancelAtPeriodEnd: Boolean(cancelAtPeriodEnd),
          gracePeriodEndsAt: gracePeriodEndsAt || null,
        },
        include: { plan: true },
      });

      const tenant = await rawPrisma.tenant.update({
        where: { id: tenantId },
        data: { isolationTier },
      });
      invalidateTenantCache(tenant.id, tenant.slug);
      return sub;
    },

    async syncStripeSubscription(tenantId, updates) {
      const clean = Object.fromEntries(
        Object.entries(updates).filter(([, v]) => v !== undefined)
      );
      const sub = await rawPrisma.subscription.update({
        where: { tenantId },
        data: clean,
        include: { plan: true },
      });
      const tenant = await rawPrisma.tenant.findUnique({ where: { id: tenantId } });
      if (tenant) invalidateTenantCache(tenant.id, tenant.slug);
      return sub;
    },

    async markCancelAtPeriodEnd(tenantId, value) {
      const sub = await rawPrisma.subscription.update({
        where: { tenantId },
        data: { cancelAtPeriodEnd: value },
        include: { plan: true },
      });
      const tenant = await rawPrisma.tenant.findUnique({ where: { id: tenantId } });
      if (tenant) invalidateTenantCache(tenant.id, tenant.slug);
      return sub;
    },

    async findTenantIdByStripeSubOrCustomer(stripeSubscriptionId, stripeCustomerId) {
      if (stripeSubscriptionId) {
        const bySub = await rawPrisma.subscription.findUnique({
          where: { stripeSubscriptionId },
          select: { tenantId: true },
        });
        if (bySub) return bySub.tenantId;
      }
      if (stripeCustomerId) {
        const byCust = await rawPrisma.tenant.findUnique({
          where: { stripeCustomerId },
          select: { id: true },
        });
        if (byCust) return byCust.id;
      }
      return null;
    },
  };
}

function createStripeBillingGateway() {
  return {
    isConfigured: isStripeConfigured,

    async createCustomer({ email, name, tenantId, tenantSlug }) {
      const stripe = getStripe();
      const customer = await stripe.customers.create(
        {
          email,
          name,
          metadata: { tenantId, tenantSlug },
        },
        { idempotencyKey: buildIdempotencyKey("stripe_customer", tenantId) }
      );
      return customer.id;
    },

    async createSubscriptionCheckoutSession({
      tenantId,
      tenantSlug,
      customerId,
      plan,
      interval,
      amountCents,
      frontendUrl,
    }) {
      const stripe = getStripe();
      const base = (frontendUrl || "http://localhost:4200").replace(/\/$/, "");
      const configuredPriceId =
        interval === "yearly" ? plan.stripePriceIdYearly : plan.stripePriceIdMonthly;

      const lineItem = configuredPriceId
        ? { price: configuredPriceId, quantity: 1 }
        : {
            price_data: {
              currency: "usd",
              unit_amount: amountCents,
              recurring: { interval: interval === "yearly" ? "year" : "month" },
              product_data: {
                name: `ShopVerse SaaS — ${plan.name}`,
                description: plan.description,
              },
            },
            quantity: 1,
          };

      return stripe.checkout.sessions.create(
        {
          mode: "subscription",
          customer: customerId,
          line_items: [lineItem],
          success_url: `${base}/dashboard/billing?upgraded=true&session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${base}/dashboard/billing?canceled=true`,
          metadata: {
            tenantId,
            tenantSlug,
            planCode: plan.code,
            billingInterval: interval,
          },
          subscription_data: {
            metadata: {
              tenantId,
              tenantSlug,
              planCode: plan.code,
              billingInterval: interval,
            },
          },
        },
        {
          idempotencyKey: buildIdempotencyKey(
            "sub_checkout",
            tenantId,
            `${plan.code}_${interval}_${Math.floor(Date.now() / 60000)}`
          ),
        }
      );
    },

    async createBillingPortalSession({ customerId, returnUrl }) {
      const stripe = getStripe();
      return stripe.billingPortal.sessions.create({
        customer: customerId,
        return_url: returnUrl,
      });
    },

    async cancelAtPeriodEnd(stripeSubscriptionId) {
      const stripe = getStripe();
      return stripe.subscriptions.update(stripeSubscriptionId, {
        cancel_at_period_end: true,
      });
    },
  };
}

module.exports = { createBillingRepository, createStripeBillingGateway };
