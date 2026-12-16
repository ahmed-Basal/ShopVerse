const jwt = require("jsonwebtoken");
const { runWithTenant } = require("../kernel/tenantContext");

const DEFAULT_TENANT_SLUG = process.env.DEFAULT_TENANT_SLUG || "shopverse";
let boundPrisma = null;

function bindPrismaClient(rawPrisma) {
  boundPrisma = rawPrisma;
}

// Simple short-TTL in-memory cache for tenant metadata (keyed by slug or id)
const tenantCache = new Map();
const CACHE_TTL_MS = 15 * 1000;

function getCached(key) {
  const entry = tenantCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    tenantCache.delete(key);
    return null;
  }
  return entry.value;
}

function setCached(tenant) {
  if (!tenant) return;
  const expiresAt = Date.now() + CACHE_TTL_MS;
  tenantCache.set(`id:${tenant.id}`, { value: tenant, expiresAt });
  tenantCache.set(`slug:${tenant.slug}`, { value: tenant, expiresAt });
}

function invalidateTenantCache(tenantId, slug) {
  if (tenantId) tenantCache.delete(`id:${tenantId}`);
  if (slug) tenantCache.delete(`slug:${slug}`);
}

async function fetchTenantById(id) {
  const cached = getCached(`id:${id}`);
  if (cached) return cached;
  const tenant = await boundPrisma.tenant.findUnique({
    where: { id },
    include: { subscription: { include: { plan: true } } },
  });
  if (tenant) setCached(tenant);
  return tenant;
}

async function fetchTenantBySlug(slug) {
  const normalized = String(slug || "").trim().toLowerCase();
  if (!normalized) return null;
  const cached = getCached(`slug:${normalized}`);
  if (cached) return cached;
  const tenant = await boundPrisma.tenant.findUnique({
    where: { slug: normalized },
    include: { subscription: { include: { plan: true } } },
  });
  if (tenant) setCached(tenant);
  return tenant;
}

function extractJwtTenantId(req) {
  try {
    const auth = req.headers.authorization;
    if (!auth || !auth.startsWith("Bearer ")) return null;
    const token = auth.split(" ")[1];
    const secret = process.env.JWT_SECRET_KEY || process.env.JWT_SECRET;
    if (!secret || !token) return null;
    const decoded = jwt.verify(token, secret);
    return decoded.tid || null;
  } catch {
    return null;
  }
}

async function resolveTenantMiddleware(req, res, next) {
  try {
    // 1. Explicit storefront slug in URL param (/api/v1/s/:tenantSlug/...) or header
    const explicitSlug =
      req.params?.tenantSlug ||
      req.headers["x-tenant-slug"] ||
      req.query?.tenant ||
      null;

    let tenant = null;

    if (explicitSlug) {
      tenant = await fetchTenantBySlug(explicitSlug);
      if (!tenant) {
        return res.status(404).json({
          status: "fail",
          code: "TENANT_NOT_FOUND",
          message: `Storefront "${explicitSlug}" was not found.`,
        });
      }
    }

    // 2. Otherwise prefer verified JWT `tid` claim (never trust arbitrary client tenantId header)
    if (!tenant) {
      const jwtTid = extractJwtTenantId(req);
      if (jwtTid) {
        tenant = await fetchTenantById(jwtTid);
      }
    }

    // 3. Fallback to flagship default tenant so public browsing & legacy routes work seamlessly
    if (!tenant) {
      tenant = await fetchTenantBySlug(DEFAULT_TENANT_SLUG);
    }

    if (!tenant) {
      // Fallback to first active tenant if default slug was renamed
      tenant = await boundPrisma.tenant.findFirst({
        where: { status: "active" },
        include: { subscription: { include: { plan: true } } },
        orderBy: { createdAt: "asc" },
      });
      if (tenant) setCached(tenant);
    }

    if (!tenant) {
      return res.status(503).json({
        status: "fail",
        message: "No active tenant configured. Run database seed first.",
      });
    }

    if (tenant.status !== "active") {
      return res.status(403).json({
        status: "fail",
        code: "TENANT_SUSPENDED",
        message: "This store workspace is currently suspended.",
      });
    }

    const plan = tenant.subscription?.plan || null;
    const context = {
      tenantId: tenant.id,
      tenantSlug: tenant.slug,
      tenantName: tenant.name,
      isolationTier: tenant.isolationTier,
      planCode: plan?.code || "free",
      rateLimitRps: plan?.rateLimitRps || 20,
    };

    req.tenant = tenant;
    req.tenantId = tenant.id;
    req.tenantSlug = tenant.slug;
    res.setHeader("X-Tenant-Slug", tenant.slug);

    return runWithTenant(context, () => next());
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  bindPrismaClient,
  resolveTenantMiddleware,
  fetchTenantById,
  fetchTenantBySlug,
  invalidateTenantCache,
  DEFAULT_TENANT_SLUG,
};
