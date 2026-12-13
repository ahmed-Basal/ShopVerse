const express = require("express");
const {
  createCashOrder,
  findAllOrders,
  findSpecificOrder,
  filterOrderForLoggedUser,
  updateOrderToPaid,
  updateOrderToDelivered,
  updateOrderStatus,
  cancelOrder,
  refundOrder,
  checkoutSession,
} = require("../services/orderService");

const {
  createOrderValidator,
  orderIdValidator,
  updateOrderStatusValidator,
  cancelOrderValidator,
} = require("../utils/validators/orderValidator");

const authService = require("../services/authService");

const router = express.Router();

router.use(authService.protectOrApiKey);

// Stripe checkout session (POST only — side-effectful)
router.post(
  "/checkout-session/:cartId",
  authService.allowedTo("user", "admin", "manager"),
  createOrderValidator,
  checkoutSession
);

// Cash on Delivery order
router.post(
  "/:cartId",
  authService.allowedTo("user", "admin", "manager"),
  createOrderValidator,
  createCashOrder
);

router.get(
  "/",
  authService.allowedTo("user", "admin", "manager"),
  filterOrderForLoggedUser,
  findAllOrders
);

router.get(
  "/:id",
  authService.allowedTo("user", "admin", "manager"),
  orderIdValidator,
  findSpecificOrder
);

router.put(
  "/:id/cancel",
  authService.allowedTo("user", "admin", "manager"),
  cancelOrderValidator,
  cancelOrder
);

router.put(
  "/:id/status",
  authService.allowedTo("admin", "manager"),
  updateOrderStatusValidator,
  updateOrderStatus
);

router.post(
  "/:id/refund",
  authService.allowedTo("admin", "manager"),
  orderIdValidator,
  refundOrder
);

router.put(
  "/:id/pay",
  authService.allowedTo("admin", "manager"),
  orderIdValidator,
  updateOrderToPaid
);

router.put(
  "/:id/deliver",
  authService.allowedTo("admin", "manager"),
  orderIdValidator,
  updateOrderToDelivered
);

module.exports = router;
