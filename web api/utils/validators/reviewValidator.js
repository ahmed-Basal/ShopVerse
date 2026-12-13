const { check } = require("express-validator");
const validatorMiddleware = require("../../middlewares/validatorMiddleware");
const prisma = require("../../config/prismaClient");

exports.createReviewValidator = [
  check("title").optional().isLength({ max: 1000 }).withMessage("Review title too long"),
  check("ratings")
    .notEmpty()
    .withMessage("Ratings value is required")
    .isFloat({ min: 1, max: 5 })
    .withMessage("Ratings value must be between 1 and 5"),
  check("user").notEmpty().withMessage("Invalid Review user id format"),
  check("product")
    .notEmpty()
    .withMessage("Invalid Review product id format")
    .custom((val, { req }) =>
      prisma.review
        .findFirst({
          where: { userId: req.user.id, productId: req.body.product },
        })
        .then((review) => {
          if (review) {
            return Promise.reject(new Error("You have already reviewed this product"));
          }
        })
    ),
  validatorMiddleware,
];

exports.getReviewValidator = [
  check("id").notEmpty().withMessage("Invalid Review id format"),
  validatorMiddleware,
];

exports.updateReviewValidator = [
  check("id").notEmpty().withMessage("Invalid Review id format"),
  check("title").optional().isLength({ max: 1000 }).withMessage("Review title too long"),
  check("ratings")
    .optional()
    .isFloat({ min: 1, max: 5 })
    .withMessage("Ratings value must be between 1 and 5"),
  validatorMiddleware,
];

exports.deleteReviewValidator = [
  check("id").notEmpty().withMessage("Invalid Review id format"),
  validatorMiddleware,
];
