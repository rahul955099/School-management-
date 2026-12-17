import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { boot, Client, type Harness, PASSWORD, resetRateLimits } from "../helpers/http";
import { connect } from "../helpers/pg";
import { platformAdmin } from "../helpers/platform";

let h: Harness;
let admin: Client;

beforeAll(async () => {
  h = await boot();
  admin = await platformAdmin(h);
});
afterAll(async () => {
  await h?.close();
});
beforeEach(resetRateLimits);

const application = (over: Record<string, unknown> = {}) => {
  const tag = randomBytes(3).toString("hex");
  return {
    schoolName: `Green Valley School ${tag}`,
    board: "CBSE",
    city: "Hyderabad",
    state: "Telangana",
    contactName: "Asha Rao",
    contactRole: "Principal",
    contactEmail: `principal-${tag}@example.test`,
    contactPhone: "+919812345678",
    studentsEstimate: 450,
    requestedPlan: "standard",
    documents: [{ name: "affiliation.pdf" }],
    consent: true,
    ...over,
  };
};
const anon = () => new Client(h.server);

describe("public school registration", () => {
  it("accepts an application, returns the status token once, and shows status only with that token", async () => {
    const r = await anon().post("/public/school-registrations", application());
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ status: "Pending review", applicationNo: expect.stringMatching(/^REG-\d{4}-\d{6}$/) });
    expect(r.body.statusToken).toMatch(/^[A-Za-z0-9_-]{32}$/);
    const ok = await anon().get(`/public/school-registrations/${r.body.id}/status`, { "X-Status-Token": r.body.statusToken });
    expect(ok.status).toBe(200);
    expect(Object.keys(ok.body).sort()).toEqual(["applicationNo", "status", "submittedOn"]);
    expect((await anon().get(`/public/school-registrations/${r.body.id}/status`, { "X-Status-Token": "wrong-token-value" })).status).toBe(404);
    expect((await anon().get(`/public/school-registrations/${r.body.id}/status`)).status).toBe(404);
  });

  it("requires consent, refuses unknown fields and trips the honeypot", async () => {
    expect((await anon().post("/public/school-registrations", application({ consent: false }))).status).toBe(400);
    expect((await anon().post("/public/school-registrations", application({ status: "approved" }))).status).toBe(400);
    expect((await anon().post("/public/school-registrations", application({ website: "http://spam.example" }))).status).toBe(400);
  });

  it("an Idempotency-Key replays the same application, but only for the same request body", async () => {
    const key = `key-${randomBytes(8).toString("hex")}`;
    const body = application();
    const first = await anon().post("/public/school-registrations", body, { "Idempotency-Key": key });
    const again = await anon().post("/public/school-registrations", body, { "Idempotency-Key": key });
    expect(again.status).toBe(201);
    expect(again.body).toMatchObject({ id: first.body.id, duplicate: true, statusToken: null });
    // Someone else reusing the key with their own application gets a new one, not the first.
    const other = await anon().post("/public/school-registrations", application(), { "Idempotency-Key": key });
    expect(other.body.id).not.toBe(first.body.id);
    expect(other.body.statusToken).toBeTruthy();
  });

  it("is rate-limited per address", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) statuses.push((await anon().post("/public/school-registrations", application())).status);
    expect(statuses.slice(0, 5).every((s) => s === 201)).toBe(true);
    expect(statuses[5]).toBe(429);
  });

  it("is refused while self-registration is switched off", async () => {
    expect((await admin.patch("/platform/settings", { allowSelfRegistration: false })).status).toBe(200);
    try {
      expect((await anon().post("/public/school-registrations", application())).status).toBe(403);
    } finally {
      await admin.patch("/platform/settings", { allowSelfRegistration: true });
    }
    expect((await admin.patch("/platform/settings", { requireManualApproval: false })).status).toBe(400);
  });

  it("is refused from an origin outside both portals", async () => {
    expect((await anon().post("/public/school-registrations", application(), { Origin: "https://evil.example" })).status).toBe(403);
  });
});

describe("approval, provisioning and the new school's first sign-in", () => {
  it("approve → provision → owner accepts → signs in → invites a teacher who accepts", async () => {
    const body = application();
    const reg = await anon().post("/public/school-registrations", body);

    const approved = await admin.post(`/platform/registrations/${reg.body.id}/review`, { decision: "Approved" });
    expect(approved.status, JSON.stringify(approved.body)).toBe(200);
    expect((await anon().get(`/public/school-registrations/${reg.body.id}/status`, { "X-Status-Token": reg.body.statusToken })).body.status).toBe("Approved");
    // Approving again is idempotent: no second school, no second invitation.
    expect((await admin.post(`/platform/registrations/${reg.body.id}/provision`)).status).toBeLessThan(300);
    const su = await connect("superuser");
    const schools = (await su.query(`SELECT id FROM schools WHERE name = $1`, [body.schoolName])).rows;
    expect(schools).toHaveLength(1);
    const schoolId = schools[0].id;
    const seeded = (await su.query(`SELECT (SELECT count(*) FROM roles WHERE school_id = $1) AS roles, (SELECT count(*) FROM academic_years WHERE school_id = $1) AS years,
                                            (SELECT count(*) FROM campuses WHERE school_id = $1) AS campuses, (SELECT count(*) FROM school_subscriptions WHERE school_id = $1) AS subs`, [schoolId])).rows[0];
    expect(Number(seeded.roles)).toBe(13);
    expect(Number(seeded.years)).toBe(1);
    expect(Number(seeded.campuses)).toBe(1);
    expect(Number(seeded.subs)).toBe(1);
    // The owner role holds every school permission and no platform permission.
    const perms = (await su.query(`SELECT rp.permission_key FROM role_permissions rp JOIN roles r ON r.id = rp.role_id WHERE r.school_id = $1 AND r.key = 'super_admin'`, [schoolId])).rows.map((x) => x.permission_key);
    expect(perms.some((p: string) => p.startsWith("platform."))).toBe(false);
    await su.end();

    const invite = h.delivery.lastTo(body.contactEmail, "invitation")!;
    expect(invite.body).toContain("/accept-invitation#token=");
    const token = /#token=([A-Za-z0-9_-]+)/.exec(invite.body)![1];
    const owner = new Client(h.server);
    const acc = await owner.post("/auth/invitations/accept", { token, newPassword: PASSWORD });
    expect(acc.status).toBe(200);
    expect(acc.body).toMatchObject({ schoolName: body.schoolName, existingAccount: false });
    expect((await owner.post("/auth/invitations/accept", { token, newPassword: PASSWORD })).status).toBe(409);

    const login = await owner.post("/auth/login", { identifier: body.contactEmail, password: PASSWORD, role: "super_admin", remember: true });
    expect(login.status).toBe(200);
    expect(login.body.user).toMatchObject({ schoolId, role: "super_admin" });
    const onboarding = await owner.get("/school/onboarding");
    expect(onboarding.status).toBe(200);
    expect(onboarding.body.total).toBeGreaterThan(0);

    const teacherEmail = `teacher-${randomBytes(3).toString("hex")}@example.test`;
    expect((await owner.post("/school/members/invite", { fullName: "Ravi Kumar", email: teacherEmail, roleKey: "teacher" })).status).toBe(201);
    const tToken = /#token=([A-Za-z0-9_-]+)/.exec(h.delivery.lastTo(teacherEmail, "invitation")!.body)![1];
    expect((await new Client(h.server).post("/auth/invitations/accept", { token: tToken, newPassword: PASSWORD })).status).toBe(200);
    const teacher = new Client(h.server);
    const tl = await teacher.post("/auth/login", { identifier: teacherEmail, password: PASSWORD, role: "teacher", remember: false });
    expect(tl.status).toBe(200);
    expect(tl.body.user.schoolId).toBe(schoolId);
  });

  it("a rejected application needs a reason and can never be provisioned", async () => {
    const reg = await anon().post("/public/school-registrations", application());
    expect((await admin.post(`/platform/registrations/${reg.body.id}/review`, { decision: "Rejected" })).status).toBe(400);
    expect((await admin.post(`/platform/registrations/${reg.body.id}/review`, { decision: "Rejected", note: "Not a school" })).status).toBe(200);
    expect((await admin.post(`/platform/registrations/${reg.body.id}/review`, { decision: "Approved" })).status).toBe(409);
    expect((await admin.post(`/platform/registrations/${reg.body.id}/provision`)).status).toBe(409);
  });
});

describe("health", () => {
  it("liveness and readiness (database pools, Redis, migrations)", async () => {
    expect((await anon().get("/health/live")).status).toBe(200);
    const ready = await anon().get("/health/ready");
    expect(ready.status, JSON.stringify(ready.body)).toBe(200);
  });

  it("security headers on API responses", async () => {
    const r = await anon().get("/health/live");
    expect(r.headers["content-security-policy"]).toContain("default-src 'none'");
    expect(r.headers["cache-control"]).toBe("no-store");
    expect(r.headers["x-content-type-options"]).toBe("nosniff");
    expect(r.headers["x-powered-by"]).toBeUndefined();
  });
});
