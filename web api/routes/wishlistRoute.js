const express = require("express");
const {
  addProductToWishlist,
  removeProductFromWishlist,
  getLoggedUserWishlist,
} = require("../services/wishlistService");
const {
  addWishlistValidator,
  removeWishlistValidator,
} = require("../utils/validators/wishlistValidator");
const authService = require("../services/authService");

const router = express.Router();

router.use(
  authService.protectOrApiKey,
  authService.allowedTo("user", "admin", "manager")
);

router
  .route("/")
  .post(addWishlistValidator, addProductToWishlist)
  .get(getLoggedUserWishlist);

router.delete("/:productId", removeWishlistValidator, removeProductFromWishlist);

module.exports = router;
