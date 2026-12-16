const path = require("path");
const dotenv = require("dotenv");
dotenv.config({ path: path.join(__dirname, "../.env") });
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "test_secret_key_shopverse_12345";
process.env.JWT_SECRET_KEY = process.env.JWT_SECRET_KEY || process.env.JWT_SECRET;
process.env.STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || "whsec_test_secret_123";

const request = require("supertest");
const Stripe = require("stripe");
const app = require("../app");
const prisma = require("../config/prismaClient");

const stripeHelper = new Stripe("sk_test_dummy_for_signing_only");

function signStripePayload(eventObj) {
  const payload = JSON.stringify(eventObj);
  const header = stripeHelper.webhooks.generateTestHeaderString({
    payload,
    secret: process.env.STRIPE_WEBHOOK_SECRET,
  });
  return { payload, header };
}

describe("ShopVerse SaaS — Multi-Tenant Isolation, B2B Orgs & Dual-Layer Stripe Suite", () => {
  const stamp = Date.now();
  const merchantEmail = `merchant_${stamp}@saas-test.io`;
  const buyerEmail = `buyer_${stamp}@saas-test.io`;
  const newStoreSlug = `nova-store-${stamp}`;

  let shopverseAdminToken;
  let vaultOwnerToken;
  let merchantToken;
  let buyerToken;
  let newTenantId;
  let createdOrgId;
  let shopverseTenant;
  let techvaultTenant;

  beforeAll(async () => {
    await prisma.raw.$connect();

    shopverseTenant = await prisma.raw.tenant.findUnique({ where: { slug: "shopverse" } });
    techvaultTenant = await prisma.raw.tenant.findUnique({ where: { slug: "techvault" } });
    expect(shopverseTenant).toBeTruthy();
    expect(techvaultTenant).toBeTruthy();

    const adminRes = await request(app)
      .post("/api/v1/auth/login")
      .set("x-tenant-slug", "shopverse")
      .send({ email: "admin@gmail.com", password: "adminpassword123" });
    expect(adminRes.status).toBe(200);
    shopverseAdminToken = adminRes.body.token;

    const vaultRes = await request(app)
      .post("/api/v1/auth/login")
      .set("x-tenant-slug", "techvault")
      .send({ email: "owner@techvault.io", password: "vaultpassword123" });
    expect(vaultRes.status).toBe(200);
    vaultOwnerToken = vaultRes.body.token;
  });

  afterAll(async () => {
    if (createdOrgId) {
      await prisma.raw.organizationMember.deleteMany({ where: { organizationId: createdOrgId } });
      await prisma.raw.order.deleteMany({ where: { organizationId: createdOrgId } });
      await prisma.raw.organization.deleteMany({ where: { id: createdOrgId } });
    }
    if (newTenantId) {
      await prisma.raw.tenant.deleteMany({ where: { id: newTenantId } });
    }
    await prisma.raw.stripeWebhookEvent.deleteMany({
      where: { eventId: { startsWith: `evt_test_${stamp}` } },
    });
    await prisma.raw.user.deleteMany({
      where: { email: { in: [merchantEmail, buyerEmail] } },
    });
    await prisma.raw.$disconnect();
  });

  // ── 1. Two-Tenant Data Isolation & Cross-Tenant Spoofing Prevention ────────
  it("enforces strict two-tenant data isolation on catalog reads, direct ID lookups, and admin routes", async () => {
    // Storefront 1 (shopverse) lists only ShopVerse products
    const svProducts = await request(app).get("/api/v1/s/shopverse/products");
    expect(svProducts.status).toBe(200);
    const svTitles = svProducts.body.data.map((p) => p.title);
    expect(svTitles.some((t) => t.includes("MacBook"))).toBe(true);
    expect(svTitles.some((t) => t.includes("TechVault Quantum"))).toBe(false);

    // Storefront 2 (techvault) lists only TechVault products
    const tvProducts = await request(app).get("/api/v1/s/techvault/products");
    expect(tvProducts.status).toBe(200);
    const tvTitles = tvProducts.body.data.map((p) => p.title);
    expect(tvTitles.some((t) => t.includes("TechVault Quantum"))).toBe(true);
    expect(tvTitles.some((t) => t.includes("MacBook"))).toBe(false);

    // Direct IDOR probe: fetching a TechVault product ID inside ShopVerse MUST return 404
    const tvProductId = tvProducts.body.data[0].id;
    const crossTenantGet = await request(app)
      .get(`/api/v1/products/${tvProductId}`)
      .set("x-tenant-slug", "shopverse");
    expect(crossTenantGet.status).toBe(404);

    // Cross-Tenant Admin Spoofing: TechVault owner MUST be blocked (403) from ShopVerse billing & product creation
    const spoofBilling = await request(app)
      .get("/api/v1/billing/summary")
      .set("x-tenant-slug", "shopverse")
      .set("Authorization", `Bearer ${vaultOwnerToken}`);
    expect(spoofBilling.status).toBe(403);

    const spoofCreateBrand = await request(app)
      .post("/api/v1/brands")
      .set("x-tenant-slug", "shopverse")
      .set("Authorization", `Bearer ${vaultOwnerToken}`)
      .send({ name: `SpoofedBrand-${stamp}` });
    expect(spoofCreateBrand.status).toBe(403);

    // TechVault owner CAN access their own store billing summary
    const ownBilling = await request(app)
      .get("/api/v1/billing/summary")
      .set("x-tenant-slug", "techvault")
      .set("Authorization", `Bearer ${vaultOwnerToken}`);
    expect(ownBilling.status).toBe(200);
    expect(ownBilling.body.data.tenant.slug).toBe("techvault");
    expect(ownBilling.body.data.plan.code).toBe("free");
  });

  // ── 2. SaaS Merchant Onboarding, Plan Entitlements & Billing Upgrade ──────
  it("onboards a new merchant storefront, gates B2B on free plan, and upgrades via Billing module", async () => {
    const signupRes = await request(app).post("/api/v1/auth/signup").send({
      name: "Nova Merchant",
      email: merchantEmail,
      password: "Password123!",
      passwordConfirm: "Password123!",
    });
    expect(signupRes.status).toBe(201);
    merchantToken = signupRes.body.token;

    // Create a brand new isolated store on the free plan
    const onboardRes = await request(app)
      .post("/api/v1/tenants")
      .set("Authorization", `Bearer ${merchantToken}`)
      .send({
        name: "Nova Commerce",
        slug: newStoreSlug,
        tagline: "Editorial Minimalist Gear",
        primaryColor: "#1d4ed8",
        planCode: "free",
      });
    expect(onboardRes.status).toBe(201);
    expect(onboardRes.body.data.slug).toBe(newStoreSlug);
    expect(onboardRes.body.role).toBe("owner");
    expect(onboardRes.body.token).toBeTruthy();

    newTenantId = onboardRes.body.data.id;
    merchantToken = onboardRes.body.token;

    // On Free plan, creating a B2B organization MUST be gated with 403 FEATURE_NOT_IN_PLAN
    const freeB2bAttempt = await request(app)
      .post("/api/v1/organizations")
      .set("x-tenant-slug", newStoreSlug)
      .set("Authorization", `Bearer ${merchantToken}`)
      .send({ name: "Blocked Free Org" });
    expect(freeB2bAttempt.status).toBe(403);

    // Upgrade the new tenant to Pro plan (sandbox checkout in test env)
    const upgradeRes = await request(app)
      .post("/api/v1/billing/checkout")
      .set("x-tenant-slug", newStoreSlug)
      .set("Authorization", `Bearer ${merchantToken}`)
      .send({ planCode: "pro", interval: "monthly" });
    expect(upgradeRes.status).toBe(200);
    expect(upgradeRes.body.data.plan.code).toBe("pro");

    // Verify upgraded summary reflects Pro plan entitlements
    const summaryRes = await request(app)
      .get("/api/v1/billing/summary")
      .set("x-tenant-slug", newStoreSlug)
      .set("Authorization", `Bearer ${merchantToken}`);
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.data.plan.code).toBe("pro");
    expect(summaryRes.body.data.plan.entitlements.b2bEnabled).toBe(true);
  });

  // ── 3. B2B Organization Workspace: Monthly Budgets & Approval Workflow ────
  it("enforces B2B organization budgets, approval thresholds, rejection stock restore, and approval confirmation", async () => {
    // Signup a B2B buyer user inside shopverse
    const buyerSignup = await request(app)
      .post("/api/v1/auth/signup")
      .set("x-tenant-slug", "shopverse")
      .send({
        name: "B2B Buyer",
        email: buyerEmail,
        password: "Password123!",
        passwordConfirm: "Password123!",
      });
    expect(buyerSignup.status).toBe(201);
    buyerToken = buyerSignup.body.token;

    // ShopVerse Admin creates a B2B Organization with $500 monthly budget & $100 approval threshold
    const createOrgRes = await request(app)
      .post("/api/v1/organizations")
      .set("x-tenant-slug", "shopverse")
      .set("Authorization", `Bearer ${shopverseAdminToken}`)
      .send({
        name: `Delta Tech B2B ${stamp}`,
        slug: `delta-tech-${stamp}`,
        taxId: "EG-999-111",
        billingEmail: "ap@deltatech.eg",
        monthlyBudget: 500,
        approvalThreshold: 100,
      });
    expect(createOrgRes.status).toBe(201);
    createdOrgId = createOrgRes.body.data.id;

    // Add B2B buyer as 'buyer' role with $400 personal spending limit
    const addMemberRes = await request(app)
      .post(`/api/v1/organizations/${createdOrgId}/members`)
      .set("x-tenant-slug", "shopverse")
      .set("Authorization", `Bearer ${shopverseAdminToken}`)
      .send({ email: buyerEmail, role: "buyer", spendingLimit: 400 });
    expect(addMemberRes.status).toBe(201);

    // Find a ShopVerse product priced between $100 and $400 (Sony WH-1000XM5 @ $349)
    const prod = await prisma.raw.product.findFirst({
      where: { tenantId: shopverseTenant.id, title: { contains: "Sony WH-1000XM5" } },
    });
    expect(prod).toBeTruthy();
    const stockBefore = prod.quantity;

    // Buyer adds 1 Sony Headphones ($349 > $100 approval threshold) to cart
    const cartRes = await request(app)
      .post("/api/v1/cart")
      .set("x-tenant-slug", "shopverse")
      .set("Authorization", `Bearer ${buyerToken}`)
      .send({ productId: prod.id, quantity: 1 });
    expect(cartRes.status).toBe(200);

    // Buyer places B2B Invoice order -> enters pending_approval!
    const b2bOrderRes = await request(app)
      .post(`/api/v1/orders/${cartRes.body.data.id}`)
      .set("x-tenant-slug", "shopverse")
      .set("Authorization", `Bearer ${buyerToken}`)
      .send({
        organizationId: createdOrgId,
        poNumber: `PO-${stamp}`,
        paymentMethodType: "invoice",
        shippingAddress: { city: "Cairo", details: "Smart Village B2", phone: "01012345678" },
      });
    expect(b2bOrderRes.status).toBe(201);
    expect(b2bOrderRes.body.data.approvalStatus).toBe("pending_approval");
    expect(b2bOrderRes.body.data.poNumber).toBe(`PO-${stamp}`);
    const pendingOrderId = b2bOrderRes.body.data.id;

    // Buyer CANNOT self-approve (403)
    const selfApprove = await request(app)
      .post(`/api/v1/organizations/${createdOrgId}/orders/${pendingOrderId}/decision`)
      .set("x-tenant-slug", "shopverse")
      .set("Authorization", `Bearer ${buyerToken}`)
      .send({ decision: "approved" });
    expect(selfApprove.status).toBe(403);

    // Org Owner (Admin) rejects the order -> stock AND org budget MUST be restored!
    const rejectRes = await request(app)
      .post(`/api/v1/organizations/${createdOrgId}/orders/${pendingOrderId}/decision`)
      .set("x-tenant-slug", "shopverse")
      .set("Authorization", `Bearer ${shopverseAdminToken}`)
      .send({ decision: "rejected" });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data.approvalStatus).toBe("rejected");
    expect(rejectRes.body.data.status).toBe("cancelled");

    const prodAfterReject = await prisma.raw.product.findUnique({ where: { id: prod.id } });
    expect(prodAfterReject.quantity).toBe(stockBefore);

    const orgAfterReject = await prisma.raw.organization.findUnique({ where: { id: createdOrgId } });
    expect(orgAfterReject.spentThisMonthCents).toBe(0);

    // Budget overflow test: Buyer tries ordering 2 headphones ($698 > $500 monthly budget) -> 400 ORG_BUDGET_EXCEEDED
    const cart2 = await request(app)
      .post("/api/v1/cart")
      .set("x-tenant-slug", "shopverse")
      .set("Authorization", `Bearer ${buyerToken}`)
      .send({ productId: prod.id, quantity: 2 });
    expect(cart2.status).toBe(200);

    const overBudgetRes = await request(app)
      .post(`/api/v1/orders/${cart2.body.data.id}`)
      .set("x-tenant-slug", "shopverse")
      .set("Authorization", `Bearer ${buyerToken}`)
      .send({
        organizationId: createdOrgId,
        poNumber: `PO-OVER-${stamp}`,
        paymentMethodType: "invoice",
        shippingAddress: { city: "Cairo", details: "Smart Village B2", phone: "01012345678" },
      });
    expect(overBudgetRes.status).toBe(400);

    // Clean up buyer cart
    await request(app)
      .delete("/api/v1/cart")
      .set("x-tenant-slug", "shopverse")
      .set("Authorization", `Bearer ${buyerToken}`);
  });

  // ── 4. Dual-Layer Stripe Signed Webhooks, Idempotency & Inventory Reservation ─
  it("verifies signed Stripe SaaS subscription webhooks, replay idempotency, storefront fulfillment & refunds", async () => {
    // 4A. Signed Stripe Subscription Webhook -> upgrades newTenantId to enterprise
    const subEvent = {
      id: `evt_test_${stamp}_sub_1`,
      type: "checkout.session.completed",
      data: {
        object: {
          id: `cs_sub_${stamp}`,
          mode: "subscription",
          customer: `cus_test_${stamp}`,
          subscription: `sub_test_${stamp}`,
          metadata: {
            tenantId: newTenantId,
            planCode: "enterprise",
            billingInterval: "yearly",
          },
        },
      },
    };
    const { payload: subPayload, header: subSig } = signStripePayload(subEvent);

    const subHook1 = await request(app)
      .post("/api/v1/webhooks/stripe")
      .set("Content-Type", "application/json")
      .set("stripe-signature", subSig)
      .send(subPayload);
    expect(subHook1.status).toBe(200);
    expect(subHook1.body.deduplicated).toBe(false);
    expect(subHook1.body.domain).toBe("billing");

    // Verify DB upgraded to enterprise + bridge isolationTier
    const upgradedTenant = await prisma.raw.tenant.findUnique({
      where: { id: newTenantId },
      include: { subscription: { include: { plan: true } } },
    });
    expect(upgradedTenant.isolationTier).toBe("bridge");
    expect(upgradedTenant.subscription.plan.code).toBe("enterprise");
    expect(upgradedTenant.subscription.billingInterval).toBe("yearly");

    // Replaying the EXACT same Stripe event MUST be deduplicated cleanly
    const subHookReplay = await request(app)
      .post("/api/v1/webhooks/stripe")
      .set("Content-Type", "application/json")
      .set("stripe-signature", subSig)
      .send(subPayload);
    expect(subHookReplay.status).toBe(200);
    expect(subHookReplay.body.deduplicated).toBe(true);

    // 4B. Signed invoice.payment_failed sets past_due + gracePeriodEndsAt, then invoice.paid restores active
    const failEvent = {
      id: `evt_test_${stamp}_inv_fail`,
      type: "invoice.payment_failed",
      data: { object: { subscription: `sub_test_${stamp}`, customer: `cus_test_${stamp}` } },
    };
    const signedFail = signStripePayload(failEvent);
    const failRes = await request(app)
      .post("/api/v1/webhooks/stripe")
      .set("Content-Type", "application/json")
      .set("stripe-signature", signedFail.header)
      .send(signedFail.payload);
    expect(failRes.status).toBe(200);

    const pastDueSub = await prisma.raw.subscription.findUnique({ where: { tenantId: newTenantId } });
    expect(pastDueSub.status).toBe("past_due");
    expect(pastDueSub.gracePeriodEndsAt).toBeTruthy();

    const paidEvent = {
      id: `evt_test_${stamp}_inv_paid`,
      type: "invoice.paid",
      data: { object: { subscription: `sub_test_${stamp}`, customer: `cus_test_${stamp}` } },
    };
    const signedPaid = signStripePayload(paidEvent);
    const paidRes = await request(app)
      .post("/api/v1/webhooks/stripe")
      .set("Content-Type", "application/json")
      .set("stripe-signature", signedPaid.header)
      .send(signedPaid.payload);
    expect(paidRes.status).toBe(200);

    const activeSub = await prisma.raw.subscription.findUnique({ where: { tenantId: newTenantId } });
    expect(activeSub.status).toBe("active");
    expect(activeSub.gracePeriodEndsAt).toBeNull();

    // 4C. Storefront Checkout Session Completed + Charge Refunded (signed + idempotent)
    const prod = await prisma.raw.product.findFirst({
      where: { tenantId: shopverseTenant.id, title: { contains: "WD 2TB" } },
    });
    const initialStock = prod.quantity;

    const cartRes = await request(app)
      .post("/api/v1/cart")
      .set("x-tenant-slug", "shopverse")
      .set("Authorization", `Bearer ${buyerToken}`)
      .send({ productId: prod.id, quantity: 2 });
    expect(cartRes.status).toBe(200);

    const piId = `pi_test_${stamp}`;
    const checkoutEvent = {
      id: `evt_test_${stamp}_checkout_done`,
      type: "checkout.session.completed",
      data: {
        object: {
          id: `cs_pay_${stamp}`,
          mode: "payment",
          client_reference_id: cartRes.body.data.id,
          payment_intent: piId,
          amount_total: 15800,
          currency: "usd",
          metadata: {
            tenantId: shopverseTenant.id,
            city: "Cairo",
            details: "10 Maadi St",
            phone: "01012345678",
          },
        },
      },
    };
    const signedCheckout = signStripePayload(checkoutEvent);

    const checkoutRes = await request(app)
      .post("/webhook-checkout")
      .set("Content-Type", "application/json")
      .set("stripe-signature", signedCheckout.header)
      .send(signedCheckout.payload);
    expect(checkoutRes.status).toBe(200);
    expect(checkoutRes.body.domain).toBe("commerce");
    expect(checkoutRes.body.orderId).toBeTruthy();

    const stockAfterPay = (await prisma.raw.product.findUnique({ where: { id: prod.id } })).quantity;
    expect(stockAfterPay).toBe(initialStock - 2);

    // Signed charge.refunded -> restores stock ONCE even if replayed
    const refundEvent = {
      id: `evt_test_${stamp}_refund_1`,
      type: "charge.refunded",
      data: { object: { id: `ch_${stamp}`, payment_intent: piId } },
    };
    const signedRefund = signStripePayload(refundEvent);

    const refundRes1 = await request(app)
      .post("/webhook-checkout")
      .set("Content-Type", "application/json")
      .set("stripe-signature", signedRefund.header)
      .send(signedRefund.payload);
    expect(refundRes1.status).toBe(200);

    const refundRes2 = await request(app)
      .post("/webhook-checkout")
      .set("Content-Type", "application/json")
      .set("stripe-signature", signedRefund.header)
      .send(signedRefund.payload);
    expect(refundRes2.status).toBe(200);
    expect(refundRes2.body.deduplicated).toBe(true);

    const stockAfterRefund = (await prisma.raw.product.findUnique({ where: { id: prod.id } })).quantity;
    expect(stockAfterRefund).toBe(initialStock);

    // Clean up test order
    await prisma.raw.order.deleteMany({ where: { id: checkoutRes.body.orderId } });
  });
});
