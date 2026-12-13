const { check } = require("express-validator");
const validatorMiddleware = require("../../middlewares/validatorMiddleware");

exports.createCouponValidator = [
  check("name")
    .notEmpty()
    .withMessage("Coupon name is required")
    .isLength({ min: 3, max: 40 })
    .withMessage("Coupon name must be between 3 and 40 characters"),
  check("expire")
    .notEmpty()
    .withMessage("Expiration date is required")
    .isISO8601()
    .withMessage("Valid ISO8601 expiration date is required"),
  check("discountType")
    .optional()
    .isIn(["percentage", "fixed"])
    .withMessage("discountType must be percentage or fixed"),
  check("discount")
    .notEmpty()
    .withMessage("Discount value is required")
    .isFloat({ gt: 0 })
    .withMessage("Discount must be greater than 0")
    .custom((val, { req }) => {
      const type = req.body.discountType || "percentage";
      if (type === "percentage" && Number(val) > 100) {
        throw new Error("Percentage discount cannot exceed 100");
      }
      return true;
    }),
  check("maxUses").optional({ checkFalsy: true }).isInt({ min: 1 }),
  check("perUserLimit").optional({ checkFalsy: true }).isInt({ min: 1 }),
  check("minOrderAmount").optional({ checkFalsy: true }).isFloat({ min: 0 }),
  check("maxDiscountAmount").optional({ checkFalsy: true }).isFloat({ gt: 0 }),
  check("isActive").optional().isBoolean(),
  validatorMiddleware,
];

exports.updateCouponValidator = [
  check("id").notEmpty().withMessage("Coupon ID is required"),
  check("name").optional().isLength({ min: 3, max: 40 }),
  check("expire").optional().isISO8601(),
  check("discountType").optional().isIn(["percentage", "fixed"]),
  check("discount")
    .optional()
    .isFloat({ gt: 0 })
    .custom((val, { req }) => {
      if ((req.body.discountType || "percentage") === "percentage" && Number(val) > 100) {
        throw new Error("Percentage discount cannot exceed 100");
      }
      return true;
    }),
  check("maxUses").optional({ nullable: true }).isInt({ min: 1 }),
  check("perUserLimit").optional({ nullable: true }).isInt({ min: 1 }),
  check("minOrderAmount").optional({ nullable: true }).isFloat({ min: 0 }),
  check("maxDiscountAmount").optional({ nullable: true }).isFloat({ gt: 0 }),
  check("isActive").optional().isBoolean(),
  validatorMiddleware,
];

exports.couponIdValidator = [
  check("id").notEmpty().withMessage("Coupon ID is required"),
  validatorMiddleware,
];
