const express = require("express");
const asyncHandler = require("express-async-handler");
const authService = require("../services/authService");
const prisma = require("../config/prismaClient");
const { buildImageUrl } = require("../utils/storage");
const ApiError = require("../utils/apiError");

const router = express.Router();

router.use(authService.protectOrApiKey);
router.use(authService.allowedTo("admin", "manager"));

// GET /api/v1/dashboard/stats
router.get(
  "/stats",
  asyncHandler(async (req, res) => {
    const [usersCount, productsCount, ordersCount, categoriesCount, lowStockCount] =
      await Promise.all([
        prisma.user.count(),
        prisma.product.count(),
        prisma.order.count(),
        prisma.category.count(),
        prisma.product.count({ where: { quantity: { lte: 5 } } }),
      ]);

    const recentOrders = await prisma.order.findMany({
      orderBy: { createdAt: "desc" },
      take: 10,
      include: {
        user: { select: { name: true, email: true } },
        orderItems: { include: { product: { select: { title: true } } } },
      },
    });

    const revenueResult = await prisma.order.aggregate({
      where: {
        status: { notIn: ["cancelled", "refunded"] },
        OR: [{ isPaid: true }, { isDelivered: true }],
      },
      _sum: { totalOrderPrice: true },
    });

    res.status(200).json({
      status: "success",
      data: {
        usersCount,
        productsCount,
        ordersCount,
        categoriesCount,
        lowStockCount,
        totalRevenue: Math.round((revenueResult._sum.totalOrderPrice || 0) * 100) / 100,
        recentOrders: recentOrders.map((o) => ({
          ...o,
          _id: o.id,
          user: o.user || { name: o.customerName || "Customer", email: o.customerEmail || "" },
        })),
      },
    });
  })
);

// GET /api/v1/dashboard/analytics?range=7d|30d|90d|12m
router.get(
  "/analytics",
  asyncHandler(async (req, res) => {
    const rangeMap = { "7d": 7, "30d": 30, "90d": 90, "12m": 365 };
    const days = rangeMap[req.query.range] || 30;
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const [ordersInRange, topProducts, lowStockProducts, allOrderItems] = await Promise.all([
      prisma.order.findMany({
        where: { createdAt: { gte: since }, status: { notIn: ["cancelled", "refunded"] } },
        select: { createdAt: true, totalOrderPrice: true, status: true, isPaid: true },
        orderBy: { createdAt: "asc" },
      }),
      prisma.product.findMany({
        orderBy: { sold: "desc" },
        take: 6,
        select: {
          id: true,
          title: true,
          price: true,
          priceAfterDiscount: true,
          sold: true,
          quantity: true,
          imageCover: true,
        },
      }),
      prisma.product.findMany({
        where: { quantity: { lte: 5 } },
        orderBy: { quantity: "asc" },
        take: 10,
        select: { id: true, title: true, quantity: true, price: true, imageCover: true },
      }),
      prisma.orderItem.findMany({
        where: { order: { status: { notIn: ["cancelled", "refunded"] } } },
        select: {
          quantity: true,
          price: true,
          product: { select: { category: { select: { name: true } } } },
        },
      }),
    ]);

    // Bucket orders by YYYY-MM-DD
    const dailyMap = new Map();
    for (const o of ordersInRange) {
      const key = o.createdAt.toISOString().slice(0, 10);
      const bucket = dailyMap.get(key) || { date: key, revenue: 0, orders: 0 };
      bucket.revenue = Math.round((bucket.revenue + o.totalOrderPrice) * 100) / 100;
      bucket.orders += 1;
      dailyMap.set(key, bucket);
    }

    // Category revenue breakdown
    const catMap = new Map();
    for (const item of allOrderItems) {
      const catName = item.product?.category?.name || "Other";
      const val = (catMap.get(catName) || 0) + item.price * item.quantity;
      catMap.set(catName, Math.round(val * 100) / 100);
    }

    res.status(200).json({
      status: "success",
      data: {
        range: req.query.range || "30d",
        timeSeries: Array.from(dailyMap.values()),
        categoryBreakdown: Array.from(catMap.entries()).map(([category, revenue]) => ({
          category,
          revenue,
        })),
        topProducts: topProducts.map((p) => ({
          ...p,
          imageCover: buildImageUrl(p.imageCover, "products"),
        })),
        lowStockProducts: lowStockProducts.map((p) => ({
          ...p,
          imageCover: buildImageUrl(p.imageCover, "products"),
        })),
      },
    });
  })
);

// GET /api/v1/dashboard/export/:type (orders | products)
router.get(
  "/export/:type",
  asyncHandler(async (req, res, next) => {
    const type = req.params.type;
    const csvEscape = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;

    if (type === "orders") {
      const orders = await prisma.order.findMany({
        orderBy: { createdAt: "desc" },
        include: { user: { select: { name: true, email: true } } },
      });
      const header = ["OrderNumber", "Customer", "Email", "Status", "PaymentMethod", "Paid", "Total", "Currency", "CreatedAt"];
      const rows = orders.map((o) =>
        [
          o.orderNumber,
          o.user?.name || o.customerName || "",
          o.user?.email || o.customerEmail || "",
          o.status,
          o.paymentMethodType,
          o.isPaid ? "Yes" : "No",
          o.totalOrderPrice.toFixed(2),
          o.currency,
          o.createdAt.toISOString(),
        ]
          .map(csvEscape)
          .join(",")
      );
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", 'attachment; filename="shopverse-orders.csv"');
      return res.status(200).send([header.join(","), ...rows].join("\n"));
    }

    if (type === "products") {
      const products = await prisma.product.findMany({
        orderBy: { createdAt: "desc" },
        include: { category: { select: { name: true } }, brand: { select: { name: true } } },
      });
      const header = ["ID", "Title", "Category", "Brand", "Price", "DiscountPrice", "Stock", "Sold", "Rating"];
      const rows = products.map((p) =>
        [
          p.id,
          p.title,
          p.category?.name || "",
          p.brand?.name || "",
          p.price,
          p.priceAfterDiscount ?? "",
          p.quantity,
          p.sold,
          p.ratingsAverage ?? 0,
        ]
          .map(csvEscape)
          .join(",")
      );
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", 'attachment; filename="shopverse-products.csv"');
      return res.status(200).send([header.join(","), ...rows].join("\n"));
    }

    return next(new ApiError("Unsupported export type. Use 'orders' or 'products'.", 400));
  })
);

module.exports = router;
