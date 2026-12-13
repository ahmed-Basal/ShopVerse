const asyncHandler = require("express-async-handler");
const { v4: uuidv4 } = require("uuid");
const bcrypt = require("bcryptjs");
const slugify = require("slugify");
const sharp = require("sharp");

const ApiError = require("../utils/apiError");
const { uploadSingleImage } = require("../middlewares/uploadImageMiddleware");
const { createToken, clearRefreshCookie } = require("../utils/createToken");
const { saveImage, deleteImage, buildImageUrl } = require("../utils/storage");
const { parsePagination, buildPaginationResult } = require("../utils/pagination");
const { logAudit } = require("./auditLogService");
const prisma = require("../config/prismaClient");

exports.uploadUserImage = uploadSingleImage("profileImg");

exports.resizeImage = asyncHandler(async (req, res, next) => {
  if (req.file) {
    const filename = `user-${uuidv4()}-${Date.now()}.jpeg`;
    const buffer = await sharp(req.file.buffer)
      .resize(600, 600, { fit: "cover" })
      .toFormat("jpeg")
      .jpeg({ quality: 90 })
      .toBuffer();
    req.body.profileImg = await saveImage(buffer, "users", filename);
  }
  next();
});

const sanitize = (user) => {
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

exports.getUsers = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, 50, 100);
  const where = {};

  if (req.query.keyword) {
    const kw = req.query.keyword.trim();
    where.OR = [
      { name: { contains: kw, mode: "insensitive" } },
      { email: { contains: kw, mode: "insensitive" } },
    ];
  }
  if (req.query.role && ["user", "manager", "admin"].includes(req.query.role)) {
    where.role = req.query.role;
  }

  const [total, users] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({ where, skip, take: limit, orderBy: { createdAt: "desc" } }),
  ]);

  res.status(200).json({
    results: users.length,
    paginationResult: buildPaginationResult(total, page, limit),
    data: users.map(sanitize),
  });
});

exports.getUser = asyncHandler(async (req, res, next) => {
  const user = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!user) return next(new ApiError(`No user for id ${req.params.id}`, 404));
  res.status(200).json({ data: sanitize(user) });
});

exports.createUser = asyncHandler(async (req, res) => {
  const hashedPassword = await bcrypt.hash(req.body.password, 12);
  const user = await prisma.user.create({
    data: {
      name: req.body.name.trim(),
      slug: req.body.slug || slugify(req.body.name, { lower: true }),
      email: req.body.email.trim().toLowerCase(),
      password: hashedPassword,
      phone: req.body.phone || null,
      profileImg: req.body.profileImg || null,
      role: req.body.role || "user",
      active: req.body.active !== undefined ? Boolean(req.body.active) : true,
      isEmailVerified: true,
    },
  });

  await logAudit({
    actor: req.user,
    action: "USER_CREATE",
    entityType: "User",
    entityId: user.id,
    metadata: { email: user.email, role: user.role },
  });

  res.status(201).json({ data: sanitize(user) });
});

exports.updateUser = asyncHandler(async (req, res, next) => {
  const existing = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!existing) return next(new ApiError(`No user for id ${req.params.id}`, 404));

  const data = {};
  if (req.body.name !== undefined) {
    data.name = req.body.name.trim();
    data.slug = req.body.slug || slugify(data.name, { lower: true });
  }
  if (req.body.phone !== undefined) data.phone = req.body.phone;
  if (req.body.email !== undefined) data.email = req.body.email.trim().toLowerCase();
  if (req.body.profileImg !== undefined) data.profileImg = req.body.profileImg;
  if (req.body.role !== undefined) data.role = req.body.role;
  if (req.body.active !== undefined) {
    data.active = req.body.active === true || req.body.active === "true";
  }

  const user = await prisma.user.update({
    where: { id: req.params.id },
    data,
  });

  if (req.body.profileImg && existing.profileImg && existing.profileImg !== req.body.profileImg) {
    await deleteImage("users", existing.profileImg);
  }

  if (data.active === false) {
    await prisma.refreshToken.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  await logAudit({
    actor: req.user,
    action: "USER_UPDATE",
    entityType: "User",
    entityId: user.id,
    metadata: { role: user.role, active: user.active },
  });

  res.status(200).json({ data: sanitize(user) });
});

exports.changeUserPassword = asyncHandler(async (req, res, next) => {
  const newPassword = req.body.password || req.body.newPassword;
  if (!newPassword || newPassword.length < 6) {
    return next(new ApiError("Password must be at least 6 characters", 400));
  }

  const existing = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!existing) return next(new ApiError(`No user for id ${req.params.id}`, 404));

  const now = new Date();
  const [user] = await prisma.$transaction([
    prisma.user.update({
      where: { id: req.params.id },
      data: {
        password: await bcrypt.hash(newPassword, 12),
        passwordChangedAt: now,
      },
    }),
    prisma.refreshToken.updateMany({
      where: { userId: req.params.id, revokedAt: null },
      data: { revokedAt: now },
    }),
  ]);

  await logAudit({
    actor: req.user,
    action: "USER_PASSWORD_RESET",
    entityType: "User",
    entityId: user.id,
  });

  res.status(200).json({ data: sanitize(user) });
});

exports.deleteUser = asyncHandler(async (req, res, next) => {
  const existing = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!existing) return next(new ApiError(`No user for id ${req.params.id}`, 404));

  if (existing.id === req.user.id) {
    return next(new ApiError("Admins cannot delete their own account from user management", 400));
  }

  await prisma.user.delete({ where: { id: req.params.id } });
  if (existing.profileImg) {
    await deleteImage("users", existing.profileImg);
  }

  await logAudit({
    actor: req.user,
    action: "USER_DELETE",
    entityType: "User",
    entityId: existing.id,
    metadata: { email: existing.email },
  });

  res.status(204).send();
});

exports.getLoggedUserData = asyncHandler(async (req, res, next) => {
  req.params.id = req.user.id;
  next();
});

exports.updateLoggedUserPassword = asyncHandler(async (req, res, next) => {
  const currentPassword = req.body.currentPassword;
  const newPassword = req.body.password || req.body.newPassword;

  if (!currentPassword) {
    return next(new ApiError("Current password is required", 400));
  }
  if (!newPassword || newPassword.length < 6) {
    return next(new ApiError("New password must be at least 6 characters", 400));
  }

  const currentUser = await prisma.user.findUnique({ where: { id: req.user.id } });
  const isMatch = currentUser && (await bcrypt.compare(currentPassword, currentUser.password));
  if (!isMatch) {
    return next(new ApiError("Incorrect current password", 401));
  }

  const now = new Date();
  const [user] = await prisma.$transaction([
    prisma.user.update({
      where: { id: req.user.id },
      data: {
        password: await bcrypt.hash(newPassword, 12),
        passwordChangedAt: now,
      },
    }),
    prisma.refreshToken.updateMany({
      where: { userId: req.user.id, revokedAt: null },
      data: { revokedAt: now },
    }),
  ]);

  const token = createToken(user.id);
  res.status(200).json({ data: sanitize(user), token });
});

exports.updateLoggedUserData = asyncHandler(async (req, res) => {
  const existing = await prisma.user.findUnique({ where: { id: req.user.id } });
  const data = {};
  if (req.body.name !== undefined) {
    data.name = req.body.name.trim();
    data.slug = req.body.slug || slugify(data.name, { lower: true });
  }
  if (req.body.email !== undefined) data.email = req.body.email.trim().toLowerCase();
  if (req.body.phone !== undefined) data.phone = req.body.phone;
  if (req.body.profileImg !== undefined) data.profileImg = req.body.profileImg;

  const updatedUser = await prisma.user.update({
    where: { id: req.user.id },
    data,
  });

  if (req.body.profileImg && existing?.profileImg && existing.profileImg !== req.body.profileImg) {
    await deleteImage("users", existing.profileImg);
  }

  res.status(200).json({ data: sanitize(updatedUser) });
});

exports.deleteLoggedUserData = asyncHandler(async (req, res) => {
  const now = new Date();
  await prisma.$transaction([
    prisma.user.update({ where: { id: req.user.id }, data: { active: false } }),
    prisma.refreshToken.updateMany({
      where: { userId: req.user.id, revokedAt: null },
      data: { revokedAt: now },
    }),
  ]);
  clearRefreshCookie(res);
  res.status(204).send();
});
