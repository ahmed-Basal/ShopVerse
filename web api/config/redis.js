/**
 * Optional Redis Connection Configuration (Graceful Fallback)
 * Only connects when REDIS_URL is explicitly configured.
 */
const { Redis } = require("ioredis");
const logger = require("../utils/logger");

let redisClient = null;
let redisHealthy = false;

function isRedisEnabled() {
  return Boolean(process.env.REDIS_URL && process.env.REDIS_URL.trim() !== "");
}

function getRedisClient() {
  if (!isRedisEnabled()) return null;

  if (!redisClient) {
    redisClient = new Redis(process.env.REDIS_URL, {
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
      lazyConnect: true,
      retryStrategy(times) {
        if (times > 5) return null; // Stop hammering if Redis unavailable
        return Math.min(times * 500, 3000);
      },
    });

    redisClient.on("ready", () => {
      redisHealthy = true;
      logger.info("Redis connected and ready");
    });

    redisClient.on("close", () => {
      redisHealthy = false;
    });

    redisClient.on("error", (err) => {
      redisHealthy = false;
      logger.warn({ err: err.message }, "Redis connection error (using local fallback)");
    });
  }
  return redisClient;
}

function createRedisConnection() {
  if (!isRedisEnabled()) return null;
  const conn = new Redis(process.env.REDIS_URL, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    retryStrategy(times) {
      if (times > 5) return null;
      return Math.min(times * 500, 3000);
    },
  });
  conn.on("error", (err) => {
    logger.warn({ err: err.message }, "Redis worker connection error");
  });
  return conn;
}

async function pingRedis() {
  if (!isRedisEnabled()) return { enabled: false, status: "disabled" };
  try {
    const client = getRedisClient();
    const pong = await client.ping();
    return { enabled: true, status: pong === "PONG" ? "up" : "degraded" };
  } catch (err) {
    return { enabled: true, status: "down", error: err.message };
  }
}

async function closeRedis() {
  if (redisClient) {
    try {
      await redisClient.quit();
    } catch {
      redisClient.disconnect();
    }
    redisClient = null;
    redisHealthy = false;
  }
}

module.exports = {
  isRedisEnabled,
  isRedisHealthy: () => redisHealthy,
  getRedisClient,
  createRedisConnection,
  pingRedis,
  closeRedis,
};
