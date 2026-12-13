const express = require("express");
const {
  getCoupon,
  getCoupons,
  createCoupon,
  updateCoupon,
  deleteCoupon,
} = require("../services/couponService");

const {
  createCouponValidator,
  updateCouponValidator,
  couponIdValidator,
} = require("../utils/validators/couponValidator");

const authService = require("../services/authService");

const router = express.Router();

router.use(
  authService.protectOrApiKey,
  authService.allowedTo("admin", "manager")
);

router
  .route("/")
  .get(getCoupons)
  .post(createCouponValidator, createCoupon);

router
  .route("/:id")
  .get(couponIdValidator, getCoupon)
  .put(updateCouponValidator, updateCoupon)
  .delete(couponIdValidator, deleteCoupon);

module.exports = router;
