const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");

dotenv.config({ path: path.join(__dirname, "../.env") });
const { Client } = require("pg");

async function applyRls() {
  const sqlPath = path.join(__dirname, "rls.sql");
  const sql = fs.readFileSync(sqlPath, "utf8");
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query(sql);
    console.log("PostgreSQL Row-Level Security (RLS) policies applied cleanly.");
  } finally {
    await client.end();
  }
}

if (require.main === module) {
  applyRls()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("Failed to apply RLS policies:", err.message);
      process.exit(1);
    });
}

module.exports = { applyRls };
