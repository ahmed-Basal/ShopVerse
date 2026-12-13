/**
 * Structured Pino Logger
 * JSON in production, pretty-print in development (when pino-pretty is installed), silent in tests.
 */
const pino = require("pino");

const isDev = process.env.NODE_ENV === "development";
const isTest = process.env.NODE_ENV === "test";

let transport;
if (isDev) {
  try {
    require.resolve("pino-pretty");
    transport = {
      target: "pino-pretty",
      options: {
        colorize: true,
        translateTime: "SYS:standard",
        ignore: "pid,hostname",
      },
    };
  } catch {
    transport = undefined;
  }
}

const logger = pino({
  level: isTest ? "silent" : process.env.LOG_LEVEL || "info",
  transport,
  base: {
    app: "shopverse-api",
    env: process.env.NODE_ENV || "development",
  },
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "req.headers['x-api-key']",
      "password",
      "token",
    ],
    censor: "[REDACTED]",
  },
  timestamp: pino.stdTimeFunctions.isoTime,
});

module.exports = logger;
