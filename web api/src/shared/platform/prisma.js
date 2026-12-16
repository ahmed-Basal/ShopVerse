const { PrismaClient } = require("@prisma/client");
const {
  getCurrentTenantId,
  isTenantScopedModel,
} = require("../kernel/tenantContext");

// Raw unscoped singleton for global control-plane models (Tenant, Plan, User, StripeWebhookEvent)
let rawPrisma;
if (process.env.NODE_ENV === "production") {
  rawPrisma = new PrismaClient();
} else {
  if (!global.__rawPrisma) {
    global.__rawPrisma = new PrismaClient({ log: ["error"] });
  }
  rawPrisma = global.__rawPrisma;
}

// Recursively attach tenantId to nested create payloads on tenant-scoped children
const TENANT_NESTED_KEYS = new Set([
  "variants",
  "cartItems",
  "orderItems",
  "members",
  "subcategories",
  "redemptions",
]);

function injectTenantIntoData(data, tenantId) {
  if (!data || typeof data !== "object") return data;
  if (Array.isArray(data)) {
    return data.map((row) => injectTenantIntoData(row, tenantId));
  }
  const cloned = { ...data };
  if (!cloned.tenantId && !cloned.tenant) {
    cloned.tenantId = tenantId;
  }
  for (const key of Object.keys(cloned)) {
    if (TENANT_NESTED_KEYS.has(key) && cloned[key] && typeof cloned[key] === "object") {
      if (cloned[key].create) {
        cloned[key] = {
          ...cloned[key],
          create: injectTenantIntoData(cloned[key].create, tenantId),
        };
      }
      if (cloned[key].createMany?.data) {
        cloned[key] = {
          ...cloned[key],
          createMany: {
            ...cloned[key].createMany,
            data: injectTenantIntoData(cloned[key].createMany.data, tenantId),
          },
        };
      }
    }
  }
  return cloned;
}

// Convert tenant-scoped unique lookups cleanly into tenant-filtered queries
function buildTenantPrisma(baseClient) {
  return baseClient.$extends({
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          if (!isTenantScopedModel(model)) {
            return query(args);
          }

          const tenantId = getCurrentTenantId();
          // Fail-closed only if neither context nor explicit tenantId predicate exists
          const explicitTenantId =
            args?.where?.tenantId ||
            args?.data?.tenantId ||
            args?.where?.tenantId_userId?.tenantId ||
            args?.where?.tenantId_name?.tenantId ||
            args?.where?.tenantId_slug?.tenantId ||
            args?.where?.tenantId_sku?.tenantId ||
            args?.where?.tenantId_orderNumber?.tenantId ||
            args?.where?.tenantId_userId_productId?.tenantId;

          const effectiveTenantId = tenantId || explicitTenantId;
          if (!effectiveTenantId) {
            return query(args);
          }

          const nextArgs = { ...(args || {}) };

          // Reads: inject tenantId into where; for findUnique convert to findFirst with tenant predicate
          if (
            operation === "findMany" ||
            operation === "findFirst" ||
            operation === "findFirstOrThrow" ||
            operation === "count" ||
            operation === "aggregate" ||
            operation === "groupBy" ||
            operation === "updateMany" ||
            operation === "deleteMany"
          ) {
            nextArgs.where = { ...(nextArgs.where || {}), tenantId: effectiveTenantId };
            return query(nextArgs);
          }

          if (operation === "findUnique" || operation === "findUniqueOrThrow") {
            const result = await query(nextArgs);
            if (!result) return result;
            if (result.tenantId && result.tenantId !== effectiveTenantId) {
              if (operation === "findUniqueOrThrow") {
                const err = new Error(`${model} not found in current tenant`);
                err.statusCode = 404;
                throw err;
              }
              return null;
            }
            return result;
          }

          if (operation === "create") {
            nextArgs.data = injectTenantIntoData(nextArgs.data, effectiveTenantId);
            return query(nextArgs);
          }

          if (operation === "createMany") {
            nextArgs.data = injectTenantIntoData(nextArgs.data, effectiveTenantId);
            return query(nextArgs);
          }

          if (operation === "upsert") {
            nextArgs.create = injectTenantIntoData(nextArgs.create, effectiveTenantId);
            return query(nextArgs);
          }

          if (operation === "update" || operation === "delete") {
            nextArgs.where = { ...(nextArgs.where || {}), tenantId: effectiveTenantId };
            return query(nextArgs);
          }

          return query(nextArgs);
        },
      },
    },
  });
}

const tenantPrisma = buildTenantPrisma(rawPrisma);

// Execute a database transaction with PostgreSQL Row-Level Security (SET LOCAL app.tenant_id)
async function withTenantRls(tenantId, fn) {
  if (!tenantId) {
    throw new Error("withTenantRls requires a non-empty tenantId");
  }
  return rawPrisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
    return fn(tx);
  });
}

module.exports = {
  rawPrisma,
  tenantPrisma,
  withTenantRls,
};
