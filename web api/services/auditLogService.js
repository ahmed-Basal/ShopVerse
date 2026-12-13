const asyncHandler = require("express-async-handler");
const prisma = require("../config/prismaClient");
const logger = require("../utils/logger");
const { parsePagination, buildPaginationResult } = require("../utils/pagination");

/**
 * Record an admin/operational audit trail entry (never throws to break business flow).
 */
async function logAudit({ actor, action, entityType, entityId = null, metadata = null }) {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: actor?.id || null,
        actorEmail: actor?.email || null,
        action,
        entityType,
        entityId: entityId ? String(entityId) : null,
        metadata: metadata || undefined,
      },
    });
  } catch (err) {
    logger.warn({ err: err.message, action, entityType }, "AuditLog write failed");
  }
}

exports.logAudit = logAudit;

exports.getAuditLogs = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, 30, 100);
  const where = {};
  if (req.query.entityType) where.entityType = req.query.entityType;
  if (req.query.action) where.action = { contains: req.query.action, mode: "insensitive" };

  const [total, logs] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
      include: {
        actor: { select: { id: true, name: true, email: true, role: true } },
      },
    }),
  ]);

  res.status(200).json({
    status: "success",
    results: logs.length,
    paginationResult: buildPaginationResult(total, page, limit),
    data: logs,
  });
});
