const asyncHandler = require("express-async-handler");
const ApiError = require("../utils/apiError");
const prisma = require("../config/prismaClient");

exports.addAddress = asyncHandler(async (req, res) => {
  const setDefault = req.body.isDefault === true || req.body.isDefault === "true";

  await prisma.$transaction(async (tx) => {
    const existingCount = await tx.address.count({ where: { userId: req.user.id } });
    const isDefault = setDefault || existingCount === 0;

    if (isDefault) {
      await tx.address.updateMany({
        where: { userId: req.user.id, isDefault: true },
        data: { isDefault: false },
      });
    }

    await tx.address.create({
      data: {
        userId: req.user.id,
        alias: req.body.alias || "Home",
        details: req.body.details,
        phone: req.body.phone,
        city: req.body.city,
        postalCode: req.body.postalCode || null,
        isDefault,
      },
    });
  });

  const addresses = await prisma.address.findMany({
    where: { userId: req.user.id },
    orderBy: [{ isDefault: "desc" }, { id: "asc" }],
  });

  res.status(200).json({
    status: "success",
    message: "Address added successfully.",
    data: addresses.map((a) => ({ ...a, _id: a.id })),
  });
});

exports.removeAddress = asyncHandler(async (req, res, next) => {
  const found = await prisma.address.findFirst({
    where: { id: req.params.addressId, userId: req.user.id },
  });

  if (!found) {
    return next(new ApiError(`No address found with id ${req.params.addressId}`, 404));
  }

  await prisma.address.delete({ where: { id: req.params.addressId } });

  // Promote first remaining address to default if deleted one was default
  if (found.isDefault) {
    const nextDefault = await prisma.address.findFirst({ where: { userId: req.user.id } });
    if (nextDefault) {
      await prisma.address.update({
        where: { id: nextDefault.id },
        data: { isDefault: true },
      });
    }
  }

  const addresses = await prisma.address.findMany({
    where: { userId: req.user.id },
    orderBy: [{ isDefault: "desc" }, { id: "asc" }],
  });

  res.status(200).json({
    status: "success",
    message: "Address removed successfully.",
    data: addresses.map((a) => ({ ...a, _id: a.id })),
  });
});

exports.getLoggedUserAddresses = asyncHandler(async (req, res) => {
  const addresses = await prisma.address.findMany({
    where: { userId: req.user.id },
    orderBy: [{ isDefault: "desc" }, { id: "asc" }],
  });

  res.status(200).json({
    status: "success",
    results: addresses.length,
    data: addresses.map((a) => ({ ...a, _id: a.id })),
  });
});

exports.updateAddress = asyncHandler(async (req, res, next) => {
  const found = await prisma.address.findFirst({
    where: { id: req.params.addressId, userId: req.user.id },
  });

  if (!found) {
    return next(new ApiError(`No address found with id ${req.params.addressId}`, 404));
  }

  const setDefault = req.body.isDefault === true || req.body.isDefault === "true";

  await prisma.$transaction(async (tx) => {
    if (setDefault) {
      await tx.address.updateMany({
        where: { userId: req.user.id, isDefault: true },
        data: { isDefault: false },
      });
    }

    const data = {};
    if (req.body.alias !== undefined) data.alias = req.body.alias;
    if (req.body.details !== undefined) data.details = req.body.details;
    if (req.body.phone !== undefined) data.phone = req.body.phone;
    if (req.body.city !== undefined) data.city = req.body.city;
    if (req.body.postalCode !== undefined) data.postalCode = req.body.postalCode;
    if (req.body.isDefault !== undefined) data.isDefault = setDefault;

    await tx.address.update({
      where: { id: req.params.addressId },
      data,
    });
  });

  const addresses = await prisma.address.findMany({
    where: { userId: req.user.id },
    orderBy: [{ isDefault: "desc" }, { id: "asc" }],
  });

  res.status(200).json({
    status: "success",
    message: "Address updated successfully.",
    data: addresses.map((a) => ({ ...a, _id: a.id })),
  });
});
