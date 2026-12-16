const crypto = require("crypto");
const jwt = require("jsonwebtoken");

const REFRESH_COOKIE_NAME = "shopverse_refresh_token";
const REFRESH_TTL_DAYS = parseInt(process.env.REFRESH_TOKEN_DAYS, 10) || 30;

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET_KEY || process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET or JWT_SECRET_KEY must be configured");
  }
  return secret;
};

// Issues JWT carrying userId + verified tenant claim (tid) + tenantRole
const createToken = (userId, tenantId = null, tenantRole = null) => {
  const payload = { userId };
  if (tenantId) payload.tid = tenantId;
  if (tenantRole) payload.tenantRole = tenantRole;
  return jwt.sign(payload, getJwtSecret(), {
    expiresIn: process.env.JWT_ACCESS_EXPIRE_TIME || "15m",
  });
};

const hashToken = (rawToken) =>
  crypto.createHash("sha256").update(String(rawToken)).digest("hex");

const generateRefreshToken = () => {
  const raw = crypto.randomBytes(48).toString("hex");
  const tokenHash = hashToken(raw);
  const expiresAt = new Date(Date.now() + REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000);
  return { raw, tokenHash, expiresAt };
};

const setRefreshCookie = (res, rawToken, expiresAt) => {
  const isProd = process.env.NODE_ENV === "production";
  res.cookie(REFRESH_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? "strict" : "lax",
    expires: expiresAt,
    path: "/api/v1/auth",
  });
};

const clearRefreshCookie = (res) => {
  const isProd = process.env.NODE_ENV === "production";
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? "strict" : "lax",
    path: "/api/v1/auth",
  });
};

module.exports = createToken;
module.exports.createToken = createToken;
module.exports.hashToken = hashToken;
module.exports.generateRefreshToken = generateRefreshToken;
module.exports.setRefreshCookie = setRefreshCookie;
module.exports.clearRefreshCookie = clearRefreshCookie;
module.exports.REFRESH_COOKIE_NAME = REFRESH_COOKIE_NAME;
