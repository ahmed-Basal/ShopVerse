const sharp = require("sharp");
const { v4: uuidv4 } = require("uuid");
const slugify = require("slugify");
const asyncHandler = require("express-async-handler");

const { uploadSingleImage } = require("../middlewares/uploadImageMiddleware");
const { saveImage, deleteImage, buildImageUrl } = require("../utils/storage");
const { parsePagination, buildPaginationResult } = require("../utils/pagination");
const ApiError = require("../utils/apiError");
const prisma = require("../config/prismaClient");

exports.uploadCategoryImage = uploadSingleImage("image");

exports.resizeImage = asyncHandler(async (req, res, next) => {
  if (req.file) {
    const filename = `category-${uuidv4()}-${Date.now()}.jpeg`;
    const buffer = await sharp(req.file.buffer)
      .resize(600, 600, { fit: "inside", withoutEnlargement: true })
      .toFormat("jpeg")
      .jpeg({ quality: 90 })
      .toBuffer();
    req.body.image = await saveImage(buffer, "categories", filename);
  }
  next();
});

exports.getCategories = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, 50, 100);
  let where = req.filterObj ? { ...req.filterObj } : {};

  if (req.query.type) {
    const category = await prisma.category.findFirst({
      where: { name: { equals: req.query.type, mode: "insensitive" } },
    });
    if (!category) {
      return res.status(200).json({ status: "success", categories: [], data: [] });
    }
    return res.status(200).json({
      status: "success",
      data: [{ ...category, _id: category.id, image: buildImageUrl(category.image, "categories") }],
    });
  }

  const [total, categories] = await Promise.all([
    prisma.category.count({ where }),
    prisma.category.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
      include: { subcategories: true },
    }),
  ]);

  const withUrls = categories.map((cat) => ({
    ...cat,
    _id: cat.id,
    image: buildImageUrl(cat.image, "categories"),
    subcategories: (cat.subcategories || []).map((sub) => ({
      ...sub,
      _id: sub.id,
      image: buildImageUrl(sub.image, "subcategories"),
    })),
  }));

  res.status(200).json({
    status: "success",
    results: categories.length,
    paginationResult: buildPaginationResult(total, page, limit),
    categories: categories.map((c) => c.name.toLowerCase()),
    data: withUrls,
  });
});

exports.getCategory = asyncHandler(async (req, res, next) => {
  const category = await prisma.category.findUnique({
    where: { id: req.params.id },
    include: {
      subcategories: true,
      products: {
        take: 50,
        include: {
          subCategory: { select: { id: true, name: true, slug: true } },
          brand: { select: { id: true, name: true } },
        },
      },
    },
  });
  if (!category) return next(new ApiError(`No category for this id ${req.params.id}`, 404));

  res.status(200).json({
    data: {
      ...category,
      _id: category.id,
      image: buildImageUrl(category.image, "categories"),
      subcategories: (category.subcategories || []).map((sub) => ({
        ...sub,
        _id: sub.id,
        image: buildImageUrl(sub.image, "subcategories"),
      })),
      products: (category.products || []).map((p) => ({
        ...p,
        _id: p.id,
        imageCover: buildImageUrl(p.imageCover, "products"),
      })),
    },
  });
});

exports.createCategory = asyncHandler(async (req, res) => {
  const category = await prisma.category.create({
    data: {
      name: req.body.name.trim(),
      slug: req.body.slug || slugify(req.body.name, { lower: true }),
      image: req.body.image || null,
    },
  });
  res.status(201).json({
    data: { ...category, _id: category.id, image: buildImageUrl(category.image, "categories") },
  });
});

exports.updateCategory = asyncHandler(async (req, res, next) => {
  const existing = await prisma.category.findUnique({ where: { id: req.params.id } });
  if (!existing) return next(new ApiError(`No category for this id ${req.params.id}`, 404));

  const data = {};
  if (req.body.name !== undefined) {
    data.name = req.body.name.trim();
    data.slug = req.body.slug || slugify(data.name, { lower: true });
  }
  if (req.body.image !== undefined) data.image = req.body.image;

  const category = await prisma.category.update({ where: { id: req.params.id }, data });
  if (req.body.image && existing.image && existing.image !== req.body.image) {
    await deleteImage("categories", existing.image);
  }
  res.status(200).json({
    data: { ...category, _id: category.id, image: buildImageUrl(category.image, "categories") },
  });
});

exports.deleteCategory = asyncHandler(async (req, res, next) => {
  const existing = await prisma.category.findUnique({ where: { id: req.params.id } });
  if (!existing) return next(new ApiError(`No category for this id ${req.params.id}`, 404));

  await prisma.category.delete({ where: { id: req.params.id } });
  if (existing.image) await deleteImage("categories", existing.image);
  res.status(204).send();
});
