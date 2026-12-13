const express = require("express");
const {
  createSubCategory,
  getSubCategory,
  getSubCategories,
  updateSubCategory,
  deleteSubCategory,
  setCategoryIdToBody,
  createFilterObj,
  uploadSubCategoryImage,
  resizeImage,
} = require("../services/subcategoryService");
const {
  createSubCategoryValidator,
  getSubCategoryValidator,
  updateSubCategoryValidator,
  deleteSubCategoryValidator,
} = require("../utils/validators/subcategoryValidator");
const authService = require("../services/authService");

const router = express.Router({ mergeParams: true });

router
  .route("/")
  .post(
    authService.protectOrApiKey,
    authService.allowedTo("admin", "manager"),
    uploadSubCategoryImage,
    setCategoryIdToBody,
    createSubCategoryValidator,
    resizeImage,
    createSubCategory
  )
  .get(createFilterObj, getSubCategories);

router
  .route("/:id")
  .get(getSubCategoryValidator, getSubCategory)
  .put(
    authService.protectOrApiKey,
    authService.allowedTo("admin", "manager"),
    uploadSubCategoryImage,
    updateSubCategoryValidator,
    resizeImage,
    updateSubCategory
  )
  .delete(
    authService.protectOrApiKey,
    authService.allowedTo("admin"),
    deleteSubCategoryValidator,
    deleteSubCategory
  );

module.exports = router;
