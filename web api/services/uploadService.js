const asyncHandler = require("express-async-handler");
const { v4: uuidv4 } = require("uuid");
const sharp = require("sharp");
const ApiError = require("../utils/apiError");
const { uploadSingleImage } = require("../middlewares/uploadImageMiddleware");
const { saveImage, buildImageUrl } = require("../utils/storage");

exports.uploadFileMiddleware = uploadSingleImage("file");

exports.uploadImage = asyncHandler(async (req, res, next) => {
  if (!req.file) {
    return next(new ApiError("Please provide an image file to upload", 400));
  }

  const filename = `upload-${uuidv4()}-${Date.now()}.jpeg`;
  const buffer = await sharp(req.file.buffer)
    .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
    .toFormat("jpeg")
    .jpeg({ quality: 90 })
    .toBuffer();

  const saved = await saveImage(buffer, "products", filename);
  const fileUrl = buildImageUrl(saved, "products");

  return res.status(201).json({
    status: "success",
    message: "Image uploaded successfully",
    data: {
      url: fileUrl,
      filename: saved,
    },
  });
});
