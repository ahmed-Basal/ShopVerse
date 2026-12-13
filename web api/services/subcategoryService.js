const asyncHandler = require("express-async-handler");
const { v4: uuidv4 } = require("uuid");
const sharp = require("sharp");
const slugify = require("slugify");
const ApiError = require("../utils/apiError");
const { uploadSingleImage } = require("../middlewares/uploadImageMiddleware");
const { saveImage, deleteImage, buildImageUrl } = require("../utils/storage");
const { parsePagination, buildPaginationResult } = require("../utils/pagination");
const prisma = require("../config/prismaClient");

exports.uploadSubCategoryImage = uploadSingleImage("image");

exports.resizeImage = asyncHandler(async (req, res, next) => {
  if (req.file) {
    const filename = `subcategory-${uuidv4()}-${Date.now()}.jpeg`;
    const buffer = await sharp(req.file.buffer)
      .resize(600, 600, { fit: "inside", withoutEnlargement: true })
      .toFormat("jpeg")
      .jpeg({ quality: 90 })
      .toBuffer();
    req.body.image = await saveImage(buffer, "subcategories", filename);
  }
  next();
});

exports.setCategoryIdToBody = (req, res, next) => {
  if (!req.body.categoryId) req.body.categoryId = req.body.category || req.params.categoryId;
  if (!req.body.category) req.body.category = req.body.categoryId;
  next();
};

exports.createFilterObj = (req, res, next) => {
  if (req.params.categoryId) req.filterObj = { categoryId: req.params.categoryId };
  else if (req.query.category) req.filterObj = { categoryId: req.query.category };
  else if (req.query.categoryId) req.filterObj = { categoryId: req.query.categoryId };
  next();
};

exports.getSubCategories = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, 50, 100);
  const where = req.filterObj || {};

  const [total, subcategories] = await Promise.all([
    prisma.subCategory.count({ where }),
    prisma.subCategory.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
      include: {
        category: { select: { id: true, name: true, slug: true } },
        products: {
          take: 20,
          select: { id: true, title: true, price: true, imageCover: true },
        },
      },
    }),
  ]);

  res.status(200).json({
    results: subcategories.length,
    paginationResult: buildPaginationResult(total, page, limit),
    data: subcategories.map((s) => ({
      ...s,
      _id: s.id,
      category: s.category ? { ...s.category, _id: s.category.id } : null,
      image: buildImageUrl(s.image, "subcategories"),
    })),
  });
});

exports.getSubCategory = asyncHandler(async (req, res, next) => {
  const subcategory = await prisma.subCategory.findUnique({
    where: { id: req.params.id },
    include: {
      category: { select: { id: true, name: true, slug: true } },
      products: {
        select: { id: true, title: true, price: true, imageCover: true, ratingsAverage: true },
      },
    },
  });
  if (!subcategory) return next(new ApiError(`No subcategory for this id ${req.params.id}`, 404));
  res.status(200).json({
    data: {
      ...subcategory,
      _id: subcategory.id,
      category: subcategory.category ? { ...subcategory.category, _id: subcategory.category.id } : null,
      image: buildImageUrl(subcategory.image, "subcategories"),
    },
  });
});

exports.createSubCategory = asyncHandler(async (req, res) => {
  const sub = await prisma.subCategory.create({
    data: {
      name: req.body.name.trim(),
      slug: req.body.slug || slugify(req.body.name, { lower: true }),
      description: req.body.description || null,
      image: req.body.image || null,
      categoryId: req.body.categoryId || req.body.category,
    },
    include: { category: { select: { id: true, name: true } } },
  });
  res.status(201).json({
    data: { ...sub, _id: sub.id, image: buildImageUrl(sub.image, "subcategories") },
  });
});

exports.updateSubCategory = asyncHandler(async (req, res, next) => {
  const existing = await prisma.subCategory.findUnique({ where: { id: req.params.id } });
  if (!existing) return next(new ApiError(`No subcategory for this id ${req.params.id}`, 404));

  const data = {};
  if (req.body.name !== undefined) {
    data.name = req.body.name.trim();
    data.slug = req.body.slug || slugify(data.name, { lower: true });
  }
  if (req.body.description !== undefined) data.description = req.body.description;
  if (req.body.image !== undefined) data.image = req.body.image;
  if (req.body.categoryId || req.body.category) data.categoryId = req.body.categoryId || req.body.category;

  const sub = await prisma.subCategory.update({ where: { id: req.params.id }, data });
  if (req.body.image && existing.image && existing.image !== req.body.image) {
    await deleteImage("subcategories", existing.image);
  }
  res.status(200).json({
    data: { ...sub, _id: sub.id, image: buildImageUrl(sub.image, "subcategories") },
  });
});

exports.deleteSubCategory = asyncHandler(async (req, res, next) => {
  const existing = await prisma.subCategory.findUnique({ where: { id: req.params.id } });
  if (!existing) return next(new ApiError(`No subcategory for this id ${req.params.id}`, 404));

  await prisma.subCategory.delete({ where: { id: req.params.id } });
  if (existing.image) await deleteImage("subcategories", existing.image);
  res.status(204).send();
});
