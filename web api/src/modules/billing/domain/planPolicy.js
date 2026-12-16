const { DomainError } = require("../../../shared/kernel/domainError");

const GRACE_PERIOD_DAYS = 7;

function mapStripeSubStatus(stripeStatus) {
  switch (stripeStatus) {
    case "trialing":
      return "trialing";
    case "active":
      return "active";
    case "past_due":
    case "unpaid":
      return "past_due";
    case "canceled":
      return "canceled";
    default:
      return "incomplete";
  }
}

function computeGracePeriodEnd(fromDate = new Date()) {
  return new Date(fromDate.getTime() + GRACE_PERIOD_DAYS * 24 * 60 * 60 * 1000);
}

function assertValidBillingInterval(interval) {
  const normalized = String(interval || "monthly").toLowerCase();
  if (normalized !== "monthly" && normalized !== "yearly") {
    throw new DomainError("Billing interval must be 'monthly' or 'yearly'", 400, "INVALID_INTERVAL");
  }
  return normalized;
}

function selectPlanPriceCents(plan, interval) {
  return interval === "yearly" ? plan.priceYearlyCents : plan.priceMonthlyCents;
}

module.exports = {
  GRACE_PERIOD_DAYS,
  mapStripeSubStatus,
  computeGracePeriodEnd,
  assertValidBillingInterval,
  selectPlanPriceCents,
};
