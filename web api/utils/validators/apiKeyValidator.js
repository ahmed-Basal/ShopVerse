const { check } = require("express-validator");
const validatorMiddleware = require("../../middlewares/validatorMiddleware");

exports.createApiKeyValidator = [
  check("name")
    .notEmpty()
    .withMessage("API Key name is required")
    .isLength({ min: 3, max: 50 })
    .withMessage("API key name must be between 3 and 50 characters"),
  check("expiresAt")
    .optional({ checkFalsy: true })
    .isISO8601()
    .withMessage("Invalid expiration date format (must be ISO8601 string)"),
  check("permissions")
    .isArray({ min: 1 })
    .withMessage("At least one route permission is required"),
  check("permissions.*.route")
    .notEmpty()
    .withMessage("Route is required for each permission item")
    .isString(),
  check("permissions.*.methods")
    .optional()
    .isArray()
    .withMessage("Methods must be an array of strings"),
  check("permissions.*.methods.*")
    .isString()
    .toUpperCase()
    .isIn(["GET", "POST", "PUT", "DELETE", "PATCH", "*"])
    .withMessage("Invalid HTTP method in permission"),
  validatorMiddleware,
];

exports.deleteApiKeyValidator = [
  check("id").notEmpty().withMessage("Invalid API key id format"),
  validatorMiddleware,
];
