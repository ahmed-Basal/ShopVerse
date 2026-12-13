const express = require("express");
const authService = require("../services/authService");
const { uploadFileMiddleware, uploadImage } = require("../services/uploadService");

const router = express.Router();

router.post(
  "/",
  authService.protectOrApiKey,
  authService.allowedTo("admin", "manager"),
  uploadFileMiddleware,
  uploadImage
);

module.exports = router;
