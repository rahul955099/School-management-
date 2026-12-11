// npm run platform:create-admin -- --email ops@example.com --name "Full Name"
// Bootstraps a Platform Super Admin as an INVITED account and prints a one-time invitation token
// (valid 72 hours). The person sets their own password with POST /api/v1/platform/auth/invitations/accept
// and must enrol an authenticator app (TOTP) at first sign-in. No password is ever printed or stored here.
import Redis from "ioredis";
import { parseArgs } from "node:util";
import { createDb } from "../database/clients";
import { randomToken, sha256Hex } from "../security/crypto";

async function main() {
  try {
    process.loadEnvFile(".env");
  } catch {
    /* environment provided by the platform */
  }
  const { values } = parseArgs({ options: { email: { type: "string" }, name: { type: "string" } } });
  if (!values.email || !values.name) throw new Error('Usage: --email <address> --name "<full name>"');
  const db = createDb(process.env.DATABASE_PLATFORM_URL!, "acharya-cli");
  const redis = new Redis(process.env.REDIS_URL!);
  try {
    const token = randomToken(32);
    const staff = await db.$transaction(async (tx) => {
      const created = await tx.platformStaff.create({ data: { email: values.email!, fullName: values.name!, role: "super_admin", status: "invited" } });
      await tx.auditEvent.create({
        data: { realm: "platform", actorType: "system", actorLabel: "CLI bootstrap", action: "platform.staff.invited", targetType: "platform_staff", targetId: created.id, outcome: "success", reason: "platform:create-admin" },
      });
      return created;
    });
    await redis.set(`pinvite:${sha256Hex(token)}`, staff.id, "EX", 72 * 3600);
    console.log(`Invited ${staff.email} as Platform Super Admin.`);
    console.log(`One-time invitation token (72 h, shown once): ${token}`);
  } finally {
    await db.$disconnect();
    redis.disconnect();
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
