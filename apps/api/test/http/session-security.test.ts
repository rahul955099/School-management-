import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { twoSchools, type SchoolFixture } from "../helpers/fixture";
import { addMembership, boot, Client, emailOf, type Harness, PASSWORD, PLATFORM_COOKIE, resetRateLimits, SCHOOL_COOKIE, setPassword } from "../helpers/http";
import { connect } from "../helpers/pg";

let h: Harness;
let A: SchoolFixture;
let B: SchoolFixture;
let ownerEmail: string;
let teacherEmail: string;

beforeAll(async () => {
  ({ A, B } = await twoSchools());
  await setPassword(A.ownerUserId, PASSWORD);
  await setPassword(A.teacherUserId, PASSWORD);
  ownerEmail = await emailOf(A.ownerUserId);
  teacherEmail = await emailOf(A.teacherUserId);
  h = await boot();
});
afterAll(async () => {
  await h?.close();
});
beforeEach(resetRateLimits);

const client = () => new Client(h.server);
async function signedIn(email = ownerEmail, role = "super_admin") {
  const c = client();
  const r = await c.post("/auth/login", { identifier: email, password: PASSWORD, role, remember: false });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return c;
}

describe("session cookies", () => {
  it("are host-only, HttpOnly, Secure and SameSite, with a separate readable CSRF cookie", async () => {
    const c = client();
    const r = await c.post("/auth/login", { identifier: ownerEmail, password: PASSWORD, role: "super_admin", remember: false });
    const cookies = (r.headers["set-cookie"] as unknown as string[]).map((x) => x.toLowerCase());
    const sid = cookies.find((x) => x.startsWith(SCHOOL_COOKIE.toLowerCase()))!;
    expect(sid).toContain("path=/");
    expect(sid).toContain("httponly");
    expect(sid).toContain("secure");
    expect(sid).toContain("samesite=lax");
    expect(sid).not.toContain("domain=");
    expect(sid).not.toContain("max-age"); // not "remember me": a browser-session cookie
    const xsrf = cookies.find((x) => x.startsWith("xsrf-token="))!;
    expect(xsrf).not.toContain("httponly");
    expect(xsrf).toContain("samesite=strict");
    // The response body never carries the session id itself.
    expect(JSON.stringify(r.body)).not.toContain(c.jar.get(SCHOOL_COOKIE)!);
  });
});

describe("session fixation", () => {
  it("ignores a session id planted by an attacker and issues a fresh one", async () => {
    const planted = randomBytes(32).toString("base64url");
    const c = client();
    c.jar.set(SCHOOL_COOKIE, planted);
    expect((await c.get("/auth/session")).status).toBe(401);
    c.jar.set(SCHOOL_COOKIE, planted);
    const r = await c.post("/auth/login", { identifier: ownerEmail, password: PASSWORD, role: "super_admin", remember: false });
    expect(r.status).toBe(200);
    expect(c.jar.get(SCHOOL_COOKIE)).not.toBe(planted);
    const attacker = client();
    attacker.jar.set(SCHOOL_COOKIE, planted);
    expect((await attacker.get("/auth/session")).status).toBe(401);
  });

  it("signing in again while signed in destroys the previous session", async () => {
    const c = await signedIn();
    const first = c.jar.get(SCHOOL_COOKIE)!;
    const r = await c.post("/auth/login", { identifier: ownerEmail, password: PASSWORD, role: "super_admin", remember: false });
    expect(r.status).toBe(200);
    expect(c.jar.get(SCHOOL_COOKIE)).not.toBe(first);
    const old = client();
    old.jar.set(SCHOOL_COOKIE, first);
    expect((await old.get("/auth/session")).status).toBe(401);
  });

  it("logout ends the session on the server, not just in the browser", async () => {
    const c = await signedIn();
    const sid = c.jar.get(SCHOOL_COOKIE)!;
    const xsrf = c.jar.get("XSRF-TOKEN")!;
    expect((await c.post("/auth/logout")).status).toBe(204);
    const replay = client();
    replay.jar.set(SCHOOL_COOKIE, sid);
    replay.jar.set("XSRF-TOKEN", xsrf);
    expect((await replay.get("/auth/session")).status).toBe(401);
  });

  it("logout-all ends every session of the account", async () => {
    const one = await signedIn();
    const two = await signedIn();
    expect((await one.post("/auth/logout-all")).status).toBe(204);
    expect((await two.get("/auth/session")).status).toBe(401);
  });
});

describe("CSRF and origin checks", () => {
  it("refuses a state-changing request without the CSRF token", async () => {
    const c = await signedIn();
    const r = await c.post("/auth/logout", {}, { "X-CSRF-Token": undefined });
    expect(r.status).toBe(403);
    expect(r.body.code).toBe("FORBIDDEN");
    expect((await c.get("/auth/session")).status).toBe(200); // still signed in
  });

  it("refuses a wrong token and a token belonging to another session", async () => {
    const victim = await signedIn();
    const other = await signedIn(teacherEmail, "teacher");
    expect((await victim.post("/auth/logout", {}, { "X-CSRF-Token": "x".repeat(43) })).status).toBe(403);
    expect((await victim.post("/auth/logout", {}, { "X-CSRF-Token": other.jar.get("XSRF-TOKEN") })).status).toBe(403);
    expect((await victim.get("/auth/session")).status).toBe(200);
  });

  it("the CSRF token rotates with the session", async () => {
    const c = await signedIn();
    const before = c.jar.get("XSRF-TOKEN");
    await c.post("/auth/login", { identifier: ownerEmail, password: PASSWORD, role: "super_admin", remember: false });
    expect(c.jar.get("XSRF-TOKEN")).not.toBe(before);
    expect((await c.post("/auth/logout", {}, { "X-CSRF-Token": before })).status).toBe(403);
  });

  it("refuses requests from an origin outside the portal's allow-list, even with a valid token", async () => {
    const c = await signedIn();
    expect((await c.post("/auth/logout", {}, { Origin: "https://evil.example" })).status).toBe(403);
    // The platform console's origin is not allowed on school routes either.
    expect((await c.post("/auth/logout", {}, { Origin: "http://localhost:5174" })).status).toBe(403);
    expect((await c.get("/auth/session")).status).toBe(200);
  });

  it("refuses a cross-origin sign-in attempt (login CSRF)", async () => {
    const c = client();
    const r = await c.post("/auth/login", { identifier: ownerEmail, password: PASSWORD, role: "super_admin", remember: false }, { Origin: "https://evil.example" });
    expect(r.status).toBe(403);
    expect(c.jar.has(SCHOOL_COOKIE)).toBe(false);
  });
});

describe("realm separation", () => {
  it("a school session is not a platform session, whatever cookie name it is sent under", async () => {
    const c = await signedIn();
    const p = new Client(h.server, "http://localhost:5174");
    p.jar.set(PLATFORM_COOKIE, c.jar.get(SCHOOL_COOKIE)!);
    p.jar.set("XSRF-TOKEN", c.jar.get("XSRF-TOKEN")!);
    expect((await p.get("/platform/auth/session")).status).toBe(401);
    expect((await p.get("/platform/overview")).status).toBe(401);
    expect((await c.get("/platform/overview")).status).toBe(401);
  });

  it("the platform role cannot sign in through the school portal", async () => {
    const c = client();
    const r = await c.post("/auth/login", { identifier: ownerEmail, password: PASSWORD, role: "platform_super_admin", remember: false });
    expect(r.status).toBe(400);
    expect(r.body.code).toBe("ROLE_MISMATCH");
    expect(c.jar.has(SCHOOL_COOKIE)).toBe(false);
  });
});

describe("school picker", () => {
  let multiEmail: string;
  let C: SchoolFixture;
  beforeAll(async () => {
    // School A's teacher also teaches at school B; school C is unrelated.
    multiEmail = teacherEmail;
    await addMembership(B.schoolId, A.teacherUserId, B.teacherRoleId);
    ({ A: C } = await twoSchools());
  });

  it("asks for a school when the account can use more than one, and grants nothing until chosen", async () => {
    const c = client();
    const r = await c.post("/auth/login", { identifier: multiEmail, password: PASSWORD, role: "teacher", remember: false });
    expect(r.status).toBe(200);
    expect(r.body.requiresSchoolSelection).toBe(true);
    expect(r.body.schools.map((s: { id: string }) => s.id).sort()).toEqual([A.schoolId, B.schoolId].sort());
    expect(r.body.user.schoolId).toBe("");
    const session = await c.get("/auth/session");
    expect(session.status).toBe(200);
    expect(session.body.requiresSchoolSelection).toBe(true);
    // Active-only routes refuse a session that has not chosen a school.
    expect((await c.get("/school/profile")).status).toBe(401);
  });

  it("selecting and switching schools rotates the session and scopes every response to the chosen school", async () => {
    const c = client();
    await c.post("/auth/login", { identifier: multiEmail, password: PASSWORD, role: "teacher", remember: false });
    const pending = c.jar.get(SCHOOL_COOKIE)!;

    const a = await c.post("/auth/session/school", { schoolId: A.schoolId });
    expect(a.status).toBe(200);
    expect(a.body.user.schoolId).toBe(A.schoolId);
    const inA = c.jar.get(SCHOOL_COOKIE)!;
    expect(inA).not.toBe(pending);
    const listA = await c.get("/auth/session/schools");
    expect(listA.body.find((s: { current: boolean }) => s.current).id).toBe(A.schoolId);

    const b = await c.post("/auth/session/school", { schoolId: B.schoolId });
    expect(b.status).toBe(200);
    expect(b.body.user.schoolId).toBe(B.schoolId);
    const inB = c.jar.get(SCHOOL_COOKIE)!;
    expect(inB).not.toBe(inA);
    expect((await c.get("/auth/session")).body.user.schoolId).toBe(B.schoolId);

    // Every earlier id is dead.
    for (const old of [pending, inA]) {
      const o = client();
      o.jar.set(SCHOOL_COOKIE, old);
      expect((await o.get("/auth/session")).status).toBe(401);
    }
  });

  it("refuses a school the account is not a member of (404, no information) and keeps the current school", async () => {
    const c = client();
    await c.post("/auth/login", { identifier: multiEmail, password: PASSWORD, role: "teacher", remember: false });
    await c.post("/auth/session/school", { schoolId: A.schoolId });
    for (const id of [C.schoolId, "0193f1c2-0000-7000-8000-000000000000"]) {
      const r = await c.post("/auth/session/school", { schoolId: id });
      expect(r.status).toBe(404);
    }
    expect((await c.get("/auth/session")).body.user.schoolId).toBe(A.schoolId);
    expect((await c.post("/auth/session/school", { schoolId: "not-a-uuid" })).status).toBe(400);
    expect((await c.post("/auth/session/school", { schoolId: A.schoolId, extra: 1 })).status).toBe(400);
  });

  it("re-validates membership on selection: a suspended membership cannot be selected", async () => {
    const c = client();
    await c.post("/auth/login", { identifier: multiEmail, password: PASSWORD, role: "teacher", remember: false });
    const owner = await signedIn(await emailOf(B.ownerUserId).then(async (e) => (await setPassword(B.ownerUserId, PASSWORD), e)));
    const members = await owner.get("/school/members");
    const m = members.body.items.find((x: { userId: string }) => x.userId === A.teacherUserId);
    expect((await owner.patch(`/school/members/${m.id}/status`, { status: "suspended" })).status).toBe(204);
    try {
      expect((await c.post("/auth/session/school", { schoolId: B.schoolId })).status).toBe(404);
      expect((await c.post("/auth/session/school", { schoolId: A.schoolId })).status).toBe(200);
    } finally {
      await owner.patch(`/school/members/${m.id}/status`, { status: "active" });
    }
  });

  it("ends an active session as soon as its membership is suspended (next request)", async () => {
    const c = client();
    await c.post("/auth/login", { identifier: multiEmail, password: PASSWORD, role: "teacher", remember: false });
    await c.post("/auth/session/school", { schoolId: B.schoolId });
    expect((await c.get("/auth/session")).status).toBe(200);
    const owner = await signedIn(await emailOf(B.ownerUserId));
    const m = (await owner.get("/school/members")).body.items.find((x: { userId: string }) => x.userId === A.teacherUserId);
    await owner.patch(`/school/members/${m.id}/status`, { status: "suspended" });
    try {
      const r = await c.get("/auth/session");
      expect(r.status).toBe(401);
      expect(c.jar.has(SCHOOL_COOKIE)).toBe(false);
    } finally {
      await owner.patch(`/school/members/${m.id}/status`, { status: "active" });
    }
  });

  it("ends sessions when the school is deactivated, and refuses new sign-ins to it", async () => {
    const c = client();
    await c.post("/auth/login", { identifier: multiEmail, password: PASSWORD, role: "teacher", remember: false });
    await c.post("/auth/session/school", { schoolId: B.schoolId });
    const platform = await connect("platform");
    try {
      // The platform service revokes sessions itself; here the database flag changes underneath
      // and the version bump makes the guard re-check membership and school status.
      await platform.query(`UPDATE schools SET status = 'inactive' WHERE id = $1`, [B.schoolId]);
      await h.app.get((await import("../../src/sessions/memberships")).Memberships).bump(B.schoolId);
      expect((await c.get("/auth/session")).status).toBe(401);
      const again = client();
      await again.post("/auth/login", { identifier: multiEmail, password: PASSWORD, role: "teacher", remember: false });
      // Only school A is usable now, so it is chosen without a picker.
      expect((await again.get("/auth/session")).body.user.schoolId).toBe(A.schoolId);
    } finally {
      await platform.query(`UPDATE schools SET status = 'active' WHERE id = $1`, [B.schoolId]);
      await platform.end();
    }
  });
});
