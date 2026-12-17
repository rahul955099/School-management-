import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type pg from "pg";
import { connect, inTenant, outcome } from "../helpers/pg";
import { twoSchools, type SchoolFixture } from "../helpers/fixture";

let app: pg.Client;
let platform: pg.Client;
let A: SchoolFixture;

beforeAll(async () => {
  ({ A } = await twoSchools());
  app = await connect("app");
  platform = await connect("platform");
});
afterAll(async () => {
  await app?.end();
  await platform?.end();
});

/** Runs `fn` inside a rolled-back transaction on `c`. */
async function tx<T>(c: pg.Client, fn: () => Promise<T>): Promise<T> {
  await c.query("BEGIN");
  try {
    return await fn();
  } finally {
    await c.query("ROLLBACK");
  }
}

const SCHOOL_TABLES = ["school_settings", "campuses", "academic_years", "school_memberships", "roles", "role_permissions", "membership_roles", "invitations", "users", "user_credentials"];

describe("platform role", () => {
  it("has no access at all to school-realm tables", async () => {
    await tx(platform, async () => {
      for (const t of SCHOOL_TABLES) {
        expect(await outcome(platform, `SELECT 1 FROM ${t} LIMIT 1`), `SELECT ${t}`).toBe("42501");
        expect(await outcome(platform, `DELETE FROM ${t}`), `DELETE ${t}`).toBe("42501");
      }
    });
  });

  it("platform statistics return counts per school only, never people", async () => {
    const r = await platform.query(`SELECT * FROM stats.school_counts() WHERE school_id = $1`, [A.schoolId]);
    expect(r.fields.map((f) => f.name)).toEqual(["school_id", "students", "teachers", "staff", "parents", "campuses"]);
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0]).toMatchObject({ teachers: "1", staff: "1", campuses: "1", students: "0", parents: "0" });
  });

  it("cannot switch to another role or create objects", async () => {
    await tx(platform, async () => {
      expect(await outcome(platform, `SET LOCAL ROLE acharya_app`)).toBe("42501");
      expect(await outcome(platform, `SET LOCAL ROLE acharya_migrator`)).toBe("42501");
      expect(await outcome(platform, `CREATE TABLE public.x (id int)`)).toBe("42501");
    });
  });
});

describe("school (app) role", () => {
  it("cannot switch off row-level security, alter tables, change role or create objects", async () => {
    await inTenant(app, A.schoolId, async () => {
      // With row_security off, any query a policy would affect is refused rather than unfiltered.
      expect(await outcome(app, `SET LOCAL row_security = off`)).toBe("ok:0");
      expect(await outcome(app, `SELECT 1 FROM roles`)).toBe("42501");
    });
    await tx(app, async () => {
      expect(await outcome(app, `ALTER TABLE roles DISABLE ROW LEVEL SECURITY`)).toBe("42501");
      expect(await outcome(app, `ALTER TABLE roles NO FORCE ROW LEVEL SECURITY`)).toBe("42501");
      expect(await outcome(app, `DROP POLICY tenant_isolation ON roles`)).toBe("42501");
      expect(await outcome(app, `SET LOCAL ROLE acharya_platform`)).toBe("42501");
      expect(await outcome(app, `SET LOCAL ROLE acharya_definer_auth`)).toBe("42501");
      expect(await outcome(app, `CREATE TABLE public.x (id int)`)).toBe("42501");
      expect(await outcome(app, `CREATE FUNCTION app.x() RETURNS int LANGUAGE sql AS 'SELECT 1'`)).toBe("42501");
    });
  });

  it("cannot reach platform data or platform statistics", async () => {
    await inTenant(app, A.schoolId, async () => {
      for (const t of ["platform_staff", "platform_recovery_codes", "platform_settings", "school_registrations"]) {
        expect(await outcome(app, `SELECT 1 FROM ${t} LIMIT 1`), t).toBe("42501");
      }
      expect(await outcome(app, `SELECT * FROM stats.school_counts()`)).toBe("42501");
      expect(await outcome(app, `SELECT * FROM audit.verify_chains()`)).toBe("42501");
      expect(await outcome(app, `UPDATE schools SET status = 'active' WHERE id = $1`, [A.schoolId])).toBe("42501");
      expect(await outcome(app, `UPDATE school_subscriptions SET amount_paise = 0`)).toBe("42501");
    });
  });

  it("cannot grant a platform permission to a school role, even its own", async () => {
    const key = (await platform.query(`SELECT key FROM permissions WHERE scope = 'platform' LIMIT 1`)).rows[0].key;
    await inTenant(app, A.schoolId, async () => {
      expect(await outcome(app, `INSERT INTO role_permissions (school_id, role_id, permission_key) VALUES ($1, $2, $3)`, [A.schoolId, A.ownerRoleId, key])).toBe("42501");
    });
  });

  it("can only write auth.* events through record_auth_event", async () => {
    await tx(app, async () => {
      expect(await outcome(app, `SELECT audit.record_auth_event('school.member.removed', 'success', 'x', NULL, NULL, NULL, NULL, NULL, NULL)`)).toBe("22023");
      expect(await outcome(app, `SELECT audit.record_auth_event('auth.login', 'failed', 'x', NULL, NULL, 'test', NULL, NULL, NULL)`)).toBe("ok:1");
      // Direct inserts are limited to the school realm of the current school.
      expect(await outcome(app, `INSERT INTO audit_events (realm, actor_type, actor_label, action, outcome) VALUES ('auth', 'system', 'x', 'auth.login', 'success')`)).toBe("42501");
      expect(await outcome(app, `INSERT INTO audit_events (realm, actor_type, actor_label, action, outcome) VALUES ('platform', 'system', 'x', 'platform.x', 'success')`)).toBe("42501");
    });
  });
});

describe("anonymous registration role (acharya_public)", () => {
  const insert = (status: string) => `
    INSERT INTO school_registrations (application_no, school_name, board, city, state, contact_name, contact_role, contact_email,
      contact_phone, students_estimate, requested_plan_id, consent_at, status_token_hash, status)
    VALUES ('REG-P-${randomBytes(4).toString("hex")}', 'Applicant School', 'cbse', 'Pune', 'Maharashtra', 'A', 'Principal', 'a@example.test',
      '+919000000009', 50, 'basic', now(), '\\x00', '${status}') RETURNING id, status`;

  it("can submit only an unreviewed application and read only status columns", async () => {
    await tx(platform, async () => {
      await platform.query(`SET LOCAL ROLE acharya_public`);
      expect(await outcome(platform, insert("pending_review"))).toBe("ok:1");
      expect(await outcome(platform, insert("approved"))).toBe("42501");
      expect(await outcome(platform, `SELECT id, application_no, status FROM school_registrations LIMIT 1`)).toBe("ok:1");
      expect(await outcome(platform, `SELECT contact_email FROM school_registrations LIMIT 1`)).toBe("42501");
      expect(await outcome(platform, `UPDATE school_registrations SET status = 'approved'`)).toBe("42501");
      for (const t of ["schools", "platform_staff", "school_memberships", "users", "audit_events"]) {
        expect(await outcome(platform, `SELECT 1 FROM ${t} LIMIT 1`), t).toBe("42501");
      }
    });
  });
});
