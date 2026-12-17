import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { twoSchools, type SchoolFixture } from "../helpers/fixture";
import { boot, Client, emailOf, type Harness, PASSWORD, resetRateLimits, setPassword } from "../helpers/http";
import { connect } from "../helpers/pg";

let h: Harness;
let A: SchoolFixture;
let B: SchoolFixture;

beforeAll(async () => {
  ({ A, B } = await twoSchools());
  for (const u of [A.ownerUserId, A.teacherUserId, B.ownerUserId, B.teacherUserId]) await setPassword(u, PASSWORD);
  h = await boot();
});
afterAll(async () => {
  await h?.close();
});
beforeEach(resetRateLimits);

const login = (c: Client, identifier: string, password: string, role = "teacher") => c.post("/auth/login", { identifier, password, role, remember: false });
const otpFrom = (to: string) => /\b(\d{6})\b/.exec(h.delivery.lastTo(to, "password_reset_otp")?.body ?? "")?.[1];
const auditCount = async (action: string, userId: string) => {
  const su = await connect("superuser");
  try {
    return Number((await su.query(`SELECT count(*) FROM audit_events WHERE action = $1 AND actor_id = $2`, [action, userId])).rows[0].count);
  } finally {
    await su.end();
  }
};

describe("sign-in", () => {
  it("gives the same answer for an unknown account and a wrong password", async () => {
    const c = new Client(h.server);
    const unknown = await login(c, "nobody@example.test", PASSWORD);
    const wrong = await login(c, await emailOf(A.ownerUserId), "Wrong-pass-1!", "super_admin");
    expect(unknown.status).toBe(400);
    expect(wrong.status).toBe(400);
    expect(unknown.body.code).toBe("INVALID_CREDENTIALS");
    expect(wrong.body.message).toBe(unknown.body.message);
    await setPassword(A.ownerUserId, PASSWORD); // reset the failure counter
  });

  it("the role comes from the database: a wrong role is refused and names nothing else", async () => {
    const r = await login(new Client(h.server), await emailOf(A.teacherUserId), PASSWORD, "accountant");
    expect(r.status).toBe(400);
    expect(r.body).toMatchObject({ code: "ROLE_MISMATCH", details: { actualRole: "teacher" } });
  });

  it("locks the account after 5 failures, even for the right password, and audits it", async () => {
    const email = await emailOf(B.teacherUserId);
    const c = new Client(h.server);
    const left: number[] = [];
    for (let i = 0; i < 4; i++) left.push((await login(c, email, "Wrong-pass-1!")).body.details.attemptsLeft);
    expect(left).toEqual([4, 3, 2, 1]);
    const fifth = await login(c, email, "Wrong-pass-1!");
    expect(fifth.status).toBe(423);
    expect(fifth.body.code).toBe("ACCOUNT_LOCKED");
    expect((await login(c, email, PASSWORD)).status).toBe(423);
    expect(await auditCount("auth.lockout", B.teacherUserId)).toBe(1);
    await setPassword(B.teacherUserId, PASSWORD);
    expect((await login(c, email, PASSWORD)).status).toBe(200);
  });

  it("rate-limits repeated attempts on one identifier", async () => {
    const c = new Client(h.server);
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) statuses.push((await login(c, "ratelimit@example.test", "x")).status);
    expect(statuses.slice(0, 10).every((s) => s === 400)).toBe(true);
    expect(statuses[10]).toBe(429);
  });
});

describe("password reset by one-time code", () => {
  it("answers identically whether or not the account exists", async () => {
    const c = new Client(h.server);
    const known = await c.post("/auth/password/forgot", { identifier: await emailOf(A.ownerUserId) });
    const unknown = await c.post("/auth/password/forgot", { identifier: "ghost@example.test" });
    expect(known.status).toBe(200);
    expect(unknown.status).toBe(200);
    expect(Object.keys(known.body).sort()).toEqual(Object.keys(unknown.body).sort());
    expect(h.delivery.lastTo("ghost@example.test")).toBeUndefined();
  });

  it("resets the password, ends existing sessions, and every token is single-use", async () => {
    const email = await emailOf(A.teacherUserId);
    const device = new Client(h.server);
    expect((await login(device, email, PASSWORD)).status).toBe(200);

    const c = new Client(h.server);
    await c.post("/auth/password/forgot", { identifier: email });
    expect((await c.post("/auth/password/forgot", { identifier: email })).status).toBe(429); // 30 s resend gap
    const code = otpFrom(email)!;
    expect(code).toMatch(/^\d{6}$/);
    const wrong = code === "000000" ? "111111" : "000000";
    expect((await c.post("/auth/password/verify-otp", { identifier: email, otp: wrong })).body.code).toBe("INVALID_OTP");
    const v = await c.post("/auth/password/verify-otp", { identifier: email, otp: code });
    expect(v.status).toBe(200);
    expect((await c.post("/auth/password/verify-otp", { identifier: email, otp: code })).body.code).toBe("OTP_EXPIRED");

    const NEW = "Brand-New-Pass-7#";
    expect((await c.post("/auth/password/reset", { resetToken: v.body.resetToken, newPassword: NEW })).status).toBe(204);
    expect((await c.post("/auth/password/reset", { resetToken: v.body.resetToken, newPassword: "Another-Pass-8#" })).body.code).toBe("OTP_EXPIRED");

    expect((await device.get("/auth/session")).status).toBe(401);
    expect((await login(new Client(h.server), email, PASSWORD)).status).toBe(400);
    expect((await login(new Client(h.server), email, NEW)).status).toBe(200);
    await setPassword(A.teacherUserId, PASSWORD);
  });

  it("parallel guesses cannot exceed 5 attempts per code", async () => {
    const email = await emailOf(B.ownerUserId);
    const c = new Client(h.server);
    await c.post("/auth/password/forgot", { identifier: email });
    const code = otpFrom(email)!;
    const guesses = Array.from({ length: 12 }, (_, i) => String((Number(code) + 1 + i) % 1_000_000).padStart(6, "0"));
    const results = await Promise.all(guesses.map((otp) => c.post("/auth/password/verify-otp", { identifier: email, otp })));
    const invalid = results.filter((r) => r.body.code === "INVALID_OTP").length;
    expect(invalid).toBeLessThanOrEqual(5);
    expect(results.every((r) => ["INVALID_OTP", "OTP_EXPIRED"].includes(r.body.code))).toBe(true);
    // The real code is useless now.
    expect((await c.post("/auth/password/verify-otp", { identifier: email, otp: code })).body.code).toBe("OTP_EXPIRED");
  });
});

describe("change password", () => {
  it("needs the current password, refuses reuse, and signs out other devices only", async () => {
    const email = await emailOf(A.ownerUserId);
    const here = new Client(h.server);
    const other = new Client(h.server);
    await login(here, email, PASSWORD, "super_admin");
    await login(other, email, PASSWORD, "super_admin");

    expect((await here.post("/auth/password/change", { currentPassword: "Wrong-pass-1!", newPassword: "Next-Pass-123!" })).body.code).toBe("INVALID_CREDENTIALS");
    expect((await here.post("/auth/password/change", { currentPassword: PASSWORD, newPassword: PASSWORD })).status).toBe(400);
    expect((await here.post("/auth/password/change", { currentPassword: PASSWORD, newPassword: "Next-Pass-123!" })).status).toBe(204);

    expect((await here.get("/auth/session")).status).toBe(200);
    expect((await other.get("/auth/session")).status).toBe(401);
    // The previous password is in the history and cannot come back.
    const back = await here.post("/auth/password/change", { currentPassword: "Next-Pass-123!", newPassword: PASSWORD });
    expect(back.status).toBe(400);
    expect(back.body.code).toBe("VALIDATION");
    await setPassword(A.ownerUserId, PASSWORD);
  });
});
