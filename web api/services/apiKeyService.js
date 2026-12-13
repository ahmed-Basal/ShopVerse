const crypto = require("crypto");
const asyncHandler = require("express-async-handler");
const ApiError = require("../utils/apiError");
const { hashToken } = require("../utils/createToken");
const prisma = require("../config/prismaClient");

const formatApiKey = (doc, rawKey = null) => ({
  id: doc.id,
  _id: doc.id,
  name: doc.name,
  keyPrefix: doc.keyPrefix,
  maskedKey: `${doc.keyPrefix}...`,
  ...(rawKey ? { key: rawKey } : {}),
  isActive: doc.isActive,
  expiresAt: doc.expiresAt,
  lastUsedAt: doc.lastUsedAt,
  permissions: doc.permissions || [],
  createdAt: doc.createdAt,
});

// @desc    Create new hashed API key (raw key shown ONCE)
exports.createApiKey = asyncHandler(async (req, res, next) => {
  const permissions = Array.isArray(req.body.permissions) ? req.body.permissions : [];
  if (permissions.length === 0) {
    return next(new ApiError("At least one route permission is required for an API key", 400));
  }

  const rawKey = `sv_live_${crypto.randomBytes(24).toString("hex")}`;
  const keyHash = hashToken(rawKey);
  const keyPrefix = rawKey.slice(0, 14);

  const apiKey = await prisma.apiKey.create({
    data: {
      keyHash,
      keyPrefix,
      name: req.body.name.trim(),
      userId: req.user.id,
      expiresAt: req.body.expiresAt ? new Date(req.body.expiresAt) : null,
      permissions: {
        create: permissions.map((p) => ({
          route: String(p.route || "").trim(),
          methods: Array.isArray(p.methods) && p.methods.length > 0 ? p.methods : ["GET"],
        })),
      },
    },
    include: { permissions: true },
  });

  res.status(201).json({
    status: "success",
    message: "Copy this API key now; it will not be displayed again.",
    data: formatApiKey(apiKey, rawKey),
  });
});

// @desc    Get list of my API keys (masked only)
exports.getMyApiKeys = asyncHandler(async (req, res) => {
  const apiKeys = await prisma.apiKey.findMany({
    where: { userId: req.user.id },
    include: { permissions: true },
    orderBy: { createdAt: "desc" },
  });

  res.status(200).json({
    results: apiKeys.length,
    data: apiKeys.map((k) => formatApiKey(k)),
  });
});

// @desc    Delete/Revoke API key
exports.deleteApiKey = asyncHandler(async (req, res, next) => {
  const { id } = req.params;

  const apiKey = await prisma.apiKey.findFirst({
    where: { id, userId: req.user.id },
  });

  if (!apiKey) {
    return next(new ApiError(`No API Key found with ID ${id} associated with your account`, 404));
  }

  await prisma.apiKey.delete({ where: { id } });
  res.status(204).send();
});
