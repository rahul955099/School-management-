// Runs before every test file: point the API at the TEST database and Redis db 15.
try {
  process.loadEnvFile(".env");
} catch {
  /* CI provides variables */
}
const need = (k: string) => {
  const v = process.env[k];
  if (!v) throw new Error(`${k} is not set (run: node infra/scripts/write-api-env.mjs)`);
  return v;
};
process.env.NODE_ENV = "test";
process.env.DATABASE_APP_URL = need("TEST_DATABASE_APP_URL");
process.env.DATABASE_PLATFORM_URL = need("TEST_DATABASE_PLATFORM_URL");
process.env.REDIS_URL = need("TEST_REDIS_URL");
process.env.APP_ORIGINS = "http://localhost:5173";
process.env.PLATFORM_ORIGINS = "http://localhost:5174";
