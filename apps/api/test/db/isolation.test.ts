import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type pg from "pg";
import { connect, count, inTenant, outcome } from "../helpers/pg";
import { twoSchools, type SchoolFixture } from "../helpers/fixture";

/**
 * Cross-tenant isolation for EVERY school-owned table, discovered from the catalogue (every
 * table with a school_id column, plus schools itself). A new table is covered automatically,
 * and the fixture must give it rows in both schools or the coverage test fails.
 *
 * Everything runs as acharya_app, the role the school API uses, with the tenant context set
 * exactly as TenantDb sets it. "Denied" means either the row is invisible (0 rows) or the
 * statement is refused (SQLSTATE 42501: no privilege, or RLS WITH CHECK violation).
 */
let su: pg.Client;
let app: pg.Client;
let A: SchoolFixture;
let B: SchoolFixture;
let tables: { name: string; key: string; hasId: boolean }[];

beforeAll(async () => {
  ({ A, B } = await twoSchools());
  su = await connect("superuser");
  app = await connect("app");
  const { rows } = await su.query(`
    SELECT c.relname AS name,
           EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'id' AND NOT a.attisdropped) AS has_id
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
      AND (c.relname = 'schools' OR EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'school_id' AND NOT a.attisdropped))
    ORDER BY 1`);
  tables = rows.map((r) => ({ name: r.name, key: r.name === "schools" ? "id" : "school_id", hasId: r.has_id }));
});
afterAll(async () => {
  await app?.end();
  await su?.end();
});

/** Runs as school A's owner, rolled back. */
const asA = <T>(fn: () => Promise<T>) => inTenant(app, A.schoolId, fn, A.ownerUserId);
const DENIED = (r: string) => r === "ok:0" || r === "42501";

describe("cross-tenant isolation (every school-owned table)", () => {
  it("discovers all school-owned tables", () => {
    const names = tables.map((t) => t.name);
    for (const t of ["schools", "school_settings", "campuses", "academic_years", "school_memberships", "roles", "role_permissions", "membership_roles", "invitations", "school_subscriptions", "support_tickets", "school_registrations", "audit_events"]) {
      expect(names).toContain(t);
    }
  });

  it("the fixture gives every table rows in both schools (no vacuous passes)", async () => {
    for (const t of tables) {
      for (const s of [A, B]) {
        expect(await count(su, `SELECT count(*) FROM ${t.name} WHERE ${t.key} = $1`, [s.schoolId]), `${t.name} rows for ${s === A ? "A" : "B"}`).toBeGreaterThan(0);
      }
    }
  });

  it("SELECT in school A's context never returns another school's rows", async () => {
    await asA(async () => {
      for (const t of tables) {
        const r = await outcome(app, `SELECT 1 FROM ${t.name} WHERE ${t.key} IS DISTINCT FROM $1`, [A.schoolId]);
        expect(DENIED(r), `${t.name}: ${r}`).toBe(true);
      }
    });
  });

  it("school A can still read its own rows where it is meant to (the policy is not simply deny-all)", async () => {
    await asA(async () => {
      for (const t of ["schools", "school_settings", "campuses", "academic_years", "school_memberships", "roles", "role_permissions", "membership_roles", "invitations", "school_subscriptions", "support_tickets", "audit_events"]) {
        const key = t === "schools" ? "id" : "school_id";
        expect(await count(app, `SELECT count(*) FROM ${t} WHERE ${key} = $1`, [A.schoolId]), t).toBeGreaterThan(0);
      }
    });
  });

  it("UPDATE and DELETE aimed at school B's rows touch nothing", async () => {
    await asA(async () => {
      for (const t of tables) {
        const u = await outcome(app, `UPDATE ${t.name} SET ${t.key} = ${t.key} WHERE ${t.key} = $1`, [B.schoolId]);
        expect(DENIED(u), `UPDATE ${t.name}: ${u}`).toBe(true);
        const d = await outcome(app, `DELETE FROM ${t.name} WHERE ${t.key} = $1`, [B.schoolId]);
        expect(DENIED(d), `DELETE ${t.name}: ${d}`).toBe(true);
      }
    });
    for (const t of tables) expect(await count(su, `SELECT count(*) FROM ${t.name} WHERE ${t.key} = $1`, [B.schoolId]), t.name).toBeGreaterThan(0);
  });

  it("INSERT of a row belonging to school B is refused", async () => {
    for (const t of tables) {
      const { rows } = await su.query(`SELECT row_to_json(x) AS j FROM ${t.name} x WHERE ${t.key} = $1 LIMIT 1`, [A.schoolId]);
      const row = { ...rows[0].j, [t.key]: B.schoolId };
      if (t.hasId && t.key !== "id") row.id = randomUUID();
      if (t.name === "schools") row.code = `X-${randomUUID().slice(0, 8)}`;
      await asA(async () => {
        const r = await outcome(app, `INSERT INTO ${t.name} SELECT * FROM json_populate_record(NULL::${t.name}, $1::json)`, [JSON.stringify(row)]);
        expect(r, `INSERT ${t.name}`).toBe("42501");
      });
    }
  });

  it("moving one of school A's own rows into school B is refused", async () => {
    await asA(async () => {
      for (const t of tables.filter((x) => x.name !== "schools")) {
        const r = await outcome(app, `UPDATE ${t.name} SET school_id = $2 WHERE school_id = $1`, [A.schoolId, B.schoolId]);
        // 42501 = privilege or RLS WITH CHECK; ok:0 only where A cannot see the table at all.
        expect(DENIED(r), `${t.name}: ${r}`).toBe(true);
      }
    });
    expect(await count(su, `SELECT count(*) FROM roles WHERE school_id = $1`, [A.schoolId])).toBe(2);
  });

  it("without a tenant context the school role sees nothing", async () => {
    await inTenant(app, null, async () => {
      for (const t of tables) {
        const r = await outcome(app, `SELECT 1 FROM ${t.name}`);
        expect(DENIED(r), `${t.name}: ${r}`).toBe(true);
      }
      expect(await count(app, `SELECT count(*) FROM users`)).toBe(0);
      expect(await count(app, `SELECT count(*) FROM user_credentials`)).toBe(0);
    });
  });

  it("the tenant context does not leak to the next transaction on a pooled connection", async () => {
    await inTenant(app, A.schoolId, () => app.query("SELECT 1"), A.ownerUserId, true);
    const { rows } = await app.query(`SELECT app.current_school_id() AS s, app.current_user_id() AS u`);
    expect(rows[0]).toEqual({ s: null, u: null });
    expect(await count(app, `SELECT count(*) FROM roles`)).toBe(0);
    expect(await count(app, `SELECT count(*) FROM school_memberships`)).toBe(0);
  });

  it("the composite foreign key refuses a reference to another school's row", async () => {
    await asA(async () => {
      const r = await outcome(app, `INSERT INTO membership_roles (school_id, membership_id, role_id) VALUES ($1, $2, $3)`, [A.schoolId, A.teacherMembershipId, B.teacherRoleId]);
      expect(r).toBe("23503");
      const p = await outcome(app, `INSERT INTO role_permissions (school_id, role_id, permission_key) VALUES ($1, $2, 'reports.view')`, [A.schoolId, B.teacherRoleId]);
      expect(p).toBe("23503");
    });
  });

  it("users: a school sees its own members and the session user, never another school's members", async () => {
    await asA(async () => {
      const ids = (await app.query(`SELECT id FROM users`)).rows.map((r) => r.id);
      expect(ids).toEqual(expect.arrayContaining([A.ownerUserId, A.teacherUserId]));
      expect(ids).not.toContain(B.ownerUserId);
      expect(ids).not.toContain(B.teacherUserId);
      // Even a member's row can only be edited by that user themself.
      expect(await outcome(app, `UPDATE users SET full_name = 'x' WHERE id = $1`, [A.teacherUserId])).toBe("ok:0");
      expect(await outcome(app, `UPDATE users SET full_name = 'x' WHERE id = $1`, [B.ownerUserId])).toBe("ok:0");
    });
  });

  it("user_credentials: only the session user's own credential is visible", async () => {
    await asA(async () => {
      const ids = (await app.query(`SELECT user_id FROM user_credentials`)).rows.map((r) => r.user_id);
      expect(ids).toEqual([A.ownerUserId]);
      expect(await outcome(app, `UPDATE user_credentials SET password_hash = 'x' WHERE user_id = $1`, [B.ownerUserId])).toBe("ok:0");
    });
  });
});
