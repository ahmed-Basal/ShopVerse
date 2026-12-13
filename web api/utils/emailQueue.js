/**
 * Email Queue — BullMQ + ioredis with automatic direct-send fallback when Redis is disabled.
 */
const { Queue, Worker } = require("bullmq");
const { isRedisEnabled, createRedisConnection } = require("../config/redis");
const sendEmail = require("./sendEmail");
const sseHub = require("./sseHub");
const logger = require("./logger");
const { emailJobsTotal } = require("./metrics");

const QUEUE_NAME = "emailQueue";

let emailQueue = null;
let emailWorker = null;

function buildEmailHtml(type, data = {}) {
  const frontendUrl = process.env.FRONTEND_URL || "http://localhost:4200";
  const base = (content) => `
    <div style="font-family: 'Manrope', Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #F6F5F1; color: #16181D; border-radius: 14px; overflow: hidden; border: 1px solid #E5E3DC;">
      <div style="background: #0F6B50; padding: 28px 36px; text-align: center;">
        <h1 style="margin: 0; font-size: 1.4rem; color: #FFFFFF; letter-spacing: -0.02em;">ShopVerse</h1>
      </div>
      <div style="padding: 32px 36px; background: #FFFFFF;">${content}</div>
      <div style="padding: 16px 36px; text-align: center; font-size: 12px; color: #6B7280;">
        &copy; ${new Date().getFullYear()} ShopVerse. All rights reserved.
      </div>
    </div>
  `;

  switch (type) {
    case "VERIFY_EMAIL":
      return base(`
        <h2 style="margin-top:0;color:#0F6B50;">Verify your email address</h2>
        <p>Hi ${data.name || "there"}, please confirm your ShopVerse email address to unlock full account security.</p>
        <div style="text-align:center;margin:28px 0;">
          <a href="${data.verifyUrl || frontendUrl}" style="background:#0F6B50;color:#fff;padding:12px 28px;border-radius:10px;text-decoration:none;font-weight:600;display:inline-block;">Verify Email</a>
        </div>
        <p style="font-size:13px;color:#6B7280;">This link expires in 24 hours.</p>
      `);
    case "ORDER_CONFIRMATION_EMAIL":
      return base(`
        <h2 style="margin-top:0;color:#0F6B50;">Order Confirmed</h2>
        <p>Thank you for your order <strong>${data.orderNumber || data.orderId}</strong>.</p>
        <p>Total: <strong>${data.currency || "USD"} ${data.amount}</strong></p>
        <p>Payment Method: <strong>${data.paymentMethod || "cash"}</strong></p>
        <div style="text-align:center;margin:24px 0;">
          <a href="${frontendUrl}/orders/${data.orderId || ""}" style="background:#0F6B50;color:#fff;padding:10px 24px;border-radius:8px;text-decoration:none;font-weight:600;">View Order</a>
        </div>
      `);
    case "ORDER_STATUS_EMAIL":
      return base(`
        <h2 style="margin-top:0;color:#0F6B50;">Order Update: ${data.status}</h2>
        <p>Your order <strong>${data.orderNumber || data.orderId}</strong> is now <strong>${data.status}</strong>.</p>
        ${data.trackingNumber ? `<p>Tracking: <strong>${data.carrier || ""} ${data.trackingNumber}</strong></p>` : ""}
      `);
    case "PASSWORD_RESET_EMAIL":
      return base(`
        <h2 style="margin-top:0;color:#16181D;">Password Reset Code</h2>
        <p>Use this 6-digit code to reset your ShopVerse password:</p>
        <div style="background:#F6F5F1;border:2px solid #0F6B50;border-radius:12px;padding:18px;text-align:center;margin:20px 0;">
          <span style="font-size:2rem;font-weight:800;color:#0F6B50;letter-spacing:0.2em;">${data.resetCode}</span>
        </div>
        <p style="font-size:13px;color:#6B7280;">Expires in 10 minutes. Ignore if you did not request this.</p>
      `);
    default:
      return base(`<p>${data.message || ""}</p>`);
  }
}

function getEmailQueue() {
  if (!isRedisEnabled()) return null;
  if (!emailQueue) {
    emailQueue = new Queue(QUEUE_NAME, {
      connection: createRedisConnection(),
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: "exponential", delay: 1000 },
        removeOnComplete: { count: 100 },
        removeOnFail: { count: 100 },
      },
    });
  }
  return emailQueue;
}

function startEmailWorker() {
  if (!isRedisEnabled() || emailWorker) return;

  emailWorker = new Worker(
    QUEUE_NAME,
    async (job) => {
      const { type, to, subject, data, userId } = job.data;
      const html = buildEmailHtml(type, data);
      await sendEmail({ to, subject, html, message: data?.message || subject });
      emailJobsTotal.inc({ status: "completed" });
      if (userId) {
        sseHub.sendToUser(userId, "email_status", { jobId: job.id, status: "delivered", type });
      }
      return { delivered: true, to, type };
    },
    {
      connection: createRedisConnection(),
      concurrency: 5,
    }
  );

  emailWorker.on("failed", (job, err) => {
    emailJobsTotal.inc({ status: "failed" });
    logger.warn({ jobId: job?.id, err: err.message }, "Email queue job failed");
  });

  logger.info("BullMQ Email worker started");
}

async function enqueueEmail({ type, to, subject, data = {}, userId }) {
  if (isRedisEnabled()) {
    try {
      const queue = getEmailQueue();
      const job = await queue.add(type, { type, to, subject, data, userId });
      logger.debug({ jobId: job.id, type, to }, "Email enqueued via BullMQ");
      return { queued: true, jobId: job.id };
    } catch (err) {
      logger.warn({ err: err.message }, "BullMQ enqueue failed; falling back to direct send");
    }
  }

  try {
    const html = buildEmailHtml(type, data);
    await sendEmail({ to, subject, html, message: data.message || subject });
    emailJobsTotal.inc({ status: "completed" });
    return { queued: false, delivered: true };
  } catch (err) {
    emailJobsTotal.inc({ status: "failed" });
    logger.warn({ err: err.message, type, to }, "Direct email send skipped/failed");
    return { queued: false, delivered: false, error: err.message };
  }
}

async function closeEmailQueue() {
  if (emailWorker) {
    await emailWorker.close().catch(() => {});
    emailWorker = null;
  }
  if (emailQueue) {
    await emailQueue.close().catch(() => {});
    emailQueue = null;
  }
}

module.exports = {
  enqueueEmail,
  startEmailWorker,
  getEmailQueue,
  closeEmailQueue,
  buildEmailHtml,
};
