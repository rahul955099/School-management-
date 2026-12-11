import { randomBytes } from "node:crypto";
import { generateSync } from "otplib";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { twoSchools, type SchoolFixture } from "../helpers/fixture";
import { boot, Client, emailOf, type Harness, PASSWORD, PLATFORM_COOKIE, PLATFORM_ORIGIN, resetRateLimits, SCHOOL_COOKIE, setPassword } from "../helpers/http";
import { connect } from "../helpers/pg";
import { bootstrapAdmin } from "../helpers/platform";

let h: Harness;
let A: SchoolFixture;
let B: SchoolFixture;
const tag = randomBytes(3).toString("hex");
const X = `root-${tag}@example.test`; // first Platform Super Admin (bootstrapped like the CLI does)
const Y = `second-${tag}@example.test`; // second super admin
const Z = `support-${tag}@example.test`; // support agent
const secrets = new Map<string, string>();
const lastStep = new Map<string, number>();
let root: Client; // X, signed in for the rest of the file

beforeAll(async () => {
  ({ A, B } = await twoSchools());
  await setPassword(B.teacherUserId, PASSWORD);
  h = await boot();
});
afterAll(async () => {
  await h?.close();
});
beforeEach(resetRateLimits);

/** The next TOTP code this account has not used yet (server accepts previous/current/next step, once each). */
function nextCode(email: string) {
  const now = Math.floor(Date.now() / 30_000);
  const step = Math.max(now, (lastStep.get(email) ?? -Infinity) + 1);
  if (step > now + 1) throw new Error("test used more than two TOTP steps in one window");
  lastStep.set(email, step);
  return generateSync({ secret: secrets.get(email)!, epoch: step * 30 });
}

const platformClient = () => new Client(h.server, PLATFORM_ORIGIN);

async function enrol(email: string, password: string) {
  const c = platformClient();
  const l = await c.post("/platform/auth/login", { email, password });
  expect(l.status, JSON.stringify(l.body)).toBe(200);
  expect(l.body.step).toBe("enroll");
  secrets.set(email, l.body.secret);
  const e = await c.post("/platform/auth/totp/enroll", { code: nextCode(email) });
  expect(e.status, JSON.stringify(e.body)).toBe(200);
  return { c, recoveryCodes: e.body.recoveryCodes as string[], otpauthUrl: l.body.otpauthUrl as string };
}

async function acceptInvite(email: string) {
  const token = /token: (\S+)/.exec(h.delivery.lastTo(email, "platform_invitation")!.body)![1];
  expect((await platformClient().post("/platform/auth/invitations/accept", { token, newPassword: PASSWORD })).status).toBe(204);
}

describe("platform sign-in with mandatory TOTP", () => {
  it("bootstrap invitation: set a password once, then the token is dead", async () => {
    const { token } = await bootstrapAdmin(X);
    const c = platformClient();
    expect((await c.post("/platform/auth/invitations/accept", { token, newPassword: PASSWORD })).status).toBe(204);
    expect((await c.post("/platform/auth/invitations/accept", { token, newPassword: PASSWORD })).status).toBe(404);
  });

  it("first sign-in must enrol an authenticator; nothing is reachable before that", async () => {
    const c = platformClient();
    const l = await c.post("/platform/auth/login", { email: X, password: PASSWORD });
    expect(l.body.step).toBe("enroll");
    expect(l.body.otpauthUrl).toMatch(/^otpauth:\/\/totp\//);
    expect(c.jar.has(PLATFORM_COOKIE)).toBe(true);
    expect(c.jar.has(SCHOOL_COOKIE)).toBe(false);
    expect((await c.get("/platform/overview")).status).toBe(401);
    expect((await c.get("/platform/auth/session")).status).toBe(401);
    expect((await c.post("/platform/auth/totp", { code: "123456" })).status).toBe(401); // wrong stage
    secrets.set(X, l.body.secret);
    expect((await c.post("/platform/auth/totp/enroll", { code: "000000" })).body.code).toBe("INVALID_OTP");
    const before = c.jar.get(PLATFORM_COOKIE);
    const e = await c.post("/platform/auth/totp/enroll", { code: nextCode(X) });
    expect(e.status).toBe(200);
    expect(e.body.recoveryCodes).toHaveLength(10);
    expect(new Set(e.body.recoveryCodes).size).toBe(10);
    expect(c.jar.get(PLATFORM_COOKIE)).not.toBe(before); // rotated on privilege change
    expect((await c.get("/platform/overview")).status).toBe(200);
    // The secret is stored encrypted, never in clear.
    const su = await connect("superuser");
    const row = (await su.query(`SELECT totp_secret_enc FROM platform_staff WHERE email = $1`, [X])).rows[0];
    await su.end();
    expect(Buffer.from(row.totp_secret_enc).toString("latin1")).not.toContain(l.body.secret);
    secrets.set(`${X}:recovery`, JSON.stringify(e.body.recoveryCodes));
  });

  it("an authenticator code works once: a replayed code is refused", async () => {
    const c = platformClient();
    expect((await c.post("/platform/auth/login", { email: X, password: PASSWORD })).body.step).toBe("totp");
    expect((await c.get("/platform/overview")).status).toBe(401); // mfa_pending grants nothing
    const used = generateSync({ secret: secrets.get(X)!, epoch: lastStep.get(X)! * 30 });
    expect((await c.post("/platform/auth/totp", { code: used })).body.code).toBe("INVALID_OTP");
    const ok = await c.post("/platform/auth/totp", { code: nextCode(X) });
    expect(ok.status).toBe(200);
    expect(ok.body.user.role).toBe("platform_super_admin");
  });

  it("a recovery code works exactly once", async () => {
    const [code] = JSON.parse(secrets.get(`${X}:recovery`)!) as string[];
    const c = platformClient();
    await c.post("/platform/auth/login", { email: X, password: PASSWORD });
    const r = await c.post("/platform/auth/totp", { recoveryCode: code.toLowerCase() });
    expect(r.status).toBe(200);
    expect(r.body.recoveryCodesRemaining).toBe(9);
    root = c;
    const again = platformClient();
    await again.post("/platform/auth/login", { email: X, password: PASSWORD });
    expect((await again.post("/platform/auth/totp", { recoveryCode: code })).body.code).toBe("INVALID_OTP");
  });

  it("a platform session is useless on school routes and vice versa", async () => {
    expect((await root.get("/school/profile")).status).toBe(401);
    expect((await root.get("/auth/session")).status).toBe(401);
    // Unsafe platform requests from the school portal's origin are refused.
    expect((await root.post("/platform/auth/logout", {}, { Origin: "http://localhost:5173" })).status).toBe(403);
  });
});

describe("platform team, roles and two-person TOTP reset", () => {
  it("invites a second super admin and a support agent (tokens are delivered, never returned)", async () => {
    const y = await root.post("/platform/users/invite", { email: Y, fullName: "Second Admin", role: "super_admin" });
    expect(y.status).toBe(201);
    expect(JSON.stringify(y.body)).not.toMatch(/token/i);
    await root.post("/platform/users/invite", { email: Z, fullName: "Support Agent", role: "support" });
    await acceptInvite(Y);
    await acceptInvite(Z);
    await enrol(Y, PASSWORD);
  });

  it("a support agent only reaches support routes", async () => {
    const { c } = await enrol(Z, PASSWORD);
    expect((await c.get("/platform/support/tickets")).status).toBe(200);
    expect((await c.get("/platform/schools")).status).toBe(200);
    for (const path of ["/platform/users", "/platform/audit-logs", "/platform/settings", "/platform/registrations", "/platform/analytics"]) {
      expect((await c.get(path)).status, path).toBe(403);
    }
    const zId = (await root.get("/platform/users")).body.find((u: { email: string }) => u.email === Z).id;
    expect((await c.post(`/platform/users/${zId}/reset-2fa`, { reason: "Trying to reset myself" })).status).toBe(403);
  });

  it("nobody can reset their own second factor", async () => {
    const xId = (await root.get("/platform/users")).body.find((u: { email: string }) => u.email === X).id;
    expect((await root.post(`/platform/users/${xId}/reset-2fa`, { reason: "Lost my phone and codes" })).status).toBe(403);
  });

  it("another super admin resets a lost authenticator: sessions end, recovery codes go, re-enrolment is forced", async () => {
    const y = platformClient();
    await y.post("/platform/auth/login", { email: Y, password: PASSWORD });
    expect((await y.post("/platform/auth/totp", { code: nextCode(Y) })).status).toBe(200);
    const yId = (await root.get("/platform/users")).body.find((u: { email: string }) => u.email === Y).id;
    expect((await root.post(`/platform/users/${yId}/reset-2fa`, { reason: "short" })).status).toBe(400);
    expect((await root.post(`/platform/users/${yId}/reset-2fa`, { reason: "Lost phone and recovery codes, identity verified by call" })).status).toBe(204);
    expect((await y.get("/platform/auth/session")).status).toBe(401);
    const again = await platformClient().post("/platform/auth/login", { email: Y, password: PASSWORD });
    expect(again.body.step).toBe("enroll");
    const su = await connect("superuser");
    expect(Number((await su.query(`SELECT count(*) FROM platform_recovery_codes WHERE staff_id = $1`, [yId])).rows[0].count)).toBe(0);
    expect(Number((await su.query(`SELECT count(*) FROM audit_events WHERE action = 'platform.staff.totp_reset' AND target_id = $1`, [yId])).rows[0].count)).toBe(1);
    await su.end();
  });

  it("disabling a team member ends their sessions", async () => {
    const z = platformClient();
    await z.post("/platform/auth/login", { email: Z, password: PASSWORD });
    expect((await z.post("/platform/auth/totp", { code: nextCode(Z) })).status).toBe(200);
    const zId = (await root.get("/platform/users")).body.find((u: { email: string }) => u.email === Z).id;
    expect((await root.patch(`/platform/users/${zId}`, { status: "disabled" })).status).toBe(200);
    expect((await z.get("/platform/support/tickets")).status).toBe(401);
    expect((await platformClient().post("/platform/auth/login", { email: Z, password: PASSWORD })).body.code).toBe("ACCOUNT_DISABLED");
  });
});

describe("platform administration", () => {
  it("school details carry counts only, never people", async () => {
    const r = await root.get(`/platform/schools/${A.schoolId}`);
    expect(r.status).toBe(200);
    const text = JSON.stringify(r.body);
    for (const userId of [A.ownerUserId, A.teacherUserId]) expect(text).not.toContain(userId);
    expect(text).not.toContain(await emailOf(A.teacherUserId));
    const overview = JSON.stringify((await root.get("/platform/overview")).body);
    expect(overview).not.toContain(A.teacherUserId);
  });

  it("deactivating a school ends its users' sessions at once", async () => {
    const teacher = new Client(h.server);
    expect((await teacher.post("/auth/login", { identifier: await emailOf(B.teacherUserId), password: PASSWORD, role: "teacher", remember: false })).status).toBe(200);
    expect((await root.post(`/platform/schools/${B.schoolId}/status`, { status: "Inactive", reason: "Test deactivation" })).status).toBe(200);
    expect((await teacher.get("/auth/session")).status).toBe(401);
    const again = await new Client(h.server).post("/auth/login", { identifier: await emailOf(B.teacherUserId), password: PASSWORD, role: "teacher", remember: false });
    expect(again.status).toBe(403);
    expect(again.body.code).toBe("ACCOUNT_DISABLED");
    expect((await root.post(`/platform/schools/${B.schoolId}/status`, { status: "Active", reason: "Test reactivation" })).status).toBe(200);
  });

  it("verifies the audit chains and records platform actions in them", async () => {
    const r = await root.get("/platform/audit-logs/integrity");
    expect(r.status).toBe(200);
    expect(JSON.stringify(r.body)).not.toContain('"valid":false');
    const logs = await root.get("/platform/audit-logs");
    expect(JSON.stringify(logs.body)).toContain("school.status_changed");
  });
});
