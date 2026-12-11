import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { twoSchools, type SchoolFixture } from "../helpers/fixture";
import { boot, Client, emailOf, type Harness, PASSWORD, resetRateLimits, setPassword } from "../helpers/http";
import { connect, inTenant } from "../helpers/pg";

let h: Harness;
let A: SchoolFixture;
let B: SchoolFixture;
let owner: Client;
let adminRoleId: string;

beforeAll(async () => {
  ({ A, B } = await twoSchools());
  for (const u of [A.ownerUserId, A.teacherUserId, B.ownerUserId]) await setPassword(u, PASSWORD);
  // School A's teacher is also a (non-owner) school administrator.
  const app = await connect("app");
  adminRoleId = await inTenant(
    app,
    A.schoolId,
    async () => {
      const id = (await app.query(`INSERT INTO roles (school_id, key, name, is_system) VALUES ($1, 'school_admin', 'Admin', true) RETURNING id`, [A.schoolId])).rows[0].id;
      await app.query(`INSERT INTO role_permissions (school_id, role_id, permission_key) VALUES ($1, $2, 'users.manage'), ($1, $2, 'permissions.manage'), ($1, $2, 'admin.dashboard')`, [A.schoolId, id]);
      await app.query(`INSERT INTO membership_roles (school_id, membership_id, role_id) VALUES ($1, $2, $3)`, [A.schoolId, A.teacherMembershipId, id]);
      return id as string;
    },
    null,
    true,
  );
  await app.end();
  h = await boot();
});
afterAll(async () => {
  await h?.close();
});
beforeEach(async () => {
  await resetRateLimits();
  owner = await login(A.ownerUserId, "super_admin");
});

async function login(userId: string, role: string) {
  const c = new Client(h.server);
  const r = await c.post("/auth/login", { identifier: await emailOf(userId), password: PASSWORD, role, remember: false });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return c;
}

describe("cross-tenant access over HTTP", () => {
  it("every response is scoped to the session's school", async () => {
    const p = await owner.get("/school/profile");
    expect(p.status).toBe(200);
    expect(p.body.school.id).toBe(A.schoolId);
    const members = await owner.get("/school/members");
    expect(members.body.items.map((m: { userId: string }) => m.userId).sort()).toEqual([A.ownerUserId, A.teacherUserId].sort());
    const roles = await owner.get("/school/roles");
    expect(roles.body.map((r: { id: string }) => r.id)).not.toContain(B.ownerRoleId);
  });

  it("another school's ids behave as if they do not exist (404)", async () => {
    expect((await owner.patch(`/school/members/${B.teacherMembershipId}/status`, { status: "suspended" })).status).toBe(404);
    expect((await owner.put(`/school/members/${B.teacherMembershipId}/roles`, { roleKeys: ["teacher"] })).status).toBe(404);
    expect((await owner.put(`/school/roles/${B.teacherRoleId}/permissions`, { permissions: ["ai.use"] })).status).toBe(404);
    // Unchanged in school B.
    const su = await connect("superuser");
    expect((await su.query(`SELECT status FROM school_memberships WHERE id = $1`, [B.teacherMembershipId])).rows[0].status).toBe("active");
    await su.end();
  });

  it("refuses a school id smuggled in the body or the query, and ignores one in a header", async () => {
    const r = await owner.patch("/school/profile", { address: "x", schoolId: B.schoolId });
    expect(r.status).toBe(400);
    expect(r.body.code).toBe("VALIDATION");
    expect((await owner.get(`/school/members?schoolId=${B.schoolId}`)).status).toBe(400);
    expect((await owner.get("/school/profile", { "X-School-Id": B.schoolId })).body.school.id).toBe(A.schoolId);
    expect((await owner.post("/school/campuses", { name: "Annex", city: "Pune", schoolId: B.schoolId })).status).toBe(400);
  });

  it("returns the standard error body with a request id", async () => {
    const r = await owner.patch(`/school/members/${B.teacherMembershipId}/status`, { status: "suspended" });
    expect(r.body).toMatchObject({ code: "NOT_FOUND", message: expect.any(String), requestId: expect.any(String) });
    expect(r.headers["x-request-id"]).toBe(r.body.requestId);
  });
});

describe("privilege escalation inside a school", () => {
  it("a teacher without user management is refused", async () => {
    const t = await login(A.teacherUserId, "teacher");
    expect((await t.get("/school/members")).status).toBe(403);
    expect((await t.patch(`/school/members/${A.ownerMembershipId}/status`, { status: "suspended" })).status).toBe(403);
  });

  it("nobody can change their own roles or status", async () => {
    expect((await owner.put(`/school/members/${A.ownerMembershipId}/roles`, { roleKeys: ["teacher"] })).status).toBe(403);
    expect((await owner.patch(`/school/members/${A.ownerMembershipId}/status`, { status: "suspended" })).status).toBe(403);
  });

  it("a non-owner administrator cannot touch the School Owner or hand out permission management", async () => {
    const admin = await login(A.teacherUserId, "school_admin");
    expect((await admin.patch(`/school/members/${A.ownerMembershipId}/status`, { status: "suspended" })).status).toBe(403);
    expect((await admin.put(`/school/members/${A.ownerMembershipId}/roles`, { roleKeys: ["teacher"] })).status).toBe(403);
    expect((await admin.put(`/school/roles/${A.teacherRoleId}/permissions`, { permissions: ["permissions.manage"] })).status).toBe(403);
    expect((await admin.put(`/school/roles/${A.ownerRoleId}/permissions`, { permissions: ["ai.use"] })).status).toBe(403);
  });

  it("platform permissions can never be granted to a school role", async () => {
    const r = await owner.put(`/school/roles/${A.teacherRoleId}/permissions`, { permissions: ["platform.schools"] });
    expect(r.status).toBe(400);
    expect((await owner.get("/school/permissions")).body.map((p: { key: string }) => p.key).some((k: string) => k.startsWith("platform."))).toBe(false);
  });

  it("the School Owner role's permissions are fixed", async () => {
    expect((await owner.put(`/school/roles/${A.ownerRoleId}/permissions`, { permissions: ["ai.use"] })).status).toBe(403);
  });

  it("a role change takes effect on the member's very next request", async () => {
    const admin = await login(A.teacherUserId, "school_admin");
    expect((await admin.get("/school/members")).status).toBe(200);
    expect((await owner.put(`/school/roles/${adminRoleId}/permissions`, { permissions: ["admin.dashboard"] })).status).toBe(200);
    expect((await admin.get("/school/members")).status).toBe(403);
    await owner.put(`/school/roles/${adminRoleId}/permissions`, { permissions: ["users.manage", "permissions.manage", "admin.dashboard"] });
  });
});
