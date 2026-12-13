const express = require("express");
const {
  addProductToCart,
  getLoggedUserCart,
  removeSpecificCartItem,
  clearCart,
  updateCartItemQuantity,
  applyCoupon,
} = require("../services/cartService");

const {
  addToCartValidator,
  updateCartQtyValidator,
  applyCouponValidator,
} = require("../utils/validators/cartValidator");

const authService = require("../services/authService");

const router = express.Router();

router.use(
  authService.protectOrApiKey,
  authService.allowedTo("user", "admin", "manager")
);

router
  .route("/")
  .post(addToCartValidator, addProductToCart)
  .get(getLoggedUserCart)
  .delete(clearCart);

router.put("/applyCoupon", applyCouponValidator, applyCoupon);

router
  .route("/:itemId")
  .put(updateCartQtyValidator, updateCartItemQuantity)
  .delete(removeSpecificCartItem);

module.exports = router;
