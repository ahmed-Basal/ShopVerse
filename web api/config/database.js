const prisma = require("./prismaClient");
const logger = require("../utils/logger");

const dbConnection = async () => {
  try {
    await prisma.$connect();
    logger.info("PostgreSQL Database Connected successfully via Prisma");
  } catch (err) {
    logger.error({ err }, "Database connection error");
    process.exit(1);
  }
};

module.exports = dbConnection;
module.exports.prisma = prisma;
