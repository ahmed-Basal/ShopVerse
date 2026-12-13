const asyncHandler = require("express-async-handler");
const { v4: uuidv4 } = require("uuid");
const sharp = require("sharp");
const slugify = require("slugify");
const ApiError = require("../utils/apiError");
const { uploadSingleImage } = require("../middlewares/uploadImageMiddleware");
const { saveImage, deleteImage, buildImageUrl } = require("../utils/storage");
const { parsePagination, buildPaginationResult } = require("../utils/pagination");
const prisma = require("../config/prismaClient");

exports.uploadBrandImage = uploadSingleImage("image");

exports.resizeImage = asyncHandler(async (req, res, next) => {
  if (req.file) {
    const filename = `brand-${uuidv4()}-${Date.now()}.jpeg`;
    const buffer = await sharp(req.file.buffer)
      .resize(600, 600, { fit: "inside", withoutEnlargement: true })
      .toFormat("jpeg")
      .jpeg({ quality: 90 })
      .toBuffer();
    req.body.image = await saveImage(buffer, "brands", filename);
  }
  next();
});

exports.getBrands = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, 50, 100);
  const where = req.query.keyword
    ? { name: { contains: req.query.keyword.trim(), mode: "insensitive" } }
    : {};

  const [total, brands] = await Promise.all([
    prisma.brand.count({ where }),
    prisma.brand.findMany({ where, skip, take: limit, orderBy: { createdAt: "desc" } }),
  ]);

  res.status(200).json({
    results: brands.length,
    paginationResult: buildPaginationResult(total, page, limit),
    data: brands.map((b) => ({ ...b, _id: b.id, image: buildImageUrl(b.image, "brands") })),
  });
});

exports.getBrand = asyncHandler(async (req, res, next) => {
  const brand = await prisma.brand.findUnique({ where: { id: req.params.id } });
  if (!brand) return next(new ApiError(`No brand for this id ${req.params.id}`, 404));
  res.status(200).json({ data: { ...brand, _id: brand.id, image: buildImageUrl(brand.image, "brands") } });
});

exports.createBrand = asyncHandler(async (req, res) => {
  const brand = await prisma.brand.create({
    data: {
      name: req.body.name.trim(),
      slug: req.body.slug || slugify(req.body.name, { lower: true }),
      image: req.body.image || null,
    },
  });
  res.status(201).json({ data: { ...brand, _id: brand.id, image: buildImageUrl(brand.image, "brands") } });
});

exports.updateBrand = asyncHandler(async (req, res, next) => {
  const existing = await prisma.brand.findUnique({ where: { id: req.params.id } });
  if (!existing) return next(new ApiError(`No brand for this id ${req.params.id}`, 404));

  const data = {};
  if (req.body.name !== undefined) {
    data.name = req.body.name.trim();
    data.slug = req.body.slug || slugify(data.name, { lower: true });
  }
  if (req.body.image !== undefined) data.image = req.body.image;

  const brand = await prisma.brand.update({ where: { id: req.params.id }, data });
  if (req.body.image && existing.image && existing.image !== req.body.image) {
    await deleteImage("brands", existing.image);
  }
  res.status(200).json({ data: { ...brand, _id: brand.id, image: buildImageUrl(brand.image, "brands") } });
});

exports.deleteBrand = asyncHandler(async (req, res, next) => {
  const existing = await prisma.brand.findUnique({ where: { id: req.params.id } });
  if (!existing) return next(new ApiError(`No brand for this id ${req.params.id}`, 404));

  await prisma.brand.delete({ where: { id: req.params.id } });
  if (existing.image) await deleteImage("brands", existing.image);
  res.status(204).send();
});
