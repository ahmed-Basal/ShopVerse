const { check } = require("express-validator");
const validatorMiddleware = require("../../middlewares/validatorMiddleware");

exports.addressBodyValidator = [
  check("alias").optional().isLength({ max: 50 }).withMessage("Alias max 50 chars"),
  check("details")
    .notEmpty()
    .withMessage("Address details are required")
    .isLength({ min: 3, max: 300 })
    .withMessage("Address details must be between 3 and 300 characters"),
  check("city")
    .notEmpty()
    .withMessage("City is required")
    .isLength({ min: 2, max: 80 })
    .withMessage("City must be between 2 and 80 characters"),
  check("phone")
    .notEmpty()
    .withMessage("Phone number is required")
    .matches(/^\+?[0-9\s-]{8,18}$/)
    .withMessage("Invalid phone number"),
  check("postalCode").optional({ checkFalsy: true }).isLength({ max: 20 }),
  check("isDefault").optional().isBoolean(),
  validatorMiddleware,
];

exports.addressIdValidator = [
  check("addressId").notEmpty().withMessage("Address ID is required"),
  validatorMiddleware,
];
