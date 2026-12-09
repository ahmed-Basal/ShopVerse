const ApiError = require("../utils/apiError");

const sendErrorForDev = (err, res) =>
  res.status(err.statusCode).json({
    status: err.status,
    error: err,
    message: err.message,
    stack: err.stack,
  });

const sendErrorForProd = (err, res) =>
  res.status(err.statusCode).json({
    status: err.status,
    message: err.message,
  });

const handleJwtInvalidSignature = () =>
  new ApiError("Invalid token, please login again..", 401);

const handleJwtExpired = () =>
  new ApiError("Expired token, please login again..", 401);

const handlePrismaUniqueError = (err) => {
  const target = Array.isArray(err.meta?.target) ? err.meta.target.join(", ") : "unique field";
  return new ApiError(`Duplicate value for field: ${target}`, 400);
};

const handlePrismaForeignKeyError = () =>
  new ApiError("Invalid reference ID provided", 400);

const handlePrismaNotFoundError = () =>
  new ApiError("Requested resource not found", 404);

const globalError = (err, req, res, next) => {
  if (err.name === "JsonWebTokenError") err = handleJwtInvalidSignature();
  if (err.name === "TokenExpiredError") err = handleJwtExpired();
  if (err.code === "P2002") err = handlePrismaUniqueError(err);
  if (err.code === "P2003") err = handlePrismaForeignKeyError();
  if (err.code === "P2025") err = handlePrismaNotFoundError();

  err.statusCode = err.statusCode || 500;
  err.status = err.status || "error";
  if (process.env.NODE_ENV === "development") {
    sendErrorForDev(err, res);
  } else {
    sendErrorForProd(err, res);
  }
};

module.exports = globalError;
