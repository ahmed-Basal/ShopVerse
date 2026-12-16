const express = require("express");
const {
  getProductValidator,
  createProductValidator,
  updateProductValidator,
  deleteProductValidator,
} = require("../utils/validators/productValidator");

const {
  getProducts,
  getProduct,
  getRelatedProducts,
  createProduct,
  updateProduct,
  deleteProduct,
  uploadProductImages,
  normalizeProductBody,
  resizeProductImages,
  applyProductCoupon,
} = require("../services/productService");

const authService = require("../services/authService");
const { getContainer } = require("../src/bootstrap");
const reviewsRoute = require("./reviewRoute");

const router = express.Router();

const enforceProductQuota = (req, res, next) => {
  const container = getContainer();
  if (container?.guards?.enforceProductQuota) {
    return container.guards.enforceProductQuota(req, res, next);
  }
  return next();
};

router.use("/:productId/reviews", reviewsRoute);

router
  .route("/")
  .get(getProducts)
  .post(
    authService.protectOrApiKey,
    authService.allowedTo("admin", "manager"),
    uploadProductImages,
    normalizeProductBody,
    createProductValidator,
    enforceProductQuota,
    resizeProductImages,
    createProduct
  );

router.get("/:id/related", getProductValidator, getRelatedProducts);

router
  .route("/:id")
  .get(getProductValidator, getProduct)
  .put(
    authService.protectOrApiKey,
    authService.allowedTo("admin", "manager"),
    uploadProductImages,
    normalizeProductBody,
    updateProductValidator,
    resizeProductImages,
    updateProduct
  )
  .delete(
    authService.protectOrApiKey,
    authService.allowedTo("admin"),
    deleteProductValidator,
    deleteProduct
  );

router.post(
  "/:id/apply-coupon",
  authService.protectOrApiKey,
  authService.allowedTo("user", "admin", "manager"),
  getProductValidator,
  applyProductCoupon
);

module.exports = router;
