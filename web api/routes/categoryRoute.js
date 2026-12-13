const express = require("express");
const {
  getCategoryValidator,
  createCategoryValidator,
  updateCategoryValidator,
  deleteCategoryValidator,
} = require("../utils/validators/categoryValidator");
const {
  getCategories,
  getCategory,
  createCategory,
  updateCategory,
  deleteCategory,
  uploadCategoryImage,
  resizeImage,
} = require("../services/categoryService");
const authService = require("../services/authService");
const subcategoriesRoute = require("./subCategoryRoute");

const router = express.Router();

router.use("/:categoryId/subcategories", subcategoriesRoute);

router
  .route("/")
  .get(getCategories)
  .post(
    authService.protectOrApiKey,
    authService.allowedTo("admin", "manager"),
    uploadCategoryImage,
    createCategoryValidator,
    resizeImage,
    createCategory
  );

router
  .route("/:id")
  .get(getCategoryValidator, getCategory)
  .put(
    authService.protectOrApiKey,
    authService.allowedTo("admin", "manager"),
    uploadCategoryImage,
    updateCategoryValidator,
    resizeImage,
    updateCategory
  )
  .delete(
    authService.protectOrApiKey,
    authService.allowedTo("admin"),
    deleteCategoryValidator,
    deleteCategory
  );

module.exports = router;
