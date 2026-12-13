/**
 * Pluggable Email Sender
 * Supports Resend (RESEND_API_KEY) or Nodemailer SMTP (EMAIL_HOST + EMAIL_USER).
 */
const nodemailer = require("nodemailer");
const logger = require("./logger");

const sendEmail = async (options) => {
  const to = options.email || options.to;
  const subject = options.subject || "ShopVerse Notification";
  const text = options.message || options.text || "";
  const html = options.html || undefined;

  if (process.env.RESEND_API_KEY) {
    const { Resend } = require("resend");
    const resend = new Resend(process.env.RESEND_API_KEY);
    const from = process.env.EMAIL_FROM || "ShopVerse <onboarding@resend.dev>";
    const result = await resend.emails.send({
      from,
      to,
      subject,
      text,
      html: html || `<p>${text.replace(/\n/g, "<br/>")}</p>`,
    });
    if (result?.error) {
      throw new Error(result.error.message || "Resend email failed");
    }
    logger.info({ to, subject, provider: "resend" }, "Email delivered");
    return result;
  }

  if (!process.env.EMAIL_HOST || !process.env.EMAIL_USER) {
    const err = new Error("Email transport is not configured (set EMAIL_HOST/EMAIL_USER or RESEND_API_KEY)");
    err.code = "EMAIL_NOT_CONFIGURED";
    throw err;
  }

  const port = parseInt(process.env.EMAIL_PORT, 10) || 587;
  const transporter = nodemailer.createTransport({
    host: process.env.EMAIL_HOST,
    port,
    secure: port === 465,
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASSWORD,
    },
  });

  const info = await transporter.sendMail({
    from: process.env.EMAIL_FROM || `ShopVerse <${process.env.EMAIL_USER}>`,
    to,
    subject,
    text,
    html,
  });

  logger.info({ to, subject, messageId: info.messageId, provider: "smtp" }, "Email delivered");
  return info;
};

module.exports = sendEmail;
