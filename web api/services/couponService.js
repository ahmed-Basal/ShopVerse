const asyncHandler = require("express-async-handler");
const ApiError = require("../utils/apiError");
const prisma = require("../config/prismaClient");
const { parsePagination, buildPaginationResult } = require("../utils/pagination");
const { logAudit } = require("./auditLogService");

/**
 * Validate coupon eligibility (active, expiry, maxUses, perUserLimit, minOrderAmount)
 * and compute discount amount + final discounted subtotal.
 */
exports.validateAndCalculateCoupon = async (couponCode, subtotal, userId, db = prisma) => {
  if (!couponCode || typeof couponCode !== "string" || !couponCode.trim()) {
    throw new ApiError("Coupon code is required", 400);
  }

  const coupon = await db.coupon.findFirst({
    where: {
      name: { equals: couponCode.trim(), mode: "insensitive" },
    },
  });

  if (!coupon || !coupon.isActive || coupon.expire <= new Date()) {
    throw new ApiError("Coupon is invalid, inactive, or expired", 400);
  }

  if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) {
    throw new ApiError("This coupon has reached its maximum usage limit", 400);
  }

  if (coupon.minOrderAmount !== null && subtotal < coupon.minOrderAmount) {
    throw new ApiError(
      `Minimum order amount of $${coupon.minOrderAmount.toFixed(2)} is required for this coupon`,
      400
    );
  }

  if (userId && coupon.perUserLimit !== null) {
    const userUses = await db.couponRedemption.count({
      where: { couponId: coupon.id, userId },
    });
    if (userUses >= coupon.perUserLimit) {
      throw new ApiError("You have already reached the usage limit for this coupon", 400);
    }
  }

  let discountAmount = 0;
  if (coupon.discountType === "fixed") {
    discountAmount = Math.min(coupon.discount, subtotal);
  } else {
    discountAmount = (subtotal * coupon.discount) / 100;
    if (coupon.maxDiscountAmount !== null) {
      discountAmount = Math.min(discountAmount, coupon.maxDiscountAmount);
    }
  }

  discountAmount = Math.round(Math.min(discountAmount, subtotal) * 100) / 100;
  const totalAfterDiscount = Math.max(0, Math.round((subtotal - discountAmount) * 100) / 100);

  return { coupon, discountAmount, totalAfterDiscount };
};

exports.getCoupons = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, 50, 100);

  const [total, coupons] = await Promise.all([
    prisma.coupon.count(),
    prisma.coupon.findMany({ skip, take: limit, orderBy: { createdAt: "desc" } }),
  ]);

  res.status(200).json({
    results: coupons.length,
    paginationResult: buildPaginationResult(total, page, limit),
    data: coupons.map((c) => ({ ...c, _id: c.id })),
  });
});

exports.getCoupon = asyncHandler(async (req, res, next) => {
  const coupon = await prisma.coupon.findUnique({ where: { id: req.params.id } });
  if (!coupon) return next(new ApiError(`No coupon for this id ${req.params.id}`, 404));
  res.status(200).json({ data: { ...coupon, _id: coupon.id } });
});

exports.createCoupon = asyncHandler(async (req, res) => {
  const name = req.body.name.trim().toUpperCase();
  const discountType = req.body.discountType || "percentage";
  const discount = parseFloat(req.body.discount);
  const expire = new Date(req.body.expire);

  const coupon = await prisma.coupon.create({
    data: {
      name,
      expire,
      discount,
      discountType,
      maxUses: req.body.maxUses ? parseInt(req.body.maxUses, 10) : null,
      perUserLimit: req.body.perUserLimit ? parseInt(req.body.perUserLimit, 10) : 1,
      minOrderAmount:
        req.body.minOrderAmount !== undefined && req.body.minOrderAmount !== ""
          ? parseFloat(req.body.minOrderAmount)
          : null,
      maxDiscountAmount:
        req.body.maxDiscountAmount !== undefined && req.body.maxDiscountAmount !== ""
          ? parseFloat(req.body.maxDiscountAmount)
          : null,
      isActive: req.body.isActive !== undefined ? Boolean(req.body.isActive) : true,
    },
  });

  await logAudit({
    actor: req.user,
    action: "COUPON_CREATE",
    entityType: "Coupon",
    entityId: coupon.id,
    metadata: { name: coupon.name, discount: coupon.discount, discountType },
  });

  res.status(201).json({ data: { ...coupon, _id: coupon.id } });
});

exports.updateCoupon = asyncHandler(async (req, res, next) => {
  const existing = await prisma.coupon.findUnique({ where: { id: req.params.id } });
  if (!existing) return next(new ApiError(`No coupon for this id ${req.params.id}`, 404));

  const data = {};
  if (req.body.name !== undefined) data.name = req.body.name.trim().toUpperCase();
  if (req.body.expire !== undefined) data.expire = new Date(req.body.expire);
  if (req.body.discountType !== undefined) data.discountType = req.body.discountType;
  if (req.body.discount !== undefined) data.discount = parseFloat(req.body.discount);
  if (req.body.maxUses !== undefined) {
    data.maxUses = req.body.maxUses === null || req.body.maxUses === "" ? null : parseInt(req.body.maxUses, 10);
  }
  if (req.body.perUserLimit !== undefined) {
    data.perUserLimit =
      req.body.perUserLimit === null || req.body.perUserLimit === "" ? null : parseInt(req.body.perUserLimit, 10);
  }
  if (req.body.minOrderAmount !== undefined) {
    data.minOrderAmount =
      req.body.minOrderAmount === null || req.body.minOrderAmount === ""
        ? null
        : parseFloat(req.body.minOrderAmount);
  }
  if (req.body.maxDiscountAmount !== undefined) {
    data.maxDiscountAmount =
      req.body.maxDiscountAmount === null || req.body.maxDiscountAmount === ""
        ? null
        : parseFloat(req.body.maxDiscountAmount);
  }
  if (req.body.isActive !== undefined) data.isActive = Boolean(req.body.isActive);

  const coupon = await prisma.coupon.update({
    where: { id: req.params.id },
    data,
  });

  await logAudit({
    actor: req.user,
    action: "COUPON_UPDATE",
    entityType: "Coupon",
    entityId: coupon.id,
    metadata: data,
  });

  res.status(200).json({ data: { ...coupon, _id: coupon.id } });
});

exports.deleteCoupon = asyncHandler(async (req, res, next) => {
  try {
    const deleted = await prisma.coupon.delete({ where: { id: req.params.id } });
    await logAudit({
      actor: req.user,
      action: "COUPON_DELETE",
      entityType: "Coupon",
      entityId: deleted.id,
      metadata: { name: deleted.name },
    });
    res.status(204).send();
  } catch (err) {
    if (err.code === "P2025") return next(new ApiError(`No coupon for this id ${req.params.id}`, 404));
    throw err;
  }
});
