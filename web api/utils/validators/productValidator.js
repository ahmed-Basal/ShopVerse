const slugify = require("slugify");
const { check, body } = require("express-validator");
const validatorMiddleware = require("../../middlewares/validatorMiddleware");
const prisma = require("../../config/prismaClient");

exports.createProductValidator = [
  check("title")
    .notEmpty()
    .withMessage("Product title is required")
    .isLength({ min: 3, max: 200 })
    .withMessage("Product title must be between 3 and 200 characters")
    .custom((val, { req }) => {
      req.body.slug = slugify(val, { lower: true });
      return true;
    }),
  check("description")
    .notEmpty()
    .withMessage("Product description is required")
    .isLength({ max: 3000 })
    .withMessage("Too long description"),
  check("quantity")
    .notEmpty()
    .withMessage("Product quantity is required")
    .isInt({ min: 0 })
    .withMessage("Product quantity must be a non-negative integer"),
  check("sold")
    .optional()
    .isInt({ min: 0 })
    .withMessage("Sold count must be a non-negative integer"),
  check("price")
    .notEmpty()
    .withMessage("Product price is required")
    .isFloat({ gt: 0 })
    .withMessage("Product price must be greater than 0"),
  check("priceAfterDiscount")
    .optional({ checkFalsy: true })
    .isFloat({ min: 0 })
    .withMessage("priceAfterDiscount must be a valid non-negative number")
    .toFloat()
    .custom((value, { req }) => {
      if (Number(req.body.price) <= value) {
        throw new Error("priceAfterDiscount must be lower than price");
      }
      return true;
    }),
  check("imageCover").custom((val, { req }) => {
    const hasUploadedFile = Boolean(req.files?.imageCover && req.files.imageCover.length > 0);
    if (!val && !hasUploadedFile) {
      throw new Error("Product imageCover is required");
    }
    return true;
  }),
  check("category")
    .custom((val, { req }) => {
      const categoryId = val || req.body.categoryId;
      if (!categoryId) {
        return Promise.reject(new Error("Product must belong to a category"));
      }
      req.body.category = categoryId;
      return prisma.category.findUnique({ where: { id: categoryId } }).then((category) => {
        if (!category) {
          return Promise.reject(new Error(`No category for this id: ${categoryId}`));
        }
      });
    }),
  check("subCategory").optional({ checkFalsy: true }),
  check("brand").optional({ checkFalsy: true }),
  validatorMiddleware,
];

exports.getProductValidator = [
  check("id").notEmpty().withMessage("Invalid ID format"),
  validatorMiddleware,
];

exports.updateProductValidator = [
  check("id").notEmpty().withMessage("Invalid ID format"),
  body("title")
    .optional()
    .isLength({ min: 3, max: 200 })
    .withMessage("Product title must be between 3 and 200 characters")
    .custom((val, { req }) => {
      req.body.slug = slugify(val, { lower: true });
      return true;
    }),
  check("quantity")
    .optional()
    .isInt({ min: 0 })
    .withMessage("Quantity must be a non-negative integer"),
  check("price")
    .optional()
    .isFloat({ gt: 0 })
    .withMessage("Price must be greater than 0"),
  validatorMiddleware,
];

exports.deleteProductValidator = [
  check("id").notEmpty().withMessage("Invalid ID format"),
  validatorMiddleware,
];
