const express = require("express");
const authService = require("../services/authService");
const {
  issueStreamTicket,
  notificationStream,
  getMyNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} = require("../services/notificationService");

const router = express.Router();

// SSE stream accepts single-use ticket (?ticket=...) OR Bearer header
router.get("/stream", (req, res, next) => {
  if (req.query.ticket) {
    return notificationStream(req, res, next);
  }
  return authService.protect(req, res, (err) => {
    if (err) return next(err);
    return notificationStream(req, res, next);
  });
});

// Authenticated notification endpoints
router.use(authService.protectOrApiKey);
router.post("/ticket", issueStreamTicket);
router.get("/", getMyNotifications);
router.put("/read-all", markAllNotificationsRead);
router.put("/:id/read", markNotificationRead);

module.exports = router;
