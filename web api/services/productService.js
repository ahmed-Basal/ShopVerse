const asyncHandler = require("express-async-handler");
const { v4: uuidv4 } = require("uuid");
const sharp = require("sharp");
const slugify = require("slugify");

const { uploadMixOfImages } = require("../middlewares/uploadImageMiddleware");
const ApiError = require("../utils/apiError");
const prisma = require("../config/prismaClient");
const { saveImage, deleteImage, buildImageUrl } = require("../utils/storage");
const { parsePagination, buildPaginationResult } = require("../utils/pagination");
const { validateAndCalculateCoupon } = require("./couponService");
const { logAudit } = require("./auditLogService");

exports.uploadProductImages = uploadMixOfImages([
  { name: "imageCover", maxCount: 1 },
  { name: "images", maxCount: 5 },
]);

// Normalize body fields BEFORE validation (no disk I/O yet)
exports.normalizeProductBody = (req, res, next) => {
  if (!req.body.category && req.body.categoryId) {
    req.body.category = req.body.categoryId;
  }
  if (req.body.colors && typeof req.body.colors === "string") {
    try {
      const parsed = JSON.parse(req.body.colors);
      req.body.colors = Array.isArray(parsed) ? parsed : req.body.colors.split(",").map((s) => s.trim()).filter(Boolean);
    } catch {
      req.body.colors = req.body.colors.split(",").map((s) => s.trim()).filter(Boolean);
    }
  } else if (req.body.colors && !Array.isArray(req.body.colors)) {
    req.body.colors = [req.body.colors];
  }

  if (req.body.images) {
    if (typeof req.body.images === "string") {
      try {
        const parsed = JSON.parse(req.body.images);
        req.body.images = Array.isArray(parsed) ? parsed : [req.body.images];
      } catch {
        req.body.images = req.body.images.split(",").map((s) => s.trim()).filter(Boolean);
      }
    } else if (!Array.isArray(req.body.images)) {
      req.body.images = [req.body.images];
    }
  }

  if (req.body.variants && typeof req.body.variants === "string") {
    try {
      req.body.variants = JSON.parse(req.body.variants);
    } catch {
      req.body.variants = [];
    }
  }

  next();
};

// Runs AFTER validation passes so invalid requests never write orphaned files
exports.resizeProductImages = asyncHandler(async (req, res, next) => {
  if (!req.files) return next();

  if (req.files.imageCover && req.files.imageCover.length > 0) {
    const filename = `product-${uuidv4()}-${Date.now()}-cover.jpeg`;
    const buffer = await sharp(req.files.imageCover[0].buffer)
      .resize(1600, 1200, { fit: "inside", withoutEnlargement: true })
      .toFormat("jpeg")
      .jpeg({ quality: 90 })
      .toBuffer();
    req.body.imageCover = await saveImage(buffer, "products", filename);
  }

  if (req.files.images && req.files.images.length > 0) {
    const uploadedImages = await Promise.all(
      req.files.images.map(async (img, index) => {
        const filename = `product-${uuidv4()}-${Date.now()}-${index + 1}.jpeg`;
        const buffer = await sharp(img.buffer)
          .resize(1600, 1200, { fit: "inside", withoutEnlargement: true })
          .toFormat("jpeg")
          .jpeg({ quality: 90 })
          .toBuffer();
        return saveImage(buffer, "products", filename);
      })
    );
    req.body.images = (req.body.images || []).concat(uploadedImages);
  }

  next();
});

const getEntityName = (entity, defaultVal = "") => {
  if (!entity) return defaultVal;
  if (typeof entity === "object" && entity.name) return entity.name;
  if (typeof entity === "string") return entity;
  return defaultVal;
};

const mapProductToFrontend = (prod) => {
  const categoryName = getEntityName(prod.category, "General");
  const subCategoryName = getEntityName(prod.subCategory, null);
  const brandName = getEntityName(prod.brand, "Generic");

  const imageCover = buildImageUrl(prod.imageCover, "products") || "";
  const images = (prod.images || []).map((img) => buildImageUrl(img, "products")).filter(Boolean);

  return {
    id: prod.id,
    _id: prod.id,
    title: prod.title,
    price: prod.price,
    description: prod.description || "",
    image: imageCover,
    imageCover,
    images: images.length > 0 ? images : [imageCover],
    brand: brandName,
    brandId: prod.brandId || null,
    brandObj: prod.brand || null,
    model: prod.slug || "standard",
    colors: prod.colors || [],
    color: prod.colors && prod.colors.length > 0 ? prod.colors[0] : "Default",
    category: categoryName.toLowerCase(),
    categoryName,
    categoryId: prod.categoryId || null,
    categoryObj: prod.category || null,
    subCategory: subCategoryName,
    subCategoryId: prod.subCategoryId || null,
    subCategoryObj: prod.subCategory || null,
    discount:
      prod.priceAfterDiscount && prod.priceAfterDiscount < prod.price
        ? Math.round(((prod.price - prod.priceAfterDiscount) / prod.price) * 100)
        : 0,
    priceAfterDiscount: prod.priceAfterDiscount || null,
    quantity: prod.quantity || 0,
    sold: prod.sold || 0,
    popular: (prod.sold || 0) > 25,
    isAddedToCart: false,
    ratingsAverage: prod.ratingsAverage ?? 0,
    ratingsQuantity: prod.ratingsQuantity || 0,
    variants: (prod.variants || []).map((v) => ({
      ...v,
      image: v.image ? buildImageUrl(v.image, "products") : null,
    })),
    reviews: (prod.reviews || []).map((r) => ({ ...r, _id: r.id })),
  };
};

exports.getProducts = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, 50, 100);

  let where = {};
  if (req.filterObj) where = { ...req.filterObj };

  const { categoryName, keyword } = req.query;
  if (categoryName) {
    const cat = await prisma.category.findFirst({
      where: { name: { equals: categoryName, mode: "insensitive" } },
    });
    if (cat) {
      where.categoryId = cat.id;
    } else {
      return res.status(200).json({
        status: "success",
        results: 0,
        paginationResult: buildPaginationResult(0, page, limit),
        products: [],
        data: [],
      });
    }
  }

  if (keyword && keyword.trim()) {
    const kw = keyword.trim();
    where.OR = [
      { title: { contains: kw, mode: "insensitive" } },
      { description: { contains: kw, mode: "insensitive" } },
    ];
  }

  const sortMap = {
    price: { price: "asc" },
    "-price": { price: "desc" },
    rating: { ratingsAverage: "desc" },
    "-rating": { ratingsAverage: "desc" },
    ratingsAverage: { ratingsAverage: "asc" },
    "-ratingsAverage": { ratingsAverage: "desc" },
    newest: { createdAt: "desc" },
    "-createdAt": { createdAt: "desc" },
    createdAt: { createdAt: "asc" },
    oldest: { createdAt: "asc" },
    popular: { sold: "desc" },
    name: { title: "asc" },
    title: { title: "asc" },
    "-title": { title: "desc" },
  };
  const orderBy = req.query.sort && sortMap[req.query.sort] ? sortMap[req.query.sort] : { createdAt: "desc" };

  if (req.query.categoryId) where.categoryId = req.query.categoryId;
  if (req.query.brandId) where.brandId = req.query.brandId;
  if (req.query.subCategoryId) where.subCategoryId = req.query.subCategoryId;
  if (req.query.subCategory) {
    const sub = await prisma.subCategory.findFirst({
      where: { name: { equals: req.query.subCategory, mode: "insensitive" } },
    });
    if (sub) {
      where.subCategoryId = sub.id;
    } else {
      return res.status(200).json({
        status: "success",
        results: 0,
        paginationResult: buildPaginationResult(0, page, limit),
        products: [],
        data: [],
      });
    }
  }

  if (req.query.minPrice || req.query.maxPrice) {
    where.price = {};
    if (req.query.minPrice) where.price.gte = parseFloat(req.query.minPrice);
    if (req.query.maxPrice) where.price.lte = parseFloat(req.query.maxPrice);
  }
  if (req.query.minRating) {
    where.ratingsAverage = { gte: parseFloat(req.query.minRating) };
  }
  if (req.query.inStock === "true") {
    where.quantity = { gt: 0 };
  }

  const [total, products] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      skip,
      take: limit,
      orderBy,
      include: {
        category: { select: { id: true, name: true, slug: true } },
        subCategory: { select: { id: true, name: true, slug: true } },
        brand: { select: { id: true, name: true, slug: true } },
        variants: true,
      },
    }),
  ]);

  const mappedProducts = products.map(mapProductToFrontend);
  res.status(200).json({
    status: "success",
    message: "Products fetched successfully",
    results: mappedProducts.length,
    paginationResult: buildPaginationResult(total, page, limit),
    products: mappedProducts,
    data: mappedProducts,
  });
});

exports.getProduct = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  const product = await prisma.product.findUnique({
    where: { id },
    include: {
      category: { select: { id: true, name: true, slug: true } },
      subCategory: { select: { id: true, name: true, slug: true } },
      brand: { select: { id: true, name: true, slug: true } },
      variants: { orderBy: { createdAt: "asc" } },
      reviews: {
        orderBy: { createdAt: "desc" },
        include: { user: { select: { id: true, name: true } } },
      },
    },
  });

  if (!product) {
    return next(new ApiError(`No product found for ID ${id}`, 404));
  }

  const mapped = mapProductToFrontend(product);
  res.status(200).json({ status: "success", product: mapped, data: mapped });
});

exports.getRelatedProducts = asyncHandler(async (req, res, next) => {
  const product = await prisma.product.findUnique({
    where: { id: req.params.id },
    select: { id: true, categoryId: true, subCategoryId: true },
  });
  if (!product) return next(new ApiError(`No product found for ID ${req.params.id}`, 404));

  const related = await prisma.product.findMany({
    where: {
      id: { not: product.id },
      OR: [
        ...(product.subCategoryId ? [{ subCategoryId: product.subCategoryId }] : []),
        ...(product.categoryId ? [{ categoryId: product.categoryId }] : []),
      ],
    },
    take: 4,
    orderBy: [{ ratingsAverage: "desc" }, { sold: "desc" }],
    include: {
      category: { select: { id: true, name: true, slug: true } },
      subCategory: { select: { id: true, name: true, slug: true } },
      brand: { select: { id: true, name: true, slug: true } },
      variants: true,
    },
  });

  const mapped = related.map(mapProductToFrontend);
  res.status(200).json({ status: "success", results: mapped.length, data: mapped });
});

exports.createProduct = asyncHandler(async (req, res) => {
  const variantsInput = Array.isArray(req.body.variants)
    ? req.body.variants
        .filter((v) => v && v.sku)
        .map((v) => ({
          sku: String(v.sku).trim(),
          color: v.color || null,
          size: v.size || null,
          storage: v.storage || null,
          price: v.price !== undefined && v.price !== "" && v.price !== null ? parseFloat(v.price) : null,
          quantity: parseInt(v.quantity, 10) || 0,
        }))
    : [];

  const data = {
    title: req.body.title.trim(),
    slug: req.body.slug || slugify(req.body.title, { lower: true }),
    description: req.body.description,
    quantity: parseInt(req.body.quantity, 10),
    price: parseFloat(req.body.price),
    priceAfterDiscount:
      req.body.priceAfterDiscount !== undefined && req.body.priceAfterDiscount !== ""
        ? parseFloat(req.body.priceAfterDiscount)
        : null,
    colors: req.body.colors || [],
    imageCover: req.body.imageCover || "",
    images: req.body.images || [],
    categoryId: req.body.category || req.body.categoryId || null,
    subCategoryId: req.body.subCategory || req.body.subCategoryId || null,
    brandId: req.body.brand || req.body.brandId || null,
    variants: variantsInput.length > 0 ? { create: variantsInput } : undefined,
  };

  const product = await prisma.product.create({
    data,
    include: {
      category: { select: { id: true, name: true, slug: true } },
      subCategory: { select: { id: true, name: true, slug: true } },
      brand: { select: { id: true, name: true, slug: true } },
      variants: true,
    },
  });

  await logAudit({
    actor: req.user,
    action: "PRODUCT_CREATE",
    entityType: "Product",
    entityId: product.id,
    metadata: { title: product.title },
  });

  res.status(201).json({ data: mapProductToFrontend(product) });
});

exports.updateProduct = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  const existing = await prisma.product.findUnique({ where: { id } });
  if (!existing) return next(new ApiError(`No product found for id ${id}`, 404));

  const updateData = {};
  if (req.body.title !== undefined) {
    updateData.title = req.body.title.trim();
    updateData.slug = req.body.slug || slugify(updateData.title, { lower: true });
  }
  if (req.body.description !== undefined) updateData.description = req.body.description;
  if (req.body.quantity !== undefined) updateData.quantity = parseInt(req.body.quantity, 10);
  if (req.body.price !== undefined) updateData.price = parseFloat(req.body.price);
  if (req.body.priceAfterDiscount !== undefined) {
    updateData.priceAfterDiscount =
      req.body.priceAfterDiscount === "" || req.body.priceAfterDiscount === null
        ? null
        : parseFloat(req.body.priceAfterDiscount);
  }
  if (req.body.colors !== undefined) updateData.colors = req.body.colors;
  if (req.body.imageCover !== undefined) updateData.imageCover = req.body.imageCover;
  if (req.body.images !== undefined) updateData.images = req.body.images;
  if (req.body.category !== undefined) updateData.categoryId = req.body.category || null;
  if (req.body.categoryId !== undefined) updateData.categoryId = req.body.categoryId || null;
  if (req.body.subCategory !== undefined) updateData.subCategoryId = req.body.subCategory || null;
  if (req.body.subCategoryId !== undefined) updateData.subCategoryId = req.body.subCategoryId || null;
  if (req.body.brand !== undefined) updateData.brandId = req.body.brand || null;
  if (req.body.brandId !== undefined) updateData.brandId = req.body.brandId || null;

  const product = await prisma.$transaction(async (tx) => {
    if (Array.isArray(req.body.variants)) {
      await tx.productVariant.deleteMany({ where: { productId: id } });
      const cleaned = req.body.variants
        .filter((v) => v && v.sku)
        .map((v) => ({
          productId: id,
          sku: String(v.sku).trim(),
          color: v.color || null,
          size: v.size || null,
          storage: v.storage || null,
          price: v.price !== undefined && v.price !== "" && v.price !== null ? parseFloat(v.price) : null,
          quantity: parseInt(v.quantity, 10) || 0,
        }));
      if (cleaned.length > 0) {
        await tx.productVariant.createMany({ data: cleaned });
      }
    }

    return tx.product.update({
      where: { id },
      data: updateData,
      include: {
        category: { select: { id: true, name: true, slug: true } },
        subCategory: { select: { id: true, name: true, slug: true } },
        brand: { select: { id: true, name: true, slug: true } },
        variants: true,
      },
    });
  });

  if (req.body.imageCover && existing.imageCover && existing.imageCover !== req.body.imageCover) {
    await deleteImage("products", existing.imageCover);
  }

  await logAudit({
    actor: req.user,
    action: "PRODUCT_UPDATE",
    entityType: "Product",
    entityId: product.id,
    metadata: { title: product.title },
  });

  res.status(200).json({ data: mapProductToFrontend(product) });
});

exports.deleteProduct = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  const existing = await prisma.product.findUnique({ where: { id } });
  if (!existing) return next(new ApiError(`No product found for id ${id}`, 404));

  await prisma.product.delete({ where: { id } });
  await deleteImage("products", existing.imageCover);
  for (const img of existing.images || []) {
    await deleteImage("products", img);
  }

  await logAudit({
    actor: req.user,
    action: "PRODUCT_DELETE",
    entityType: "Product",
    entityId: existing.id,
    metadata: { title: existing.title },
  });

  res.status(204).send();
});

exports.applyProductCoupon = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  const { couponCode } = req.body;

  const product = await prisma.product.findUnique({ where: { id } });
  if (!product) return next(new ApiError("Product not found", 404));

  const basePrice =
    product.priceAfterDiscount && product.priceAfterDiscount < product.price
      ? product.priceAfterDiscount
      : product.price;

  const { coupon, totalAfterDiscount, discountAmount } = await validateAndCalculateCoupon(
    couponCode,
    basePrice,
    req.user?.id
  );

  res.status(200).json({
    status: "success",
    originalPrice: basePrice,
    discountedPrice: totalAfterDiscount,
    discountAmount,
    discount: coupon.discount,
    discountType: coupon.discountType,
  });
});
