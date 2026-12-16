class DomainError extends Error {
  constructor(message, statusCode = 400, code = "DOMAIN_ERROR", details = null) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.status = `${statusCode}`.startsWith("4") ? "fail" : "error";
    this.code = code;
    this.details = details;
    this.isOperational = true;
  }
}

class QuotaExceededError extends DomainError {
  constructor(resource, limit, planCode) {
    super(
      `Plan limit reached for ${resource} (max ${limit} on "${planCode}" plan). Upgrade your subscription to add more.`,
      403,
      "QUOTA_EXCEEDED",
      { resource, limit, planCode }
    );
  }
}

class TenantIsolationError extends DomainError {
  constructor(message = "Cross-tenant access denied") {
    super(message, 403, "TENANT_ISOLATION_VIOLATION");
  }
}

module.exports = {
  DomainError,
  QuotaExceededError,
  TenantIsolationError,
};
