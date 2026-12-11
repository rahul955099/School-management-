import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type pg from "pg";
import { connect } from "../helpers/pg";

/**
 * Guards against drift: a table, function or grant added later without the security rules
 * fails here, before any code can use it.
 */
let su: pg.Client;
beforeAll(async () => {
  su = await connect("superuser");
});
afterAll(async () => {
  await su.end();
});

const RUNTIME = ["acharya_app", "acharya_platform", "acharya_public"];
const DEFINERS = ["acharya_definer_auth", "acharya_definer_stats", "acharya_definer_audit"];

describe("database security catalogue", () => {
  it("forces row-level security on every school-owned table (every table with school_id, and schools)", async () => {
    const { rows } = await su.query(`
      SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity,
             (SELECT count(*) FROM pg_policy p WHERE p.polrelid = c.oid) AS policies
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
        AND (c.relname = 'schools' OR EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'school_id' AND NOT a.attisdropped))`);
    expect(rows.length).toBeGreaterThanOrEqual(12);
    for (const r of rows) {
      expect({ table: r.relname, rls: r.relrowsecurity, forced: r.relforcerowsecurity }).toEqual({ table: r.relname, rls: true, forced: true });
      expect(Number(r.policies), r.relname).toBeGreaterThan(0);
    }
  });

  it("also forces RLS on users and user_credentials (global identity, per-user policies)", async () => {
    const { rows } = await su.query(`SELECT relname, relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname IN ('users', 'user_credentials') ORDER BY 1`);
    expect(rows).toEqual([
      { relname: "user_credentials", relrowsecurity: true, relforcerowsecurity: true },
      { relname: "users", relrowsecurity: true, relforcerowsecurity: true },
    ]);
  });

  it("every SECURITY DEFINER function has a fixed search_path, a NOLOGIN definer owner and no PUBLIC execute", async () => {
    const { rows } = await su.query(`
      SELECT n.nspname || '.' || p.proname AS fn, r.rolname AS owner, p.proconfig,
             EXISTS (SELECT 1 FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE') AS public_exec
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace JOIN pg_roles r ON r.oid = p.proowner
      WHERE p.prosecdef AND n.nspname NOT IN ('pg_catalog', 'information_schema')`);
    expect(rows.length).toBeGreaterThanOrEqual(12);
    for (const r of rows) {
      expect(r.proconfig, r.fn).toContain("search_path=pg_catalog, pg_temp");
      expect(DEFINERS, r.fn).toContain(r.owner);
      expect(r.public_exec, r.fn).toBe(false);
    }
  });

  it("EXECUTE on definer functions is granted explicitly, to the one realm that needs each", async () => {
    const { rows } = await su.query(`
      SELECT n.nspname || '.' || p.proname AS fn,
             has_function_privilege('acharya_app', p.oid, 'EXECUTE') AS app,
             has_function_privilege('acharya_platform', p.oid, 'EXECUTE') AS platform,
             has_function_privilege('acharya_public', p.oid, 'EXECUTE') AS public
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE p.prosecdef AND n.nspname NOT IN ('pg_catalog', 'information_schema') ORDER BY 1`);
    const expected = (fn: string) => {
      if (fn.startsWith("auth.") || fn === "audit.record_auth_event") return { app: true, platform: false, public: false };
      if (fn === "stats.school_counts" || fn === "audit.verify_chains") return { app: false, platform: true, public: false };
      return { app: false, platform: false, public: false }; // trigger functions: fired, never called
    };
    for (const r of rows) expect({ fn: r.fn, app: r.app, platform: r.platform, public: r.public }).toEqual({ fn: r.fn, ...expected(r.fn) });
  });

  it("definer roles cannot log in, cannot bypass RLS and can no longer create objects", async () => {
    const { rows } = await su.query(`SELECT rolname, rolcanlogin, rolbypassrls, rolsuper FROM pg_roles WHERE rolname = ANY($1) ORDER BY 1`, [DEFINERS]);
    expect(rows).toHaveLength(3);
    for (const r of rows) expect(r).toMatchObject({ rolcanlogin: false, rolbypassrls: false, rolsuper: false });
    for (const role of DEFINERS) {
      for (const schema of ["public", "app", "auth", "stats", "audit"]) {
        const { rows: p } = await su.query(`SELECT has_schema_privilege($1, $2, 'CREATE') AS c`, [role, schema]);
        expect(p[0].c, `${role} CREATE on ${schema}`).toBe(false);
      }
    }
  });

  it("runtime roles are not superusers, do not bypass RLS, own nothing and cannot create objects", async () => {
    const { rows } = await su.query(`SELECT rolname, rolsuper, rolbypassrls, rolcreaterole, rolcreatedb FROM pg_roles WHERE rolname = ANY($1)`, [RUNTIME]);
    expect(rows).toHaveLength(3);
    for (const r of rows) expect(r).toMatchObject({ rolsuper: false, rolbypassrls: false, rolcreaterole: false, rolcreatedb: false });
    const owned = await su.query(`SELECT count(*) FROM pg_class c JOIN pg_roles r ON r.oid = c.relowner WHERE r.rolname = ANY($1)`, [RUNTIME]);
    expect(Number(owned.rows[0].count)).toBe(0);
    for (const role of RUNTIME) {
      for (const schema of ["public", "app", "auth", "stats", "audit"]) {
        const { rows: p } = await su.query(`SELECT has_schema_privilege($1, $2, 'CREATE') AS c`, [role, schema]);
        expect(p[0].c, `${role} CREATE on ${schema}`).toBe(false);
      }
    }
  });

  it("grants nothing to PUBLIC on any table", async () => {
    const { rows } = await su.query(`
      SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p', 'v')
        AND EXISTS (SELECT 1 FROM aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a WHERE a.grantee = 0)`);
    expect(rows).toEqual([]);
  });
});
