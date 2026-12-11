import { execSync } from "node:child_process";
import Redis from "ioredis";
import pg from "pg";
import { createDb } from "../src/database/clients";
import { seedReference } from "../src/seed/reference";

/** Once per run: fresh test database, all migrations, reference data, empty Redis db 15. */
export default async function setup() {
  try {
    process.loadEnvFile(".env");
  } catch {
    /* CI */
  }
  const su = new pg.Client({ connectionString: process.env.TEST_DATABASE_SUPERUSER_URL });
  await su.connect();
  try {
    for (const sql of [
      "DROP DATABASE IF EXISTS acharya_test WITH (FORCE)",
      "CREATE DATABASE acharya_test OWNER acharya_migrator",
      "REVOKE ALL ON DATABASE acharya_test FROM PUBLIC",
      "GRANT CONNECT ON DATABASE acharya_test TO acharya_app, acharya_platform, acharya_backup",
    ]) await su.query(sql);
  } finally {
    await su.end();
  }
  execSync("npx prisma migrate deploy", { stdio: "pipe", env: { ...process.env, PRISMA_MIGRATE_URL: process.env.TEST_DATABASE_MIGRATOR_URL } });
  const db = createDb(process.env.TEST_DATABASE_MIGRATOR_URL!, "acharya-test-seed");
  await seedReference(db);
  await db.$disconnect();
  const redis = new Redis(process.env.TEST_REDIS_URL!);
  await redis.flushdb();
  redis.disconnect();
}
