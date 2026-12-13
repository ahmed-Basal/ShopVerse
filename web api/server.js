const path = require("path");
const dotenv = require("dotenv");

dotenv.config({ path: path.join(__dirname, ".env") });

const app = require("./app");
const dbConnection = require("./config/database");
const prisma = require("./config/prismaClient");
const { closeRedis } = require("./config/redis");
const { startEmailWorker, closeEmailQueue } = require("./utils/emailQueue");
const sseHub = require("./utils/sseHub");
const seedUsers = require("./utils/dummyData/seedUsers");
const logger = require("./utils/logger");

const PORT = process.env.PORT || 8000;

let server;

async function bootstrap() {
  await dbConnection();

  // Only auto-seed empty database in development
  if (process.env.NODE_ENV !== "production") {
    await seedUsers();
  }

  sseHub.startHeartbeat();
  startEmailWorker();

  server = app.listen(PORT, () => {
    logger.info({ port: PORT, env: process.env.NODE_ENV || "development" }, "ShopVerse API running");
  });
}

async function gracefulShutdown(signal) {
  logger.info({ signal }, "Graceful shutdown initiated");
  sseHub.stopHeartbeat();

  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await closeEmailQueue();
  await closeRedis();
  await prisma.$disconnect();
  logger.info("All connections closed cleanly. Exiting.");
  process.exit(0);
}

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));

process.on("unhandledRejection", (err) => {
  logger.error({ err }, "UnhandledRejection detected");
  gracefulShutdown("unhandledRejection");
});

bootstrap().catch((err) => {
  logger.error({ err }, "Failed to start ShopVerse API");
  process.exit(1);
});
