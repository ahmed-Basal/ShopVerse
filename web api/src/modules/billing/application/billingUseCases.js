const { DomainError } = require("../../../shared/kernel/domainError");
const { fromCents } = require("../../../shared/kernel/money");
const {
  mapStripeSubStatus,
  computeGracePeriodEnd,
  assertValidBillingInterval,
  selectPlanPriceCents,
} = require("../domain/planPolicy");

function toPlanDto(plan) {
  return {
    id: plan.id,
    code: plan.code,
    name: plan.name,
    description: plan.description,
    priceMonthlyCents: plan.priceMonthlyCents,
    priceMonthly: fromCents(plan.priceMonthlyCents),
    priceYearlyCents: plan.priceYearlyCents,
    priceYearly: fromCents(plan.priceYearlyCents),
    quotas: {
      maxProducts: plan.maxProducts,
      maxStaff: plan.maxStaff,
      maxOrganizations: plan.maxOrganizations,
      maxOrdersPerMonth: plan.maxOrdersPerMonth,
    },
    entitlements: {
      customDomainEnabled: plan.customDomainEnabled,
      b2bEnabled: plan.b2bEnabled,
      analyticsEnabled: plan.analyticsEnabled,
      rateLimitRps: plan.rateLimitRps,
    },
    features: Array.isArray(plan.features) ? plan.features : [],
  };
}

function createBillingUseCases({ repo, stripeGateway }) {
  return {
    async listPlans() {
      const plans = await repo.findActivePlans();
      return plans.map(toPlanDto);
    },

    async getBillingSummary(tenantId) {
      const data = await repo.findTenantBillingOverview(tenantId);
      if (!data) throw new DomainError("Tenant not found", 404, "TENANT_NOT_FOUND");

      const plan = data.subscription?.plan || null;
      return {
        tenant: {
          id: data.id,
          name: data.name,
          slug: data.slug,
          isolationTier: data.isolationTier,
          stripeCustomerId: data.stripeCustomerId,
        },
        subscription: data.subscription
          ? {
              id: data.subscription.id,
              status: data.subscription.status,
              billingInterval: data.subscription.billingInterval,
              stripeSubscriptionId: data.subscription.stripeSubscriptionId,
              currentPeriodStart: data.subscription.currentPeriodStart,
              currentPeriodEnd: data.subscription.currentPeriodEnd,
              cancelAtPeriodEnd: data.subscription.cancelAtPeriodEnd,
              gracePeriodEndsAt: data.subscription.gracePeriodEndsAt,
            }
          : null,
        plan: plan ? toPlanDto(plan) : null,
        usage: data.usage,
        stripeConfigured: stripeGateway.isConfigured(),
      };
    },

    async createSubscriptionCheckout({ tenantId, userEmail, planCode, interval, frontendUrl }) {
      const normalizedInterval = assertValidBillingInterval(interval);
      const plan = await repo.findPlanByCode(planCode);
      if (!plan) throw new DomainError(`Plan "${planCode}" not found`, 404, "PLAN_NOT_FOUND");

      const tenant = await repo.findTenantBillingOverview(tenantId);
      if (!tenant) throw new DomainError("Tenant not found", 404, "TENANT_NOT_FOUND");

      const amountCents = selectPlanPriceCents(plan, normalizedInterval);

      // Free plan downgrade doesn't require Stripe checkout
      if (amountCents === 0) {
        const updated = await repo.upsertSubscription({
          tenantId,
          planId: plan.id,
          status: "active",
          billingInterval: normalizedInterval,
          cancelAtPeriodEnd: false,
          gracePeriodEndsAt: null,
        });
        return {
          mode: "direct",
          upgraded: true,
          subscription: updated,
          plan: toPlanDto(plan),
        };
      }

      // Real Stripe Subscription Checkout when STRIPE_SECRET is configured
      if (stripeGateway.isConfigured()) {
        let customerId = tenant.stripeCustomerId;
        if (!customerId) {
          customerId = await stripeGateway.createCustomer({
            email: userEmail,
            name: tenant.name,
            tenantId: tenant.id,
            tenantSlug: tenant.slug,
          });
          await repo.setTenantStripeCustomer(tenantId, customerId);
        }

        const session = await stripeGateway.createSubscriptionCheckoutSession({
          tenantId: tenant.id,
          tenantSlug: tenant.slug,
          customerId,
          plan,
          interval: normalizedInterval,
          amountCents,
          frontendUrl,
        });

        return {
          mode: "stripe",
          url: session.url,
          sessionId: session.id,
          plan: toPlanDto(plan),
        };
      }

      // In local development / test without live Stripe keys, allow clean sandbox upgrade
      if (process.env.NODE_ENV === "production") {
        throw new DomainError(
          "Stripe Billing is not configured in production environment.",
          503,
          "STRIPE_NOT_CONFIGURED"
        );
      }

      const now = new Date();
      const periodDays = normalizedInterval === "yearly" ? 365 : 30;
      const updated = await repo.upsertSubscription({
        tenantId,
        planId: plan.id,
        status: "active",
        billingInterval: normalizedInterval,
        currentPeriodStart: now,
        currentPeriodEnd: new Date(now.getTime() + periodDays * 24 * 60 * 60 * 1000),
        cancelAtPeriodEnd: false,
        gracePeriodEndsAt: null,
      });

      return {
        mode: "sandbox",
        upgraded: true,
        subscription: updated,
        plan: toPlanDto(plan),
      };
    },

    async createPortalSession({ tenantId, frontendUrl }) {
      const tenant = await repo.findTenantBillingOverview(tenantId);
      if (!tenant) throw new DomainError("Tenant not found", 404, "TENANT_NOT_FOUND");

      if (!stripeGateway.isConfigured() || !tenant.stripeCustomerId) {
        return {
          mode: "sandbox",
          url: `${frontendUrl.replace(/\/$/, "")}/dashboard/billing`,
          message: "Stripe Billing Portal requires an active Stripe customer in Stripe mode.",
        };
      }

      const portal = await stripeGateway.createBillingPortalSession({
        customerId: tenant.stripeCustomerId,
        returnUrl: `${frontendUrl.replace(/\/$/, "")}/dashboard/billing`,
      });
      return { mode: "stripe", url: portal.url };
    },

    async cancelSubscription({ tenantId }) {
      const tenant = await repo.findTenantBillingOverview(tenantId);
      if (!tenant?.subscription) {
        throw new DomainError("No active subscription found", 404, "SUBSCRIPTION_NOT_FOUND");
      }

      if (stripeGateway.isConfigured() && tenant.subscription.stripeSubscriptionId) {
        await stripeGateway.cancelAtPeriodEnd(tenant.subscription.stripeSubscriptionId);
      }

      const updated = await repo.markCancelAtPeriodEnd(tenantId, true);
      return updated;
    },

    async handleBillingWebhookEvent(event) {
      const obj = event.data?.object || {};
      const tenantId = obj.metadata?.tenantId || null;

      if (event.type === "checkout.session.completed" && obj.mode === "subscription") {
        const planCode = obj.metadata?.planCode || "pro";
        const interval = obj.metadata?.billingInterval || "monthly";
        const plan = await repo.findPlanByCode(planCode);
        if (!tenantId || !plan) return { handled: false };

        await repo.upsertSubscription({
          tenantId,
          planId: plan.id,
          stripeCustomerId: typeof obj.customer === "string" ? obj.customer : null,
          stripeSubscriptionId: typeof obj.subscription === "string" ? obj.subscription : null,
          status: "active",
          billingInterval: interval,
          cancelAtPeriodEnd: false,
          gracePeriodEndsAt: null,
        });
        return { handled: true, action: "subscription_activated", tenantId, planCode };
      }

      if (
        event.type === "customer.subscription.created" ||
        event.type === "customer.subscription.updated"
      ) {
        const subId = obj.id;
        const resolvedTenantId = tenantId || (await repo.findTenantIdByStripeSubOrCustomer(subId, obj.customer));
        if (!resolvedTenantId) return { handled: false };

        const planCode = obj.metadata?.planCode;
        const plan = planCode ? await repo.findPlanByCode(planCode) : null;
        const status = mapStripeSubStatus(obj.status);

        await repo.syncStripeSubscription(resolvedTenantId, {
          ...(plan ? { planId: plan.id } : {}),
          stripeSubscriptionId: subId,
          stripeCustomerId: typeof obj.customer === "string" ? obj.customer : undefined,
          status,
          currentPeriodStart: obj.current_period_start
            ? new Date(obj.current_period_start * 1000)
            : undefined,
          currentPeriodEnd: obj.current_period_end
            ? new Date(obj.current_period_end * 1000)
            : undefined,
          cancelAtPeriodEnd: Boolean(obj.cancel_at_period_end),
          gracePeriodEndsAt: status === "past_due" ? computeGracePeriodEnd() : null,
        });
        return { handled: true, action: "subscription_synced", tenantId: resolvedTenantId, status };
      }

      if (event.type === "customer.subscription.deleted") {
        const resolvedTenantId =
          tenantId || (await repo.findTenantIdByStripeSubOrCustomer(obj.id, obj.customer));
        if (!resolvedTenantId) return { handled: false };

        const freePlan = await repo.findPlanByCode("free");
        if (freePlan) {
          await repo.upsertSubscription({
            tenantId: resolvedTenantId,
            planId: freePlan.id,
            status: "canceled",
            cancelAtPeriodEnd: false,
            gracePeriodEndsAt: null,
          });
        }
        return { handled: true, action: "subscription_downgraded_to_free", tenantId: resolvedTenantId };
      }

      if (event.type === "invoice.payment_failed") {
        const resolvedTenantId =
          tenantId || (await repo.findTenantIdByStripeSubOrCustomer(obj.subscription, obj.customer));
        if (!resolvedTenantId) return { handled: false };

        await repo.syncStripeSubscription(resolvedTenantId, {
          status: "past_due",
          gracePeriodEndsAt: computeGracePeriodEnd(),
        });
        return { handled: true, action: "subscription_past_due", tenantId: resolvedTenantId };
      }

      if (event.type === "invoice.paid") {
        const resolvedTenantId =
          tenantId || (await repo.findTenantIdByStripeSubOrCustomer(obj.subscription, obj.customer));
        if (!resolvedTenantId) return { handled: false };

        await repo.syncStripeSubscription(resolvedTenantId, {
          status: "active",
          gracePeriodEndsAt: null,
        });
        return { handled: true, action: "invoice_paid_reactivated", tenantId: resolvedTenantId };
      }

      return { handled: false };
    },
  };
}

module.exports = { createBillingUseCases };
