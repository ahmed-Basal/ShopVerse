const asyncHandler = require("express-async-handler");
const ApiError = require("../utils/apiError");
const prisma = require("../config/prismaClient");
const { parsePagination, buildPaginationResult } = require("../utils/pagination");
const { buildImageUrl } = require("../utils/storage");
const { logAudit } = require("./auditLogService");

const updateProductRatings = async (productId) => {
  const result = await prisma.review.aggregate({
    where: { productId },
    _avg: { ratings: true },
    _count: { ratings: true },
  });

  await prisma.product.update({
    where: { id: productId },
    data: {
      ratingsAverage: result._avg.ratings ? Math.round(result._avg.ratings * 10) / 10 : 0,
      ratingsQuantity: result._count.ratings || 0,
    },
  });
};

const formatReview = (r) => ({
  ...r,
  _id: r.id,
  product: r.product
    ? {
        ...r.product,
        imageCover: buildImageUrl(r.product.imageCover, "products"),
      }
    : undefined,
});

exports.createReview = asyncHandler(async (req, res) => {
  const productId = req.params.productId || req.body.productId || req.body.product;

  // Check if reviewer actually purchased (paid or delivered) this product
  const purchased = await prisma.orderItem.findFirst({
    where: {
      productId,
      order: {
        userId: req.user.id,
        OR: [{ isPaid: true }, { isDelivered: true }, { status: "delivered" }],
      },
    },
  });

  const review = await prisma.review.create({
    data: {
      title: req.body.title,
      ratings: parseFloat(req.body.ratings),
      isVerifiedPurchase: Boolean(purchased),
      userId: req.user.id,
      productId,
    },
    include: {
      user: { select: { id: true, name: true } },
    },
  });

  await updateProductRatings(review.productId);
  res.status(201).json({ data: formatReview(review) });
});

exports.getReviews = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, 50, 100);
  const where = req.params.productId ? { productId: req.params.productId } : {};

  if (req.query.minRating) {
    where.ratings = { gte: parseFloat(req.query.minRating) };
  }
  if (req.query.keyword) {
    const kw = req.query.keyword.trim();
    where.OR = [
      { title: { contains: kw, mode: "insensitive" } },
      { user: { name: { contains: kw, mode: "insensitive" } } },
      { product: { title: { contains: kw, mode: "insensitive" } } },
    ];
  }

  const [total, reviews] = await Promise.all([
    prisma.review.count({ where }),
    prisma.review.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { id: true, name: true, email: true } },
        product: { select: { id: true, title: true, imageCover: true } },
      },
    }),
  ]);

  res.status(200).json({
    results: reviews.length,
    paginationResult: buildPaginationResult(total, page, limit),
    data: reviews.map(formatReview),
  });
});

exports.getReview = asyncHandler(async (req, res, next) => {
  const review = await prisma.review.findUnique({
    where: { id: req.params.id },
    include: {
      user: { select: { id: true, name: true } },
      product: { select: { id: true, title: true, imageCover: true } },
    },
  });
  if (!review) return next(new ApiError(`No review for this id ${req.params.id}`, 404));
  res.status(200).json({ data: formatReview(review) });
});

exports.updateReview = asyncHandler(async (req, res, next) => {
  const existing = await prisma.review.findUnique({ where: { id: req.params.id } });
  if (!existing) return next(new ApiError(`No review for this id ${req.params.id}`, 404));

  if (existing.userId !== req.user.id) {
    return next(new ApiError("You are only allowed to edit your own review", 403));
  }

  const review = await prisma.review.update({
    where: { id: req.params.id },
    data: {
      ...(req.body.title !== undefined ? { title: req.body.title } : {}),
      ...(req.body.ratings !== undefined ? { ratings: parseFloat(req.body.ratings) } : {}),
    },
    include: { user: { select: { id: true, name: true } } },
  });

  await updateProductRatings(review.productId);
  res.status(200).json({ data: formatReview(review) });
});

exports.deleteReview = asyncHandler(async (req, res, next) => {
  const existing = await prisma.review.findUnique({ where: { id: req.params.id } });
  if (!existing) return next(new ApiError(`No review for this id ${req.params.id}`, 404));

  if (req.user.role === "user" && existing.userId !== req.user.id) {
    return next(new ApiError("You are not allowed to delete this review", 403));
  }

  await prisma.review.delete({ where: { id: req.params.id } });
  await updateProductRatings(existing.productId);

  if (req.user.role !== "user") {
    await logAudit({
      actor: req.user,
      action: "REVIEW_DELETE",
      entityType: "Review",
      entityId: existing.id,
      metadata: { productId: existing.productId },
    });
  }

  res.status(204).send();
});

exports.setProductIdToBody = (req, res, next) => {
  if (!req.body.productId) req.body.productId = req.params.productId || req.body.product;
  if (!req.body.product) req.body.product = req.body.productId;
  if (!req.body.user && req.user) req.body.user = req.user.id;
  next();
};

exports.createFilterObj = (req, res, next) => {
  if (req.params.productId) req.filterObj = { productId: req.params.productId };
  next();
};
