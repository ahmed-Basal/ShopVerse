const { check } = require("express-validator");
const validatorMiddleware = require("../../middlewares/validatorMiddleware");

exports.addToCartValidator = [
  check("productId").notEmpty().withMessage("productId is required").isString(),
  check("quantity")
    .optional()
    .isInt({ min: 1, max: 99 })
    .withMessage("Quantity must be between 1 and 99"),
  check("color").optional({ checkFalsy: true }).isString(),
  check("variantId").optional({ checkFalsy: true }).isString(),
  validatorMiddleware,
];

exports.updateCartQtyValidator = [
  check("itemId").notEmpty().withMessage("Cart item ID is required"),
  check("quantity")
    .notEmpty()
    .withMessage("Quantity is required")
    .isInt({ min: 1, max: 99 })
    .withMessage("Quantity must be between 1 and 99"),
  validatorMiddleware,
];

exports.applyCouponValidator = [
  check("coupon")
    .notEmpty()
    .withMessage("Coupon code is required")
    .isString()
    .isLength({ min: 2, max: 50 }),
  validatorMiddleware,
];
