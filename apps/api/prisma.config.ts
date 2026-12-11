import { defineConfig } from "prisma/config";

// Prisma 7 no longer reads .env automatically. Load the local file if present (development);
// in CI/production the variables come from the environment / secret store.
try {
  process.loadEnvFile(".env");
} catch {
  /* no local .env */
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // Migrations always run as the schema owner, never as a runtime role.
  datasource: { url: process.env.PRISMA_MIGRATE_URL ?? process.env.DATABASE_MIGRATOR_URL ?? "" },
});
