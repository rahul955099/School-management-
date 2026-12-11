// npm run db:seed — reference data only (permissions, role templates, plans, platform settings).
// Runs as the schema owner. Contains no demo users or demo schools.
import { createDb } from "../database/clients";
import { seedReference } from "./reference";

async function main() {
  try {
    process.loadEnvFile(".env");
  } catch {
    /* environment provided by the platform */
  }
  const url = process.env.PRISMA_MIGRATE_URL ?? process.env.DATABASE_MIGRATOR_URL;
  if (!url) throw new Error("DATABASE_MIGRATOR_URL is not set");
  const db = createDb(url, "acharya-seed");
  try {
    await seedReference(db);
    console.log("reference data seeded");
  } finally {
    await db.$disconnect();
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
