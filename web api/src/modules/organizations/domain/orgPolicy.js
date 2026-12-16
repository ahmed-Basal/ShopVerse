const { DomainError } = require("../../../shared/kernel/domainError");
const { fromCents } = require("../../../shared/kernel/money");

function normalizeOrgSlug(raw) {
  const slug = String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);

  if (slug.length < 2) {
    throw new DomainError("Organization slug must be at least 2 characters", 400, "INVALID_ORG_SLUG");
  }
  return slug;
}

function evaluateB2bOrderBudget({ organization, member, orderTotalCents }) {
  if (!organization || !organization.isActive) {
    throw new DomainError("B2B Organization is inactive or not found", 404, "ORG_NOT_FOUND");
  }
  if (!member) {
    throw new DomainError("You are not a member of this B2B organization", 403, "ORG_FORBIDDEN");
  }

  const remainingBudget = organization.monthlyBudgetCents - organization.spentThisMonthCents;
  if (orderTotalCents > remainingBudget) {
    throw new DomainError(
      `Order total ($${fromCents(orderTotalCents).toFixed(2)}) exceeds organization remaining monthly budget ($${fromCents(Math.max(0, remainingBudget)).toFixed(2)})`,
      400,
      "ORG_BUDGET_EXCEEDED",
      { orderTotalCents, remainingBudget }
    );
  }

  const exceedsMemberLimit =
    typeof member.spendingLimitCents === "number" && orderTotalCents > member.spendingLimitCents;
  const exceedsOrgThreshold = orderTotalCents > organization.approvalThresholdCents;
  const isSelfApprover = member.role === "org_owner" || member.role === "approver";

  const needsApproval = (exceedsOrgThreshold || exceedsMemberLimit) && !isSelfApprover;

  return {
    approvalStatus: needsApproval ? "pending_approval" : "approved",
    needsApproval,
  };
}

function assertCanApprove(member) {
  if (!member || (member.role !== "org_owner" && member.role !== "approver")) {
    throw new DomainError("Only organization owners or approvers can approve/reject orders", 403, "ORG_APPROVAL_FORBIDDEN");
  }
}

module.exports = {
  normalizeOrgSlug,
  evaluateB2bOrderBudget,
  assertCanApprove,
};
