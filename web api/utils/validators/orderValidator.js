const { check } = require("express-validator");
const validatorMiddleware = require("../../middlewares/validatorMiddleware");

exports.createOrderValidator = [
  check("cartId").notEmpty().withMessage("cartId is required"),
  check("shippingAddress").optional().isObject().withMessage("shippingAddress must be an object"),
  check("shippingAddress.details")
    .optional({ checkFalsy: true })
    .isLength({ min: 3, max: 300 }),
  check("shippingAddress.city")
    .optional({ checkFalsy: true })
    .isLength({ min: 2, max: 80 }),
  check("shippingAddress.phone")
    .optional({ checkFalsy: true })
    .matches(/^\+?[0-9\s-]{8,18}$/)
    .withMessage("Invalid shipping phone number"),
  check("shippingAddress.postalCode").optional({ checkFalsy: true }).isLength({ max: 20 }),
  validatorMiddleware,
];

exports.orderIdValidator = [
  check("id").notEmpty().withMessage("Order ID is required"),
  validatorMiddleware,
];

exports.updateOrderStatusValidator = [
  check("id").notEmpty().withMessage("Order ID is required"),
  check("status")
    .notEmpty()
    .withMessage("status is required")
    .isIn(["pending", "confirmed", "processing", "shipped", "delivered", "cancelled", "refunded"])
    .withMessage("Invalid order status"),
  check("trackingNumber").optional({ checkFalsy: true }).isString().isLength({ max: 100 }),
  check("carrier").optional({ checkFalsy: true }).isString().isLength({ max: 100 }),
  validatorMiddleware,
];

exports.cancelOrderValidator = [
  check("id").notEmpty().withMessage("Order ID is required"),
  check("reason").optional({ checkFalsy: true }).isString().isLength({ max: 300 }),
  validatorMiddleware,
];
