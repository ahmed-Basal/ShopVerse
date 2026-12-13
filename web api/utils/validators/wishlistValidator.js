const { check } = require("express-validator");
const validatorMiddleware = require("../../middlewares/validatorMiddleware");

exports.addWishlistValidator = [
  check("productId").notEmpty().withMessage("productId is required").isString(),
  validatorMiddleware,
];

exports.removeWishlistValidator = [
  check("productId").notEmpty().withMessage("productId param is required").isString(),
  validatorMiddleware,
];
