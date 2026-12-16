const rateLimit = require("express-rate-limit");
const client = require("prom-client");

const tenantRequestsTotal = new client.Counter({
  name: "shopverse_tenant_http_requests_total",
  help: "Total HTTP requests partitioned by tenant slug and plan tier",
  labelNames: ["tenant_slug", "plan_code", "method", "status_code"],
});

function tenantMetricsMiddleware(req, res, next) {
  res.on("finish", () => {
    const tenantSlug = req.tenantSlug || "unknown";
    const planCode = req.tenant?.subscription?.plan?.code || "free";
    tenantRequestsTotal.inc({
      tenant_slug: tenantSlug,
      plan_code: planCode,
      method: req.method,
      status_code: String(res.statusCode),
    });
  });
  next();
}

const isTest = process.env.NODE_ENV === "test";

// Per-tenant noisy-neighbour rate limiter: buckets are isolated per (tenantId + client IP)
const tenantRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: (req) => {
    const rps = req.tenant?.subscription?.plan?.rateLimitRps || 20;
    const multiplier = process.env.NODE_ENV === "production" ? 1 : 10;
    return rps * 60 * multiplier;
  },
  keyGenerator: (req) => `${req.tenantId || "global"}:${req.ip || "local"}`,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => isTest,
  message: {
    status: "fail",
    code: "TENANT_RATE_LIMIT_EXCEEDED",
    message: "Tenant rate limit exceeded. Please slow down or upgrade your plan.",
  },
});

module.exports = {
  tenantRateLimiter,
  tenantMetricsMiddleware,
  tenantRequestsTotal,
};
