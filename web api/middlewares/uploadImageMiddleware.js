const multer = require("multer");
const ApiError = require("../utils/apiError");

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const MAX_FILE_SIZE_BYTES = parseInt(process.env.MAX_UPLOAD_BYTES, 10) || 5 * 1024 * 1024; // 5MB

const multerOptions = () => {
  const multerStorage = multer.memoryStorage();

  const multerFilter = (req, file, cb) => {
    if (ALLOWED_MIME_TYPES.has((file.mimetype || "").toLowerCase())) {
      cb(null, true);
    } else {
      cb(new ApiError("Only JPEG, PNG, WebP, or GIF images are allowed", 400), false);
    }
  };

  return multer({
    storage: multerStorage,
    fileFilter: multerFilter,
    limits: {
      fileSize: MAX_FILE_SIZE_BYTES,
      files: 6,
    },
  });
};

exports.uploadSingleImage = (fieldName) => multerOptions().single(fieldName);

exports.uploadMixOfImages = (arrayOfFields) =>
  multerOptions().fields(arrayOfFields);
