import { logger } from "./common/logger";
import { loadEnv } from "./config/env";
import { createApp } from "./bootstrap";

async function main() {
  try {
    process.loadEnvFile(".env"); // local development only; production uses real environment variables
  } catch {
    /* no .env file */
  }
  const env = loadEnv();
  const app = await createApp(env);
  await app.listen(env.PORT);
  logger.info({ port: env.PORT, swagger: env.swaggerEnabled ? "/api/docs" : "off" }, "School Management System API listening");
}

main().catch((err: unknown) => {
  logger.fatal({ err: err instanceof Error ? err.message : String(err) }, "API failed to start");
  process.exit(1);
});
