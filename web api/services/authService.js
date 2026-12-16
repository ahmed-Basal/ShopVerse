const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const slugify = require("slugify");
const asyncHandler = require("express-async-handler");
const ApiError = require("../utils/apiError");
const { enqueueEmail } = require("../utils/emailQueue");
const {
  createToken,
  hashToken,
  generateRefreshToken,
  setRefreshCookie,
  clearRefreshCookie,
  REFRESH_COOKIE_NAME,
} = require("../utils/createToken");
const { buildImageUrl } = require("../utils/storage");
const prisma = require("../config/prismaClient");

const MAX_RESET_ATTEMPTS = 5;

const sanitizeUser = (user) => {
  if (!user) return null;
  const {
    password,
    passwordResetCode,
    passwordResetExpires,
    passwordResetVerified,
    passwordResetAttempts,
    emailVerifyToken,
    emailVerifyExpires,
    ...rest
  } = user;
  return {
    ...rest,
    _id: rest.id,
    profileImg: buildImageUrl(rest.profileImg, "users"),
  };
};

// Issue access JWT (carrying verified tid + tenantRole claims) + DB-backed HttpOnly refresh token cookie
async function issueSessionTokens(user, req, res, familyId = null) {
  let tenantId = req.tenantId || null;
  let tenantRole = null;

  if (tenantId) {
    const membership = await prisma.raw.tenantMembership.findUnique({
      where: { tenantId_userId: { tenantId, userId: user.id } },
    });
    if (membership) {
      tenantRole = membership.role;
    } else {
      // Check if user owns/belongs to another tenant as primary workspace
      const primaryMembership = await prisma.raw.tenantMembership.findFirst({
        where: { userId: user.id },
        orderBy: { createdAt: "asc" },
      });
      if (primaryMembership) {
        tenantId = primaryMembership.tenantId;
        tenantRole = primaryMembership.role;
      }
    }
  }

  const accessToken = createToken(user.id, tenantId, tenantRole);
  const { raw, tokenHash, expiresAt } = generateRefreshToken();
  const family = familyId || crypto.randomUUID();

  await prisma.refreshToken.create({
    data: {
      tokenHash,
      familyId: family,
      userId: user.id,
      expiresAt,
      userAgent: (req.headers["user-agent"] || "").slice(0, 255) || null,
      ip: req.ip || null,
    },
  });

  setRefreshCookie(res, raw, expiresAt);
  return { accessToken, refreshToken: raw, tenantId, tenantRole };
}

// Convert route pattern like "/api/v1/orders/:id" into safe regex
function matchRoutePattern(pattern, actualPath) {
  const trimmed = (pattern || "").trim();
  if (trimmed === "*") return true;
  const escaped = trimmed
    .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
    .replace(/:[^/]+/g, "[^/]+")
    .replace(/\*/g, ".*");
  const regex = new RegExp(`^${escaped}/?$`, "i");
  return regex.test(actualPath);
}

// ─── SIGNUP (with Soft-Enforced Email Verification) ──────────────────────────
exports.signup = asyncHandler(async (req, res) => {
  const hashedPassword = await bcrypt.hash(req.body.password, 12);
  const rawVerifyToken = crypto.randomBytes(32).toString("hex");
  const verifyTokenHash = hashToken(rawVerifyToken);

  const user = await prisma.user.create({
    data: {
      name: req.body.name.trim(),
      slug: req.body.slug || slugify(req.body.name, { lower: true }),
      email: req.body.email.trim().toLowerCase(),
      phone: req.body.phone || null,
      password: hashedPassword,
      isEmailVerified: false,
      emailVerifyToken: verifyTokenHash,
      emailVerifyExpires: new Date(Date.now() + 24 * 60 * 60 * 1000),
    },
  });

  const frontendUrl = (process.env.FRONTEND_URL || "http://localhost:4200").replace(/\/$/, "");
  const verifyUrl = `${frontendUrl}/verify-email/${rawVerifyToken}`;

  await enqueueEmail({
    type: "VERIFY_EMAIL",
    to: user.email,
    subject: "Verify your ShopVerse email address",
    data: { name: user.name, verifyUrl },
    userId: user.id,
  });

  if (req.tenantId) {
    await prisma.raw.tenantMembership.upsert({
      where: { tenantId_userId: { tenantId: req.tenantId, userId: user.id } },
      update: {},
      create: { tenantId: req.tenantId, userId: user.id, role: "customer" },
    });
  }

  const { accessToken, tenantId, tenantRole } = await issueSessionTokens(user, req, res);

  const response = { data: sanitizeUser(user), token: accessToken, tenantId, tenantRole };
  if (process.env.NODE_ENV === "development") {
    response.devVerifyToken = rawVerifyToken;
  }
  res.status(201).json(response);
});

// ─── LOGIN (Rejects inactive users) ──────────────────────────────────────────
exports.login = asyncHandler(async (req, res, next) => {
  const email = (req.body.email || "").trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });

  if (!user || !(await bcrypt.compare(req.body.password, user.password))) {
    return next(new ApiError("Incorrect email or password", 401));
  }

  if (!user.active) {
    return next(
      new ApiError("This account has been deactivated. Please contact support.", 403)
    );
  }

  const { accessToken, tenantId, tenantRole } = await issueSessionTokens(user, req, res);
  res.status(200).json({ data: sanitizeUser(user), token: accessToken, tenantId, tenantRole });
});

// ─── REFRESH TOKEN (Rotation + Reuse Detection) ──────────────────────────────
exports.refreshAccessToken = asyncHandler(async (req, res, next) => {
  const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken;
  if (!rawRefresh) {
    return next(new ApiError("Refresh token is missing. Please login again.", 401));
  }

  const tokenHash = hashToken(rawRefresh);
  const existing = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!existing) {
    clearRefreshCookie(res);
    return next(new ApiError("Invalid refresh token. Please login again.", 401));
  }

  // Reuse detection: if token was already revoked, revoke entire family!
  if (existing.revokedAt) {
    await prisma.refreshToken.updateMany({
      where: { familyId: existing.familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    clearRefreshCookie(res);
    return next(new ApiError("Refresh token reuse detected. Please login again.", 401));
  }

  if (existing.expiresAt < new Date()) {
    clearRefreshCookie(res);
    return next(new ApiError("Refresh token expired. Please login again.", 401));
  }

  if (!existing.user || !existing.user.active) {
    clearRefreshCookie(res);
    return next(new ApiError("User account is inactive or no longer exists.", 401));
  }

  // Revoke used token and rotate in same family
  await prisma.refreshToken.update({
    where: { id: existing.id },
    data: { revokedAt: new Date() },
  });

  const { accessToken } = await issueSessionTokens(existing.user, req, res, existing.familyId);
  res.status(200).json({
    status: "success",
    token: accessToken,
    data: sanitizeUser(existing.user),
  });
});

// ─── LOGOUT (Server-side revocation) ─────────────────────────────────────────
exports.logout = asyncHandler(async (req, res) => {
  const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken;
  if (rawRefresh) {
    const tokenHash = hashToken(rawRefresh);
    const existing = await prisma.refreshToken.findUnique({ where: { tokenHash } });
    if (existing) {
      await prisma.refreshToken.updateMany({
        where: { familyId: existing.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
  }
  clearRefreshCookie(res);
  res.status(200).json({ status: "success", message: "Logged out successfully" });
});

// ─── EMAIL VERIFICATION ──────────────────────────────────────────────────────
exports.verifyEmail = asyncHandler(async (req, res, next) => {
  const rawToken = req.params.token;
  if (!rawToken) return next(new ApiError("Verification token is required", 400));

  const tokenHash = hashToken(rawToken);
  const user = await prisma.user.findFirst({
    where: {
      emailVerifyToken: tokenHash,
      emailVerifyExpires: { gt: new Date() },
    },
  });

  if (!user) {
    return next(new ApiError("Verification link is invalid or has expired", 400));
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      isEmailVerified: true,
      emailVerifyToken: null,
      emailVerifyExpires: null,
    },
  });

  res.status(200).json({
    status: "success",
    message: "Email verified successfully",
    data: sanitizeUser(updated),
  });
});

exports.resendVerificationEmail = asyncHandler(async (req, res, next) => {
  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (!user) return next(new ApiError("User not found", 404));
  if (user.isEmailVerified) {
    return res.status(200).json({ status: "success", message: "Email is already verified" });
  }

  const rawVerifyToken = crypto.randomBytes(32).toString("hex");
  const verifyTokenHash = hashToken(rawVerifyToken);

  await prisma.user.update({
    where: { id: user.id },
    data: {
      emailVerifyToken: verifyTokenHash,
      emailVerifyExpires: new Date(Date.now() + 24 * 60 * 60 * 1000),
    },
  });

  const frontendUrl = (process.env.FRONTEND_URL || "http://localhost:4200").replace(/\/$/, "");
  await enqueueEmail({
    type: "VERIFY_EMAIL",
    to: user.email,
    subject: "Verify your ShopVerse email address",
    data: { name: user.name, verifyUrl: `${frontendUrl}/verify-email/${rawVerifyToken}` },
    userId: user.id,
  });

  const payload = { status: "success", message: "Verification email sent" };
  if (process.env.NODE_ENV === "development") {
    payload.devVerifyToken = rawVerifyToken;
  }
  res.status(200).json(payload);
});

// ─── JWT PROTECT (Header only, checks active & passwordChangedAt) ────────────
exports.protect = asyncHandler(async (req, res, next) => {
  let token;
  if (req.headers.authorization && req.headers.authorization.startsWith("Bearer ")) {
    token = req.headers.authorization.split(" ")[1];
  }
  if (!token) {
    return next(new ApiError("You are not logged in. Please login to access this route.", 401));
  }

  const decoded = jwt.verify(
    token,
    process.env.JWT_SECRET_KEY || process.env.JWT_SECRET
  );

  const currentUser = await prisma.user.findUnique({
    where: { id: decoded.userId },
  });
  if (!currentUser) {
    return next(
      new ApiError("The user belonging to this token no longer exists.", 401)
    );
  }
  if (!currentUser.active) {
    return next(
      new ApiError("This account has been deactivated. Please contact support.", 401)
    );
  }

  if (currentUser.passwordChangedAt) {
    const passChangedTimestamp = Math.floor(currentUser.passwordChangedAt.getTime() / 1000);
    if (passChangedTimestamp > decoded.iat) {
      return next(
        new ApiError("Password was recently changed. Please login again.", 401)
      );
    }
  }

  req.user = currentUser;
  if (req.tenantId) {
    const membership = await prisma.raw.tenantMembership.findUnique({
      where: { tenantId_userId: { tenantId: req.tenantId, userId: currentUser.id } },
    });
    req.tenantRole = membership ? membership.role : null;
  }
  next();
});

// ─── API KEY PROTECT (Hashed lookup, header-only, strict permissions) ────────
exports.protectApiKey = asyncHandler(async (req, res, next) => {
  let rawKey = req.headers["x-api-key"];
  if (!rawKey && req.headers.authorization && req.headers.authorization.startsWith("Key ")) {
    rawKey = req.headers.authorization.split(" ")[1];
  }
  if (!rawKey) {
    return next(new ApiError("Authentication required (Bearer token or x-api-key header)", 401));
  }

  const keyHash = hashToken(rawKey.trim());
  const apiKeyDoc = await prisma.apiKey.findFirst({
    where: { keyHash, isActive: true },
    include: { user: true, permissions: true },
  });

  if (!apiKeyDoc) {
    return next(new ApiError("Invalid or inactive API Key", 401));
  }
  if (apiKeyDoc.expiresAt && apiKeyDoc.expiresAt < new Date()) {
    return next(new ApiError("API Key has expired", 401));
  }

  const currentUser = apiKeyDoc.user;
  if (!currentUser || !currentUser.active) {
    return next(
      new ApiError("The user associated with this API key is inactive or no longer exists", 401)
    );
  }

  // Require explicit permissions (deny-by-default if permissions array is empty)
  if (!apiKeyDoc.permissions || apiKeyDoc.permissions.length === 0) {
    return next(new ApiError("API Key has no assigned route permissions", 403));
  }

  const actualPath = req.originalUrl.split("?")[0];
  const currentMethod = req.method.toUpperCase();

  const isAllowed = apiKeyDoc.permissions.some((permission) => {
    const routeMatch = matchRoutePattern(permission.route, actualPath);
    const methodMatch =
      permission.methods.includes("*") ||
      permission.methods.some((m) => m.toUpperCase() === currentMethod);
    return routeMatch && methodMatch;
  });

  if (!isAllowed) {
    return next(
      new ApiError(`API Key does not have permission to access ${currentMethod} ${actualPath}`, 403)
    );
  }

  // Update lastUsedAt asynchronously (non-blocking)
  prisma.apiKey
    .update({ where: { id: apiKeyDoc.id }, data: { lastUsedAt: new Date() } })
    .catch(() => {});

  req.user = currentUser;
  if (req.tenantId) {
    const membership = await prisma.raw.tenantMembership.findUnique({
      where: { tenantId_userId: { tenantId: req.tenantId, userId: currentUser.id } },
    });
    req.tenantRole = membership ? membership.role : null;
  }
  next();
});

exports.protectOrApiKey = asyncHandler(async (req, res, next) => {
  if (req.headers.authorization && req.headers.authorization.startsWith("Bearer ")) {
    return exports.protect(req, res, next);
  }
  return exports.protectApiKey(req, res, next);
});

exports.allowedTo = (...roles) =>
  asyncHandler(async (req, res, next) => {
    if (!req.user) {
      return next(new ApiError("You are not allowed to access this route", 403));
    }

    // Tenant-scoped authorization: if a store owner/admin is operating inside their OWN tenant, grant access
    const tenantRole = req.tenantRole;
    const isAdminOnlyRoute = !roles.includes("user");

    if (isAdminOnlyRoute && req.tenantId) {
      const membershipCount = await prisma.raw.tenantMembership.count({
        where: { userId: req.user.id },
      });
      // Prevent cross-tenant admin spoofing: if user belongs to specific tenants, they MUST hold an admin/owner/manager role in THIS tenant!
      if (membershipCount > 0) {
        const tenantAllows =
          (roles.includes("admin") && (tenantRole === "owner" || tenantRole === "admin")) ||
          (roles.includes("manager") && (tenantRole === "owner" || tenantRole === "admin" || tenantRole === "manager"));
        if (!tenantAllows) {
          return next(new ApiError("You are not allowed to access this route in this tenant", 403));
        }
        return next();
      }
    }

    if (
      roles.includes(req.user.role) ||
      (tenantRole &&
        ((roles.includes("admin") && (tenantRole === "owner" || tenantRole === "admin")) ||
          (roles.includes("manager") && ["owner", "admin", "manager"].includes(tenantRole))))
    ) {
      return next();
    }

    return next(new ApiError("You are not allowed to access this route", 403));
  });

// ─── PASSWORD RESET FLOW (Hardened) ──────────────────────────────────────────
exports.forgotPassword = asyncHandler(async (req, res, next) => {
  const email = (req.body.email || "").trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });

  if (!user || !user.active) {
    const delay = crypto.randomInt(200, 450);
    await new Promise((resolve) => setTimeout(resolve, delay));
    return res.status(200).json({ status: "Success", message: "If that email exists, a reset code was sent." });
  }

  const resetCode = crypto.randomInt(100000, 1000000).toString();
  const hashedResetCode = hashToken(resetCode);

  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordResetCode: hashedResetCode,
      passwordResetExpires: new Date(Date.now() + 10 * 60 * 1000),
      passwordResetVerified: false,
      passwordResetAttempts: 0,
    },
  });

  const emailResult = await enqueueEmail({
    type: "PASSWORD_RESET_EMAIL",
    to: user.email,
    subject: "Your ShopVerse password reset code (valid for 10 min)",
    data: { name: user.name, resetCode },
    userId: user.id,
  });

  if (!emailResult.queued && !emailResult.delivered) {
    if (process.env.NODE_ENV === "development") {
      return res.status(200).json({
        status: "Success",
        message: "Reset code generated (development fallback)",
        devResetCode: resetCode,
      });
    }
    if (process.env.NODE_ENV === "test") {
      return res.status(200).json({
        status: "Success",
        message: "Reset code generated",
        devResetCode: resetCode,
      });
    }
    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordResetCode: null,
        passwordResetExpires: null,
        passwordResetVerified: null,
        passwordResetAttempts: 0,
      },
    });
    return next(new ApiError("Unable to send password reset email right now", 500));
  }

  res.status(200).json({ status: "Success", message: "Reset code sent to email" });
});

exports.verifyPassResetCode = asyncHandler(async (req, res, next) => {
  const email = (req.body.email || "").trim().toLowerCase();
  const resetCode = (req.body.resetCode || "").trim();

  if (!resetCode) {
    return next(new ApiError("Reset code is required", 400));
  }

  const hashedResetCode = hashToken(resetCode);

  // Scope strictly by email when supplied (required by validator); also check attempt cap
  let user;
  if (email) {
    user = await prisma.user.findUnique({ where: { email } });
    if (!user || !user.passwordResetCode || !user.passwordResetExpires) {
      return next(new ApiError("Reset code invalid or expired", 400));
    }
    if (user.passwordResetAttempts >= MAX_RESET_ATTEMPTS) {
      await prisma.user.update({
        where: { id: user.id },
        data: {
          passwordResetCode: null,
          passwordResetExpires: null,
          passwordResetVerified: false,
          passwordResetAttempts: 0,
        },
      });
      return next(new ApiError("Too many failed attempts. Please request a new reset code.", 429));
    }
    if (user.passwordResetExpires <= new Date() || user.passwordResetCode !== hashedResetCode) {
      await prisma.user.update({
        where: { id: user.id },
        data: { passwordResetAttempts: { increment: 1 } },
      });
      return next(new ApiError("Reset code invalid or expired", 400));
    }
  } else {
    user = await prisma.user.findFirst({
      where: {
        passwordResetCode: hashedResetCode,
        passwordResetExpires: { gt: new Date() },
      },
    });
    if (!user) {
      return next(new ApiError("Reset code invalid or expired", 400));
    }
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordResetVerified: true, passwordResetAttempts: 0 },
  });

  res.status(200).json({ status: "Success" });
});

exports.resetPassword = asyncHandler(async (req, res, next) => {
  const email = (req.body.email || "").trim().toLowerCase();
  const newPassword = req.body.newPassword;

  if (!email || !newPassword || typeof newPassword !== "string" || newPassword.length < 6) {
    return next(new ApiError("Valid email and new password (min 6 chars) are required", 400));
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    return next(new ApiError(`No user found with email ${email}`, 404));
  }

  if (
    !user.passwordResetVerified ||
    !user.passwordResetExpires ||
    user.passwordResetExpires <= new Date()
  ) {
    return next(new ApiError("Reset code not verified or has expired", 400));
  }

  const hashedPassword = await bcrypt.hash(newPassword, 12);
  const now = new Date();

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: {
        password: hashedPassword,
        passwordChangedAt: now,
        passwordResetCode: null,
        passwordResetExpires: null,
        passwordResetVerified: null,
        passwordResetAttempts: 0,
      },
    }),
    prisma.refreshToken.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: now },
    }),
  ]);

  const { accessToken } = await issueSessionTokens(user, req, res);
  res.status(200).json({ status: "Success", token: accessToken });
});
