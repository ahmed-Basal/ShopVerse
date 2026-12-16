const path = require("path");
const dotenv = require("dotenv");
dotenv.config({ path: path.join(__dirname, "../.env") });
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "test_secret_key_shopverse_12345";
process.env.JWT_SECRET_KEY = process.env.JWT_SECRET_KEY || process.env.JWT_SECRET;
process.env.STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || "whsec_test_secret_123";

const request = require("supertest");
const app = require("../app");
const prisma = require("../config/prismaClient");

describe("ShopVerse API — Security, Auth, Commerce Concurrency & Ops Suite", () => {
  const stamp = Date.now();
  let adminToken;
  let userAToken;
  let userBToken;
  let userACookie;
  let createdCategoryId;
  let createdProductId;
  let createdOrderId;
  const userAEmail = `testa_${stamp}@example.com`;
  const userBEmail = `testb_${stamp}@example.com`;
  const deactivatedEmail = `deact_${stamp}@example.com`;

  beforeAll(async () => {
    await prisma.$connect();

    // Login as seeded admin
    const adminRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "admin@gmail.com", password: "adminpassword123" });
    expect(adminRes.status).toBe(200);
    adminToken = adminRes.body.token;
  });

  afterAll(async () => {
    // Cleanup test-created records cleanly
    if (createdProductId) {
      await prisma.product.deleteMany({ where: { id: createdProductId } });
    }
    if (createdCategoryId) {
      await prisma.category.deleteMany({ where: { id: createdCategoryId } });
    }
    if (createdOrderId) {
      await prisma.order.deleteMany({ where: { id: createdOrderId } });
    }
    await prisma.user.deleteMany({
      where: { email: { in: [userAEmail, userBEmail, deactivatedEmail] } },
    });
    await prisma.$disconnect();
  });

  // ── 1. Health, Readiness, Metrics & 404 ───────────────────────────────────
  it("returns 200 on /health, /ready, /metrics and 404 on unknown routes", async () => {
    const health = await request(app).get("/health");
    expect(health.status).toBe(200);
    expect(health.body.status).toBe("ok");

    const ready = await request(app).get("/ready");
    expect(ready.status).toBe(200);
    expect(ready.body.checks.database).toBe("up");

    const metrics = await request(app).get("/metrics");
    expect(metrics.status).toBe(200);
    expect(metrics.text).toContain("http_requests_total");

    const notFound = await request(app).get("/api/v1/does-not-exist-xyz");
    expect(notFound.status).toBe(404);
  });

  // ── 2. Auth Lifecycle, Refresh Rotation, Logout & Deactivation ────────────
  it("supports signup, refresh token rotation, reuse detection, and blocks deactivated users", async () => {
    const signupA = await request(app).post("/api/v1/auth/signup").send({
      name: "Test User A",
      email: userAEmail,
      password: "Password123!",
      passwordConfirm: "Password123!",
    });
    expect(signupA.status).toBe(201);
    expect(signupA.body.token).toBeTruthy();
    expect(signupA.body.data.isEmailVerified).toBe(false);
    userAToken = signupA.body.token;
    userACookie = signupA.headers["set-cookie"];
    expect(userACookie).toBeTruthy();

    // Refresh rotation
    const refresh1 = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", userACookie);
    expect(refresh1.status).toBe(200);
    expect(refresh1.body.token).toBeTruthy();
    const rotatedCookie = refresh1.headers["set-cookie"];

    // Reusing OLD refresh cookie triggers reuse detection (401)
    const reuseAttempt = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", userACookie);
    expect(reuseAttempt.status).toBe(401);

    // Family was revoked, so even rotated cookie is now invalidated
    const afterReuse = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", rotatedCookie);
    expect(afterReuse.status).toBe(401);

    // Signup User B
    const signupB = await request(app).post("/api/v1/auth/signup").send({
      name: "Test User B",
      email: userBEmail,
      password: "Password123!",
      passwordConfirm: "Password123!",
    });
    expect(signupB.status).toBe(201);
    userBToken = signupB.body.token;

    // Deactivation blocks both JWT and Login
    const deactSignup = await request(app).post("/api/v1/auth/signup").send({
      name: "Deact User",
      email: deactivatedEmail,
      password: "Password123!",
      passwordConfirm: "Password123!",
    });
    const deactToken = deactSignup.body.token;
    const delRes = await request(app)
      .delete("/api/v1/users/deleteMe")
      .set("Authorization", `Bearer ${deactToken}`);
    expect(delRes.status).toBe(204);

    const jwtAfterDeact = await request(app)
      .get("/api/v1/users/getMe")
      .set("Authorization", `Bearer ${deactToken}`);
    expect(jwtAfterDeact.status).toBe(401);

    const loginAfterDeact = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: deactivatedEmail, password: "Password123!" });
    expect(loginAfterDeact.status).toBe(403);
  });

  // ── 3. Security Regressions: Webhook Forgery, Upload RBAC, ChangePwd, API Keys ─
  it("blocks forged Stripe webhooks, restricts /upload to admin/manager, and hashes API keys", async () => {
    // Forged Stripe webhook without valid signature MUST fail with 400
    const forgedWebhook = await request(app)
      .post("/webhook-checkout")
      .set("Content-Type", "application/json")
      .send(JSON.stringify({ type: "checkout.session.completed", data: { object: {} } }));
    expect(forgedWebhook.status).toBe(400);

    // Regular user cannot hit POST /api/v1/upload
    const uploadAsUser = await request(app)
      .post("/api/v1/upload")
      .set("Authorization", `Bearer ${userAToken}`)
      .send({ url: "https://evil.example/a.jpg" });
    expect(uploadAsUser.status).toBe(403);

    // changeMyPassword MUST require currentPassword
    const noCurrentPwd = await request(app)
      .put("/api/v1/users/changeMyPassword")
      .set("Authorization", `Bearer ${userAToken}`)
      .send({ password: "NewPassword999!" });
    expect(noCurrentPwd.status).toBe(400);

    // API Keys: hashed in DB, shown once on POST, masked on GET, scoped route match works
    const createKey = await request(app)
      .post("/api/v1/apikeys")
      .set("Authorization", `Bearer ${userAToken}`)
      .send({
        name: "Scoped Read Key",
        permissions: [{ route: "/api/v1/users/getMe", methods: ["GET"] }],
      });
    expect(createKey.status).toBe(201);
    const rawKey = createKey.body.data.key;
    expect(rawKey).toMatch(/^sv_live_/);

    const listKeys = await request(app)
      .get("/api/v1/apikeys")
      .set("Authorization", `Bearer ${userAToken}`);
    expect(listKeys.status).toBe(200);
    expect(listKeys.body.data[0].key).toBeUndefined();
    expect(listKeys.body.data[0].maskedKey).toBeTruthy();

    // Allowed route works with API key header
    const keyAllowed = await request(app)
      .get("/api/v1/users/getMe")
      .set("x-api-key", rawKey);
    expect(keyAllowed.status).toBe(200);

    // Disallowed route rejected with 403
    const keyBlocked = await request(app)
      .get("/api/v1/orders")
      .set("x-api-key", rawKey);
    expect(keyBlocked.status).toBe(403);
  });

  // ── 4. Atomic Inventory Concurrency, IDOR Fix & Cancellation Stock Restore ─
  it("prevents overselling under concurrent checkouts, blocks order IDOR, and restores stock on cancel", async () => {
    const defaultTenant = await prisma.raw.tenant.findUnique({ where: { slug: "shopverse" } });
    const cat = await prisma.category.create({
      data: { tenantId: defaultTenant.id, name: `TestCat-${stamp}`, slug: `testcat-${stamp}` },
    });
    createdCategoryId = cat.id;

    // Create a product with ONLY 1 unit in stock
    const prod = await prisma.product.create({
      data: {
        tenantId: defaultTenant.id,
        title: `Last Unit Product ${stamp}`,
        slug: `last-unit-${stamp}`,
        description: "Concurrency test item with single stock unit",
        quantity: 1,
        sold: 0,
        price: 120,
        imageCover: "sv-macbook-air-m2.jpg",
        images: ["sv-macbook-air-m2.jpg"],
        colors: ["Black"],
        categoryId: cat.id,
      },
    });
    createdProductId = prod.id;

    // Cannot add 2 units when only 1 is in stock
    const excessCart = await request(app)
      .post("/api/v1/cart")
      .set("Authorization", `Bearer ${userAToken}`)
      .send({ productId: prod.id, quantity: 2 });
    expect(excessCart.status).toBe(400);

    // Both User A and User B add the last 1 unit to their respective carts
    const cartA = await request(app)
      .post("/api/v1/cart")
      .set("Authorization", `Bearer ${userAToken}`)
      .send({ productId: prod.id, quantity: 1 });
    expect(cartA.status).toBe(200);

    const cartB = await request(app)
      .post("/api/v1/cart")
      .set("Authorization", `Bearer ${userBToken}`)
      .send({ productId: prod.id, quantity: 1 });
    expect(cartB.status).toBe(200);

    // Race both checkouts simultaneously!
    const [orderResA, orderResB] = await Promise.all([
      request(app)
        .post(`/api/v1/orders/${cartA.body.data.id}`)
        .set("Authorization", `Bearer ${userAToken}`)
        .send({ shippingAddress: { city: "Cairo", details: "123 Test St", phone: "01012345678" } }),
      request(app)
        .post(`/api/v1/orders/${cartB.body.data.id}`)
        .set("Authorization", `Bearer ${userBToken}`)
        .send({ shippingAddress: { city: "Giza", details: "456 Race Ave", phone: "01087654321" } }),
    ]);

    const statuses = [orderResA.status, orderResB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);

    const winnerRes = orderResA.status === 201 ? orderResA : orderResB;
    const winnerToken = orderResA.status === 201 ? userAToken : userBToken;
    const loserToken = orderResA.status === 201 ? userBToken : userAToken;
    createdOrderId = winnerRes.body.data.id;

    // Product stock MUST be exactly 0 (never negative)
    const prodAfterCheckout = await prisma.product.findUnique({ where: { id: prod.id } });
    expect(prodAfterCheckout.quantity).toBe(0);
    expect(prodAfterCheckout.sold).toBe(1);

    // IDOR Check: loser user CANNOT read winner's order (403)
    const idorAttempt = await request(app)
      .get(`/api/v1/orders/${createdOrderId}`)
      .set("Authorization", `Bearer ${loserToken}`);
    expect(idorAttempt.status).toBe(403);

    // Owner CAN read own order
    const ownerRead = await request(app)
      .get(`/api/v1/orders/${createdOrderId}`)
      .set("Authorization", `Bearer ${winnerToken}`);
    expect(ownerRead.status).toBe(200);
    expect(ownerRead.body.data.currency).toBe("USD");
    expect(ownerRead.body.data.shippingPrice).toBe(0); // $120 >= $100 free shipping!

    // Cancel Order -> restores stock back to 1 and sold back to 0!
    const cancelRes = await request(app)
      .put(`/api/v1/orders/${createdOrderId}/cancel`)
      .set("Authorization", `Bearer ${winnerToken}`)
      .send({ reason: "Changed my mind" });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.status).toBe("cancelled");

    const prodAfterCancel = await prisma.product.findUnique({ where: { id: prod.id } });
    expect(prodAfterCancel.quantity).toBe(1);
    expect(prodAfterCancel.sold).toBe(0);
  });

  // ── 5. Admin Analytics, CSV Export, Audit Logs & Pagination Clamping ──────
  it("serves admin analytics, CSV export, audit logs, and clamps pagination", async () => {
    const analytics = await request(app)
      .get("/api/v1/dashboard/analytics?range=30d")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(analytics.status).toBe(200);
    expect(Array.isArray(analytics.body.data.timeSeries)).toBe(true);
    expect(Array.isArray(analytics.body.data.lowStockProducts)).toBe(true);

    const csv = await request(app)
      .get("/api/v1/dashboard/export/orders")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(csv.status).toBe(200);
    expect(csv.text).toContain("OrderNumber,Customer");

    const audit = await request(app)
      .get("/api/v1/audit-logs")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(audit.status).toBe(200);
    expect(Array.isArray(audit.body.data)).toBe(true);

    // Pagination clamping: negative page & huge limit
    const clamped = await request(app).get("/api/v1/products?page=-5&limit=999999");
    expect(clamped.status).toBe(200);
    expect(clamped.body.paginationResult.currentPage).toBe(1);
    expect(clamped.body.paginationResult.limit).toBe(100);
  });
});
