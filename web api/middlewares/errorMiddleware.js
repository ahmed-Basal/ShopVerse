const ApiError = require("../utils/apiError");
const logger = require("../utils/logger");

const sendErrorForDev = (err, res) =>
  res.status(err.statusCode).json({
    status: err.status,
    error: err,
    message: err.message,
    stack: err.stack,
  });

const sendErrorForProd = (err, res) => {
  if (err.isOperational) {
    return res.status(err.statusCode).json({
      status: err.status,
      message: err.message,
    });
  }
  logger.error({ err }, "Unexpected non-operational error");
  return res.status(500).json({
    status: "error",
    message: "Something went wrong. Please try again later.",
  });
};

const handleJwtInvalidSignature = () =>
  new ApiError("Invalid token, please login again.", 401);

const handleJwtExpired = () =>
  new ApiError("Expired token, please login again.", 401);

const handleMulterError = (err) => {
  if (err.code === "LIMIT_FILE_SIZE") {
    return new ApiError("Uploaded file exceeds the 5MB size limit.", 400);
  }
  return new ApiError(err.message || "File upload error.", 400);
};

const handlePrismaUniqueError = (err) => {
  const target = Array.isArray(err.meta?.target) ? err.meta.target.join(", ") : "unique field";
  return new ApiError(`Duplicate value for field: ${target}`, 400);
};

const handlePrismaForeignKeyError = () =>
  new ApiError("Invalid reference ID provided", 400);

const handlePrismaNotFoundError = () =>
  new ApiError("Requested resource not found", 404);

const globalError = (err, req, res, next) => {
  let normalized = err;
  if (normalized.name === "JsonWebTokenError") normalized = handleJwtInvalidSignature();
  if (normalized.name === "TokenExpiredError") normalized = handleJwtExpired();
  if (normalized.name === "MulterError") normalized = handleMulterError(normalized);
  if (normalized.code === "P2002") normalized = handlePrismaUniqueError(normalized);
  if (normalized.code === "P2003") normalized = handlePrismaForeignKeyError();
  if (normalized.code === "P2025") normalized = handlePrismaNotFoundError();

  normalized.statusCode = normalized.statusCode || 500;
  normalized.status = normalized.status || "error";

  if (normalized.statusCode >= 500) {
    logger.error(
      { err: normalized, path: req.originalUrl, method: req.method },
      "Server error"
    );
  }

  if (process.env.NODE_ENV === "development") {
    return sendErrorForDev(normalized, res);
  }
  return sendErrorForProd(normalized, res);
};

module.exports = globalError;
