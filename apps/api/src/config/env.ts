import { z } from "zod";

const origins = z
  .string()
  .transform((s) => s.split(",").map((o) => o.trim()).filter(Boolean))
  .pipe(z.array(z.url()).min(1));

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(8080),
  /** School portal origin(s). Production: https://app.aiacharya.com */
  APP_ORIGINS: origins,
  /** Platform console origin(s). Production: https://platform.aiacharya.com */
  PLATFORM_ORIGINS: origins,
  /** Used to build links in invitation messages. */
  PUBLIC_APP_URL: z.url().default("http://localhost:5173"),
  DATABASE_APP_URL: z.url(),
  DATABASE_PLATFORM_URL: z.url(),
  REDIS_URL: z.string().regex(/^rediss?:\/\//),
  /** HMAC key for CSRF tokens, OTP and recovery-code hashes. 32+ random bytes. */
  SESSION_SECRET: z.string().min(43),
  /** AES-256-GCM key (32 bytes, base64url) for TOTP secrets at rest. */
  TOTP_ENCRYPTION_KEY: z.string().min(43),
  /** Message delivery. Phase 3 has only the development adapter (writes to the server log). */
  DELIVERY_ADAPTER: z.enum(["dev-log"]).default("dev-log"),
  /** Number of reverse proxies in front of the API (for the client IP). */
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
  /** Swagger UI at /api/docs. Defaults to on outside production. */
  SWAGGER: z.enum(["on", "off"]).optional(),
});

export type Env = z.infer<typeof schema> & { totpKey: Buffer; swaggerEnabled: boolean };

/** Validates configuration at boot. Error messages name variables only, never their values. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    const names = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    throw new Error(`Invalid API configuration:\n  ${names.join("\n  ")}`);
  }
  const env = parsed.data;
  const totpKey = Buffer.from(env.TOTP_ENCRYPTION_KEY, "base64url");
  if (totpKey.length !== 32) throw new Error("Invalid API configuration: TOTP_ENCRYPTION_KEY must decode to 32 bytes");
  if (env.NODE_ENV === "production") {
    // No real SMS/email provider exists in Phase 3; refuse to pretend otherwise in production.
    if (env.DELIVERY_ADAPTER === "dev-log") throw new Error("Invalid API configuration: the dev-log delivery adapter cannot run in production");
    for (const o of [...env.APP_ORIGINS, ...env.PLATFORM_ORIGINS]) {
      if (!o.startsWith("https://")) throw new Error("Invalid API configuration: production origins must use https");
    }
  }
  return { ...env, totpKey, swaggerEnabled: env.SWAGGER ? env.SWAGGER === "on" : env.NODE_ENV !== "production" };
}

export const ENV = Symbol("ENV");
