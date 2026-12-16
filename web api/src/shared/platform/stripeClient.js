const crypto = require("crypto");
const stripeFactory = require("stripe");

let cachedStripe = null;
let cachedKey = null;

function isStripeConfigured() {
  const key = process.env.STRIPE_SECRET || "";
  return Boolean(key && !key.includes("replace_me") && !key.includes("your_") && key.startsWith("sk_"));
}

function getStripe() {
  const key = process.env.STRIPE_SECRET || "sk_test_placeholder_for_webhook_verification";
  if (!cachedStripe || cachedKey !== key) {
    cachedStripe = stripeFactory(key);
    cachedKey = key;
  }
  return cachedStripe;
}

function getWebhookSecret() {
  return process.env.STRIPE_WEBHOOK_SECRET || "";
}

function constructWebhookEvent(rawBody, signatureHeader) {
  const secret = getWebhookSecret();
  if (!secret || secret === "whsec_replace_me" || !signatureHeader) {
    const err = new Error("Webhook signature verification failed: missing secret or stripe-signature");
    err.statusCode = 400;
    throw err;
  }
  return getStripe().webhooks.constructEvent(rawBody, signatureHeader, secret);
}

function buildIdempotencyKey(scope, entityId, suffix = "") {
  const raw = `${scope}:${entityId}:${suffix}`;
  return crypto.createHash("sha256").update(raw).digest("hex").slice(0, 48);
}

module.exports = {
  isStripeConfigured,
  getStripe,
  getWebhookSecret,
  constructWebhookEvent,
  buildIdempotencyKey,
};
