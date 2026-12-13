const crypto = require("crypto");
const asyncHandler = require("express-async-handler");
const ApiError = require("../utils/apiError");
const prisma = require("../config/prismaClient");
const sseHub = require("../utils/sseHub");
const logger = require("../utils/logger");

// Short-lived single-use SSE tickets (avoids exposing JWTs in URLs/logs)
const sseTickets = new Map();
const TICKET_TTL_MS = 30 * 1000;

function cleanupExpiredTickets() {
  const now = Date.now();
  for (const [key, val] of sseTickets.entries()) {
    if (val.expiresAt <= now) sseTickets.delete(key);
  }
}

// POST /api/v1/notifications/ticket (authenticated via Bearer header)
exports.issueStreamTicket = asyncHandler(async (req, res) => {
  cleanupExpiredTickets();
  const ticket = crypto.randomBytes(24).toString("hex");
  sseTickets.set(ticket, {
    userId: req.user.id,
    expiresAt: Date.now() + TICKET_TTL_MS,
  });
  res.status(200).json({ status: "success", ticket, expiresInMs: TICKET_TTL_MS });
});

// GET /api/v1/notifications/stream?ticket=...
exports.notificationStream = asyncHandler(async (req, res, next) => {
  cleanupExpiredTickets();
  let userId = req.user?.id;

  if (!userId && req.query.ticket) {
    const entry = sseTickets.get(String(req.query.ticket));
    if (entry && entry.expiresAt > Date.now()) {
      userId = entry.userId;
      sseTickets.delete(String(req.query.ticket)); // single-use
    }
  }

  if (!userId) {
    return next(new ApiError("Valid SSE ticket or authentication required", 401));
  }

  const allowedOrigin = (process.env.FRONTEND_URL || "http://localhost:4200").replace(/\/$/, "");
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.setHeader("Access-Control-Allow-Origin", allowedOrigin);
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.flushHeaders();

  const clientId = sseHub.addClient(res, userId);
  res.write(": connected\n\n");

  req.on("close", () => {
    sseHub.removeClient(clientId);
  });
});

// GET /api/v1/notifications
exports.getMyNotifications = asyncHandler(async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 25, 1), 100);
  const [notifications, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: "desc" },
      take: limit,
    }),
    prisma.notification.count({
      where: { userId: req.user.id, isRead: false },
    }),
  ]);

  res.status(200).json({
    status: "success",
    unreadCount,
    results: notifications.length,
    data: notifications,
  });
});

// PUT /api/v1/notifications/:id/read
exports.markNotificationRead = asyncHandler(async (req, res, next) => {
  const existing = await prisma.notification.findFirst({
    where: { id: req.params.id, userId: req.user.id },
  });
  if (!existing) {
    return next(new ApiError("Notification not found", 404));
  }

  const updated = await prisma.notification.update({
    where: { id: existing.id },
    data: { isRead: true },
  });

  res.status(200).json({ status: "success", data: updated });
});

// PUT /api/v1/notifications/read-all
exports.markAllNotificationsRead = asyncHandler(async (req, res) => {
  await prisma.notification.updateMany({
    where: { userId: req.user.id, isRead: false },
    data: { isRead: true },
  });
  res.status(200).json({ status: "success", message: "All notifications marked as read" });
});

/**
 * Persist notification in PostgreSQL AND push real-time via SSE.
 */
exports.createAndBroadcastNotification = async ({
  userId,
  type = "notification",
  title,
  message,
  link = null,
}) => {
  if (!userId) return null;
  try {
    const saved = await prisma.notification.create({
      data: {
        userId,
        type,
        title: title || "ShopVerse Update",
        message,
        link,
      },
    });
    sseHub.sendToUser(userId, "notification", saved);
    if (type === "order_confirmed") {
      sseHub.sendToUser(userId, "order_confirmed", saved);
    }
    return saved;
  } catch (err) {
    logger.warn({ err: err.message, userId, type }, "Failed to persist/broadcast notification");
    return null;
  }
};

exports.notifyAdmins = async ({ type, title, message, link = "/dashboard/orders" }) => {
  try {
    const admins = await prisma.user.findMany({
      where: { role: { in: ["admin", "manager"] }, active: true },
      select: { id: true },
    });
    await Promise.all(
      admins.map((a) =>
        exports.createAndBroadcastNotification({
          userId: a.id,
          type,
          title,
          message,
          link,
        })
      )
    );
  } catch (err) {
    logger.warn({ err: err.message }, "Failed to notify admins");
  }
};

exports.sendNotificationToUser = (userId, eventData) => {
  sseHub.sendToUser(userId, "order_confirmed", eventData);
};
