const slugify = require("slugify");
const { check, body } = require("express-validator");
const validatorMiddleware = require("../../middlewares/validatorMiddleware");
const prisma = require("../../config/prismaClient");

exports.createUserValidator = [
  check("name")
    .notEmpty()
    .withMessage("User name is required")
    .isLength({ min: 3, max: 64 })
    .withMessage("User name must be between 3 and 64 characters")
    .custom((val, { req }) => {
      req.body.slug = slugify(val, { lower: true });
      return true;
    }),

  check("email")
    .notEmpty()
    .withMessage("Email is required")
    .isEmail()
    .withMessage("Invalid email address")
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
      if (req.body.passwordConfirm !== undefined && password !== req.body.passwordConfirm) {
        throw new Error("Password confirmation does not match");
      }
      return true;
    }),

  check("phone")
    .optional({ checkFalsy: true })
    .matches(/^\+?[0-9\s-]{8,18}$/)
    .withMessage("Invalid phone number"),

  check("profileImg").optional(),
  check("role")
    .optional()
    .isIn(["user", "manager", "admin"])
    .withMessage("Role must be user, manager, or admin"),

  validatorMiddleware,
];

exports.getUserValidator = [
  check("id").notEmpty().withMessage("Invalid User id format"),
  validatorMiddleware,
];

exports.updateUserValidator = [
  check("id").notEmpty().withMessage("Invalid User id format"),
  body("name")
    .optional()
    .isLength({ min: 2, max: 64 })
    .withMessage("Name must be between 2 and 64 characters")
    .custom((val, { req }) => {
      req.body.slug = slugify(val, { lower: true });
      return true;
    }),
  check("email")
    .optional()
    .isEmail()
    .withMessage("Invalid email address")
    .custom((val, { req }) =>
      prisma.user
        .findUnique({ where: { email: val.trim().toLowerCase() } })
        .then((user) => {
          if (user && user.id !== req.params.id) {
            return Promise.reject(new Error("E-mail already in use"));
          }
        })
    ),
  check("phone")
    .optional({ checkFalsy: true })
    .matches(/^\+?[0-9\s-]{8,18}$/)
    .withMessage("Invalid phone number"),
  check("profileImg").optional(),
  check("role")
    .optional()
    .isIn(["user", "manager", "admin"])
    .withMessage("Role must be user, manager, or admin"),
  check("active").optional().isBoolean().withMessage("Active must be a boolean"),
  validatorMiddleware,
];

// Admin resets a target user's password — does NOT require target's currentPassword!
exports.changeUserPasswordValidator = [
  check("id").notEmpty().withMessage("Invalid User id format"),
  body("password")
    .custom((val, { req }) => {
      const pwd = val || req.body.newPassword;
      if (!pwd || pwd.length < 6 || pwd.length > 64) {
        throw new Error("New password must be between 6 and 64 characters");
      }
      if (req.body.passwordConfirm !== undefined && pwd !== req.body.passwordConfirm) {
        throw new Error("Password confirmation does not match");
      }
      return true;
    }),
  validatorMiddleware,
];

// Self-service password change — REQUIRES currentPassword!
exports.changeLoggedUserPasswordValidator = [
  body("currentPassword")
    .notEmpty()
    .withMessage("Current password is required"),
  body("password").custom((val, { req }) => {
    const pwd = val || req.body.newPassword;
    if (!pwd || pwd.length < 6 || pwd.length > 64) {
      throw new Error("New password must be between 6 and 64 characters");
    }
    if (req.body.passwordConfirm !== undefined && pwd !== req.body.passwordConfirm) {
      throw new Error("Password confirmation does not match");
    }
    return true;
  }),
  validatorMiddleware,
];

exports.deleteUserValidator = [
  check("id").notEmpty().withMessage("Invalid User id format"),
  validatorMiddleware,
];

exports.updateLoggedUserValidator = [
  body("name")
    .optional()
    .isLength({ min: 2, max: 64 })
    .withMessage("Name must be between 2 and 64 characters")
    .custom((val, { req }) => {
      req.body.slug = slugify(val, { lower: true });
      return true;
    }),
  check("email")
    .optional()
    .isEmail()
    .withMessage("Invalid email address")
    .custom((val, { req }) =>
      prisma.user
        .findUnique({ where: { email: val.trim().toLowerCase() } })
        .then((user) => {
          if (user && user.id !== req.user.id) {
            return Promise.reject(new Error("E-mail already in use"));
          }
        })
    ),
  check("phone")
    .optional({ checkFalsy: true })
    .matches(/^\+?[0-9\s-]{8,18}$/)
    .withMessage("Invalid phone number"),
  validatorMiddleware,
];
