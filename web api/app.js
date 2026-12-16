const path = require("path");
const fs = require("fs");
const os = require("os");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const compression = require("compression");
const cookieParser = require("cookie-parser");
const rateLimit = require("express-rate-limit");
const pinoHttp = require("pino-http");
const swaggerUi = require("swagger-ui-express");

const ApiError = require("./utils/apiError");
const globalError = require("./middlewares/errorMiddleware");
const mountRoutes = require("./routes");
const authService = require("./services/authService");
const { postOrderSideEffects } = require("./services/orderService");
const prisma = require("./config/prismaClient");
const { pingRedis } = require("./config/redis");
const logger = require("./utils/logger");
const { metricsMiddleware, register } = require("./utils/metrics");

// Well-Architected Modular Monolith Composition Root + Multi-Tenant Platform
const { createContainer } = require("./src/bootstrap");
const {
  bindPrismaClient,
  resolveTenantMiddleware,
} = require("./src/shared/platform/tenantMiddleware");
const {
  tenantRateLimiter,
  tenantMetricsMiddleware,
} = require("./src/shared/platform/tenantRateLimiter");

bindPrismaClient(prisma.raw);

const app = express();

// Trust reverse proxy headers when deployed behind Nginx / load balancer
app.set("trust proxy", 1);

// ─── Initialize Modular Monolith Container (Composition Root) ─────────────────
const container = createContainer({
  protect: authService.protect,
  postOrderNotifier: postOrderSideEffects,
});

// ─── Security Headers (Helmet) ────────────────────────────────────────────────
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);

// ─── Strict CORS Allowlist ────────────────────────────────────────────────────
const allowedOrigins = (
  process.env.ALLOWED_ORIGINS ||
  process.env.FRONTEND_URL ||
  "http://localhost:4200,http://127.0.0.1:4200,http://localhost:4000"
)
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

const corsOptions = {
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin) || allowedOrigins.includes("*")) {
      return callback(null, true);
    }
    return callback(new ApiError(`Origin ${origin} is not allowed by CORS`, 403));
  },
  credentials: true,
};
app.use(cors(corsOptions));
app.options("*", cors(corsOptions));

app.use(compression());
app.use(cookieParser());

// ─── Structured Request Logging & Prometheus Metrics ──────────────────────────
if (process.env.NODE_ENV !== "test") {
  app.use(
    pinoHttp({
      logger,
      autoLogging: {
        ignore: (req) => req.url === "/health" || req.url === "/metrics",
      },
    })
  );
}
app.use(metricsMiddleware);

// ─── Rate Limiting ────────────────────────────────────────────────────────────
const isTest = process.env.NODE_ENV === "test";
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_MAX, 10) || (process.env.NODE_ENV === "production" ? 300 : 2000),
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => isTest,
  message: { status: "fail", message: "Too many requests, please try again later." },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.AUTH_RATE_LIMIT_MAX, 10) || (process.env.NODE_ENV === "production" ? 20 : 200),
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => isTest,
  message: { status: "fail", message: "Too many authentication attempts, please wait 15 minutes." },
});

app.use("/api", globalLimiter);
app.use("/api/v1/auth/login", authLimiter);
app.use("/api/v1/auth/forgotPassword", authLimiter);
app.use("/api/v1/auth/verifyResetCode", authLimiter);
app.use("/api/v1/auth/resetPassword", authLimiter);

// ─── Unified Dual-Layer Stripe Webhooks (MUST precede express.json()) ─────────
// Handles BOTH Storefront Checkout/Refunds AND SaaS Subscription Billing via Event-ID Inbox
const rawStripeBody = express.raw({ type: "application/json", limit: "2mb" });
app.post("/webhook-checkout", rawStripeBody, container.webhooks.stripe);
app.post("/api/v1/webhooks/stripe", rawStripeBody, container.webhooks.stripe);

// ─── Bounded Body Parsers ─────────────────────────────────────────────────────
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

// ─── Static Media Serving ─────────────────────────────────────────────────────
const uploadsDir = path.join(__dirname, "uploads");
app.use(express.static(uploadsDir));
app.use("/uploads", express.static(uploadsDir));
if (process.env.VERCEL === "1") {
  const tmpUploadsDir = path.join(os.tmpdir(), "uploads");
  app.use(express.static(tmpUploadsDir));
  app.use("/uploads", express.static(tmpUploadsDir));
}

// ─── Operational Probes & Observability ───────────────────────────────────────
app.get("/health", (req, res) => {
  res.status(200).json({
    status: "ok",
    architecture: "modular-monolith-saas",
    uptime: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

app.get("/ready", async (req, res) => {
  try {
    await prisma.raw.$queryRaw`SELECT 1`;
    const redis = await pingRedis();
    const isDegraded = redis.enabled && redis.status === "down";
    res.status(isDegraded ? 503 : 200).json({
      status: isDegraded ? "degraded" : "ready",
      checks: {
        database: "up",
        redis: redis.status,
      },
    });
  } catch (err) {
    res.status(503).json({
      status: "not_ready",
      checks: { database: "down" },
    });
  }
});

app.get("/metrics", async (req, res, next) => {
  const metricsToken = process.env.METRICS_TOKEN;
  if (metricsToken && req.headers["x-metrics-token"] !== metricsToken) {
    return next(new ApiError("Unauthorized metrics access", 401));
  }
  res.setHeader("Content-Type", register.contentType);
  res.status(200).send(await register.metrics());
});

// ─── Live OpenAPI / Swagger UI (/api/docs) ────────────────────────────────────
if (process.env.NODE_ENV !== "production" || process.env.ENABLE_SWAGGER === "true") {
  const specPath = path.join(__dirname, "apidog_openapi_spec.json");
  if (fs.existsSync(specPath)) {
    try {
      const openApiSpec = JSON.parse(fs.readFileSync(specPath, "utf8"));
      app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(openApiSpec));
    } catch (err) {
      logger.warn({ err: err.message }, "Could not load Swagger OpenAPI spec");
    }
  }
}

// ─── Multi-Tenant Storefront Path Rewrite (/api/v1/s/:tenantSlug/*) ───────────
app.use((req, res, next) => {
  const match = req.url.match(/^\/api\/v1\/s\/([a-z0-9-]+)(\/.*|\?.*)?$/i);
  if (match) {
    req.headers["x-tenant-slug"] = match[1].toLowerCase();
    req.url = `/api/v1${match[2] || "/"}`;
  }
  next();
});

// ─── Tenant Context Resolution + Per-Tenant Metrics + Noisy-Neighbour Limiter ─
app.use("/api/v1", resolveTenantMiddleware, tenantMetricsMiddleware, tenantRateLimiter);

// ─── Mount SaaS Modular Monolith Module Routers ───────────────────────────────
app.use("/api/v1/tenants", container.routers.tenants);
app.use("/api/v1/billing", container.routers.billing);
app.use("/api/v1/organizations", container.routers.organizations);
app.use("/api/v1/commerce", container.routers.commerce);
app.use("/api/v1/governance", container.routers.governance);

// ─── Mount Core Commerce API Routes (Automatically Tenant-Scoped) ─────────────
mountRoutes(app);

// ─── 404 Not Found Handler ────────────────────────────────────────────────────
app.all("*", (req, res, next) => {
  next(new ApiError(`Can't find this route: ${req.originalUrl}`, 404));
});

app.use(globalError);

module.exports = app;
