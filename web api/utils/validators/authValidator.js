const slugify = require("slugify");
const { check } = require("express-validator");
const validatorMiddleware = require("../../middlewares/validatorMiddleware");
const prisma = require("../../config/prismaClient");

exports.signupValidator = [
  check("name")
    .notEmpty()
    .withMessage("Name is required")
    .isLength({ min: 3, max: 64 })
    .withMessage("Name must be between 3 and 64 characters")
    .custom((val, { req }) => {
      req.body.slug = slugify(val, { lower: true });
      return true;
    }),

  check("email")
    .notEmpty()
    .withMessage("Email is required")
    .isEmail()
    .withMessage("Invalid email address")
    .normalizeEmail({ gmail_remove_dots: false })
    .custom((val) =>
      prisma.user
        .findUnique({ where: { email: val.trim().toLowerCase() } })
        .then((user) => {
          if (user) {
            return Promise.reject(new Error("E-mail already in use"));
          }
        })
    ),

  check("password")
    .notEmpty()
    .withMessage("Password is required")
    .isLength({ min: 6, max: 64 })
    .withMessage("Password must be between 6 and 64 characters")
    .custom((password, { req }) => {
      const confirm = req.body.passwordConfirm || req.body.rePassword;
      if (password !== confirm) {
        throw new Error("Password confirmation does not match");
      }
      return true;
    }),

  check("passwordConfirm").custom((val, { req }) => {
    const confirm = req.body.passwordConfirm || req.body.rePassword;
    if (!confirm) {
      throw new Error("Password confirmation is required");
    }
    return true;
  }),

  validatorMiddleware,
];

exports.loginValidator = [
  check("email")
    .notEmpty()
    .withMessage("Email is required")
    .isEmail()
    .withMessage("Invalid email address"),
  check("password")
    .notEmpty()
    .withMessage("Password is required")
    .isLength({ min: 6, max: 64 })
    .withMessage("Password must be between 6 and 64 characters"),
  validatorMiddleware,
];

exports.forgotPasswordValidator = [
  check("email")
    .notEmpty()
    .withMessage("Email is required")
    .isEmail()
    .withMessage("Invalid email address"),
  validatorMiddleware,
];

exports.verifyResetCodeValidator = [
  check("email")
    .optional({ checkFalsy: true })
    .isEmail()
    .withMessage("Invalid email address"),
  check("resetCode")
    .notEmpty()
    .withMessage("Reset code is required")
    .isLength({ min: 6, max: 6 })
    .withMessage("Reset code must be 6 digits"),
  validatorMiddleware,
];

exports.resetPasswordValidator = [
  check("email")
    .notEmpty()
    .withMessage("Email is required")
    .isEmail()
    .withMessage("Invalid email address"),
  check("newPassword")
    .notEmpty()
    .withMessage("New password is required")
    .isLength({ min: 6, max: 64 })
    .withMessage("New password must be between 6 and 64 characters"),
  validatorMiddleware,
];
