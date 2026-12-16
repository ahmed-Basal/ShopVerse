const asyncHandler = require("express-async-handler");
const prisma = require("../config/prismaClient");

exports.addProductToWishlist = asyncHandler(async (req, res, next) => {
  // Upsert: add to wishlist within current tenant (ignore if already exists)
  const existing = await prisma.wishlistItem.findFirst({
    where: {
      userId: req.user.id,
      productId: req.body.productId,
    },
  });
  if (!existing) {
    await prisma.wishlistItem.create({
      data: {
        userId: req.user.id,
        productId: req.body.productId,
      },
    });
  }

  const wishlist = await prisma.wishlistItem.findMany({
    where: { userId: req.user.id },
    select: { productId: true },
  });

  res.status(200).json({
    status: "success",
    message: "Product added successfully to your wishlist.",
    data: wishlist.map((w) => w.productId),
  });
});

exports.removeProductFromWishlist = asyncHandler(async (req, res, next) => {
  await prisma.wishlistItem.deleteMany({
    where: { userId: req.user.id, productId: req.params.productId },
  });

  const wishlist = await prisma.wishlistItem.findMany({
    where: { userId: req.user.id },
    select: { productId: true },
  });

  res.status(200).json({
    status: "success",
    message: "Product removed successfully from your wishlist.",
    data: wishlist.map((w) => w.productId),
  });
});

exports.getLoggedUserWishlist = asyncHandler(async (req, res, next) => {
  const baseUrl = process.env.BASE_URL || "http://localhost:8000";
  const wishlistItems = await prisma.wishlistItem.findMany({
    where: { userId: req.user.id },
    include: {
      product: {
        include: {
          category: { select: { name: true } },
          brand: { select: { name: true } },
        },
      },
    },
  });

  const formatted = wishlistItems
    .filter((w) => w.product)
    .map((w) => {
      const p = w.product;
      const rawImg = p.imageCover || "";
      const imageCover =
        rawImg && (rawImg.startsWith("http") || rawImg.startsWith("data:"))
          ? rawImg
          : rawImg
          ? `${baseUrl}/products/${rawImg}`
          : "";
      return {
        ...p,
        _id: p.id,
        image: imageCover,
        imageCover,
        categoryName: p.category?.name || "General",
        brand: p.brand?.name || "Generic",
      };
    });

  res.status(200).json({
    status: "success",
    results: formatted.length,
    data: formatted,
  });
});
