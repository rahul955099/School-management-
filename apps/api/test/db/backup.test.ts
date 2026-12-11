import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { outcome, withClient } from "../helpers/pg";
import { twoSchools } from "../helpers/fixture";

/**
 * Backup restoration verification: runs infra/scripts/backup-verify.sh inside the Postgres
 * container against the test database (full dump as the read-only backup role, independent
 * audit dump, checksums, restore to a scratch database, row counts, RLS, definer functions,
 * audit chains). Requires the local Docker stack (infra/docker).
 */
const CONTAINER = process.env.ACHARYA_PG_CONTAINER ?? "acharya-postgres-1";
const SCRIPT = resolve(__dirname, "../../../../infra/scripts/backup-verify.sh");

beforeAll(async () => {
  await twoSchools();
});

describe("backup and restore", () => {
  it("dumps, restores into a scratch database and verifies data, RLS and audit chains", () => {
    const out = execFileSync("docker", ["exec", "-i", CONTAINER, "sh", "-s", "--", "acharya_test"], {
      input: readFileSync(SCRIPT, "utf8").replace(/\r\n/g, "\n"),
      encoding: "utf8",
      timeout: 120_000,
    });
    expect(out).toMatch(/OK row counts match for \d+ tables/);
    expect(out).toContain("OK RLS (enabled, forced)");
    expect(out).toContain("OK SECURITY DEFINER functions keep fixed search_path");
    expect(out).toMatch(/OK audit hash chains valid after restore \(\d+ chains\)/);
    expect(out).toContain("OK independent audit dump contains audit_events and audit_chain_heads");
    expect(out.trim().endsWith("BACKUP-VERIFY: PASS")).toBe(true);
  });

  it("the backup role can read everything but change nothing", async () => {
    await withClient("backup", async (c) => {
      await c.query("BEGIN");
      expect(Number((await c.query("SELECT count(*) FROM school_memberships")).rows[0].count)).toBeGreaterThan(0);
      expect(await outcome(c, "UPDATE schools SET name = name")).toBe("42501");
      expect(await outcome(c, "DELETE FROM audit_events")).toBe("42501");
      expect(await outcome(c, "INSERT INTO audit_events (realm, actor_type, actor_label, action, outcome) VALUES ('platform', 'system', 'x', 'x', 'success')")).toBe("42501");
      expect(await outcome(c, "CREATE TABLE public.x (id int)")).toBe("42501");
      await c.query("ROLLBACK");
    });
  });
});
