const asyncHandler = require("express-async-handler");
const ApiError = require("../utils/apiError");
const prisma = require("../config/prismaClient");
const { buildImageUrl } = require("../utils/storage");
const { validateAndCalculateCoupon } = require("./couponService");

const getLiveUnitPrice = (product, variant = null) => {
  if (variant && variant.price !== null && variant.price !== undefined) {
    return variant.price;
  }
  if (product.priceAfterDiscount !== null && product.priceAfterDiscount !== undefined && product.priceAfterDiscount < product.price) {
    return product.priceAfterDiscount;
  }
  return product.price;
};

const cartInclude = {
  coupon: true,
  cartItems: {
    include: {
      variant: true,
      product: {
        select: {
          id: true,
          title: true,
          imageCover: true,
          price: true,
          priceAfterDiscount: true,
          quantity: true,
          description: true,
          colors: true,
          category: { select: { name: true } },
        },
      },
    },
  },
};

const formatCartResponse = (cart) => {
  if (!cart) return null;

  const formattedItems = (cart.cartItems || []).map((item) => {
    const imageCover = buildImageUrl(item.variant?.image || item.product?.imageCover, "products") || "";
    const catName =
      typeof item.product?.category === "object" && item.product?.category?.name
        ? item.product.category.name
        : "General";
    const availableStock = item.variant ? item.variant.quantity : (item.product?.quantity ?? 0);

    return {
      id: item.id,
      _id: item.id,
      cartId: item.cartId,
      productId: item.productId,
      variantId: item.variantId || null,
      color: item.color || item.variant?.color || null,
      size: item.size || item.variant?.size || null,
      storage: item.storage || item.variant?.storage || null,
      price: item.price,
      quantity: item.quantity,
      availableStock,
      product: item.product
        ? {
            id: item.product.id || item.productId,
            _id: item.product.id || item.productId,
            title: item.product.title,
            imageCover,
            image: imageCover,
            price: item.product.price,
            priceAfterDiscount: item.product.priceAfterDiscount,
            quantity: availableStock,
            description: item.product.description,
            colors: item.product.colors,
            category: catName,
          }
        : null,
    };
  });

  return {
    id: cart.id,
    _id: cart.id,
    userId: cart.userId,
    couponId: cart.couponId || null,
    couponCode: cart.coupon?.name || null,
    totalCartPrice: Math.round((cart.totalCartPrice || 0) * 100) / 100,
    totalPriceAfterDiscount:
      cart.totalPriceAfterDiscount !== null && cart.totalPriceAfterDiscount !== undefined
        ? Math.round(cart.totalPriceAfterDiscount * 100) / 100
        : null,
    cartItems: formattedItems,
    createdAt: cart.createdAt,
    updatedAt: cart.updatedAt,
  };
};

// Re-sync live unit prices for all items in cart and re-compute coupon discount if attached
async function syncAndRecalculateCart(userId) {
  const cart = await prisma.cart.findUnique({
    where: { userId },
    include: cartInclude,
  });
  if (!cart) return null;

  let total = 0;
  for (const item of cart.cartItems) {
    if (!item.product) continue;
    const livePrice = getLiveUnitPrice(item.product, item.variant);
    if (livePrice !== item.price) {
      await prisma.cartItem.update({
        where: { id: item.id },
        data: { price: livePrice },
      });
      item.price = livePrice;
    }
    total += livePrice * item.quantity;
  }
  total = Math.round(total * 100) / 100;

  let totalPriceAfterDiscount = null;
  let validCouponId = cart.couponId;

  if (cart.coupon) {
    try {
      const calc = await validateAndCalculateCoupon(cart.coupon.name, total, userId);
      totalPriceAfterDiscount = calc.totalAfterDiscount;
    } catch {
      // Coupon no longer qualifies (e.g., expired or fell below minOrderAmount)
      validCouponId = null;
      totalPriceAfterDiscount = null;
    }
  }

  return prisma.cart.update({
    where: { userId },
    data: {
      totalCartPrice: total,
      couponId: validCouponId,
      totalPriceAfterDiscount,
    },
    include: cartInclude,
  });
}

exports.addProductToCart = asyncHandler(async (req, res, next) => {
  const { productId, color, variantId, quantity = 1 } = req.body;
  const qty = Math.max(1, parseInt(quantity, 10) || 1);

  const product = await prisma.product.findUnique({
    where: { id: productId },
    include: { variants: true },
  });
  if (!product) return next(new ApiError("Product not found", 404));

  let variant = null;
  if (variantId) {
    variant = product.variants.find((v) => v.id === variantId);
    if (!variant) return next(new ApiError("Selected product variant not found", 404));
  }

  const availableStock = variant ? variant.quantity : product.quantity;
  if (availableStock <= 0) {
    return next(new ApiError("This product is currently out of stock", 400));
  }

  const itemPrice = getLiveUnitPrice(product, variant);
  const resolvedColor = color || variant?.color || null;

  let cart = await prisma.cart.findUnique({
    where: { userId: req.user.id },
    include: { cartItems: true },
  });

  if (!cart) {
    if (qty > availableStock) {
      return next(new ApiError(`Only ${availableStock} unit(s) available in stock`, 400));
    }
    await prisma.cart.create({
      data: {
        userId: req.user.id,
        totalCartPrice: itemPrice * qty,
        cartItems: {
          create: [
            {
              productId,
              variantId: variant?.id || null,
              color: resolvedColor,
              size: variant?.size || null,
              storage: variant?.storage || null,
              price: itemPrice,
              quantity: qty,
            },
          ],
        },
      },
    });
  } else {
    const existingItem = cart.cartItems.find(
      (item) =>
        item.productId === productId &&
        (item.variantId || null) === (variant?.id || null) &&
        (item.color || null) === resolvedColor
    );

    const nextQty = existingItem ? existingItem.quantity + qty : qty;
    if (nextQty > availableStock) {
      return next(new ApiError(`Only ${availableStock} unit(s) available in stock`, 400));
    }

    if (existingItem) {
      await prisma.cartItem.update({
        where: { id: existingItem.id },
        data: { quantity: nextQty, price: itemPrice },
      });
    } else {
      await prisma.cartItem.create({
        data: {
          cartId: cart.id,
          productId,
          variantId: variant?.id || null,
          color: resolvedColor,
          size: variant?.size || null,
          storage: variant?.storage || null,
          price: itemPrice,
          quantity: qty,
        },
      });
    }
  }

  const finalCart = await syncAndRecalculateCart(req.user.id);
  const formatted = formatCartResponse(finalCart);
  res.status(200).json({
    status: "success",
    message: "Product added to cart successfully",
    numOfCartItems: formatted.cartItems.length,
    data: formatted,
  });
});

exports.getLoggedUserCart = asyncHandler(async (req, res) => {
  const synced = await syncAndRecalculateCart(req.user.id);

  if (!synced) {
    return res.status(200).json({
      status: "success",
      numOfCartItems: 0,
      data: {
        cartItems: [],
        totalCartPrice: 0,
        totalPriceAfterDiscount: null,
      },
    });
  }

  const formatted = formatCartResponse(synced);
  res.status(200).json({
    status: "success",
    numOfCartItems: formatted.cartItems.length,
    data: formatted,
  });
});

exports.removeSpecificCartItem = asyncHandler(async (req, res, next) => {
  const { itemId } = req.params;

  const cart = await prisma.cart.findUnique({
    where: { userId: req.user.id },
    include: { cartItems: true },
  });
  if (!cart) return next(new ApiError("No cart found", 404));

  // Prefer exact cartItem.id match; only fall back to productId if uniquely matched
  let targetItem = cart.cartItems.find((item) => item.id === itemId);
  if (!targetItem) {
    const byProduct = cart.cartItems.filter((item) => item.productId === itemId);
    if (byProduct.length === 1) {
      targetItem = byProduct[0];
    } else if (byProduct.length > 1) {
      return next(new ApiError("Multiple variants of this product exist in cart; specify cart item ID", 400));
    }
  }

  if (!targetItem) {
    return next(new ApiError(`No cart item found with id: ${itemId}`, 404));
  }

  await prisma.cartItem.delete({ where: { id: targetItem.id } });

  const finalCart = await syncAndRecalculateCart(req.user.id);
  const formatted = formatCartResponse(finalCart);
  res.status(200).json({
    status: "success",
    numOfCartItems: formatted.cartItems.length,
    data: formatted,
  });
});

exports.clearCart = asyncHandler(async (req, res) => {
  const cart = await prisma.cart.findUnique({ where: { userId: req.user.id } });
  if (cart) {
    await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
    await prisma.cart.delete({ where: { userId: req.user.id } });
  }
  res.status(204).send();
});

exports.updateCartItemQuantity = asyncHandler(async (req, res, next) => {
  const qty = parseInt(req.body.quantity, 10);
  if (Number.isNaN(qty) || qty < 1) {
    return next(new ApiError("Quantity must be at least 1", 400));
  }
  const { itemId } = req.params;

  const cart = await prisma.cart.findUnique({
    where: { userId: req.user.id },
    include: { cartItems: { include: { product: true, variant: true } } },
  });
  if (!cart) return next(new ApiError(`There is no cart for user ${req.user.id}`, 404));

  let targetItem = cart.cartItems.find((item) => item.id === itemId);
  if (!targetItem) {
    const byProduct = cart.cartItems.filter((item) => item.productId === itemId);
    if (byProduct.length === 1) targetItem = byProduct[0];
  }
  if (!targetItem) return next(new ApiError(`There is no item for this id: ${itemId}`, 404));

  const availableStock = targetItem.variant
    ? targetItem.variant.quantity
    : targetItem.product?.quantity ?? 0;

  if (qty > availableStock) {
    return next(new ApiError(`Only ${availableStock} unit(s) available in stock`, 400));
  }

  const livePrice = getLiveUnitPrice(targetItem.product, targetItem.variant);
  await prisma.cartItem.update({
    where: { id: targetItem.id },
    data: { quantity: qty, price: livePrice },
  });

  const finalCart = await syncAndRecalculateCart(req.user.id);
  const formatted = formatCartResponse(finalCart);
  res.status(200).json({
    status: "success",
    numOfCartItems: formatted.cartItems.length,
    data: formatted,
  });
});

exports.applyCoupon = asyncHandler(async (req, res, next) => {
  const synced = await syncAndRecalculateCart(req.user.id);
  if (!synced || synced.cartItems.length === 0) {
    return next(new ApiError("Your cart is empty", 404));
  }

  const { coupon, totalAfterDiscount } = await validateAndCalculateCoupon(
    req.body.coupon,
    synced.totalCartPrice,
    req.user.id
  );

  const finalCart = await prisma.cart.update({
    where: { userId: req.user.id },
    data: {
      couponId: coupon.id,
      totalPriceAfterDiscount: totalAfterDiscount,
    },
    include: cartInclude,
  });

  const formatted = formatCartResponse(finalCart);
  res.status(200).json({
    status: "success",
    numOfCartItems: formatted.cartItems.length,
    data: formatted,
  });
});
