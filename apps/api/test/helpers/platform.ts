import { createHash, randomBytes } from "node:crypto";
import Redis from "ioredis";
import { generateSync } from "otplib";
import { Client, type Harness, PASSWORD, PLATFORM_ORIGIN } from "./http";
import { connect } from "./pg";

/** Same effect as `npm run platform:create-admin`: an invited super admin and a one-time token in Redis. */
export async function bootstrapAdmin(email: string, name = "Root Admin") {
  const db = await connect("platform");
  const redis = new Redis(process.env.TEST_REDIS_URL!);
  try {
    const id = (await db.query(`INSERT INTO platform_staff (email, full_name, role, status) VALUES ($1, $2, 'super_admin', 'invited') RETURNING id`, [email, name])).rows[0].id as string;
    const token = randomBytes(32).toString("base64url");
    await redis.set(`pinvite:${createHash("sha256").update(token).digest("hex")}`, id, "EX", 3600);
    return { id, token };
  } finally {
    await db.end();
    redis.disconnect();
  }
}

/** A Platform Super Admin who has set a password and enrolled TOTP; returns the signed-in client. */
export async function platformAdmin(h: Harness): Promise<Client> {
  const email = `admin-${randomBytes(4).toString("hex")}@example.test`;
  const { token } = await bootstrapAdmin(email);
  const c = new Client(h.server, PLATFORM_ORIGIN);
  if ((await c.post("/platform/auth/invitations/accept", { token, newPassword: PASSWORD })).status !== 204) throw new Error("accept failed");
  const login = await c.post("/platform/auth/login", { email, password: PASSWORD });
  const code = generateSync({ secret: login.body.secret, epoch: Math.floor(Date.now() / 30_000) * 30 });
  const e = await c.post("/platform/auth/totp/enroll", { code });
  if (e.status !== 200) throw new Error(`enrol failed: ${JSON.stringify(e.body)}`);
  return c;
}
