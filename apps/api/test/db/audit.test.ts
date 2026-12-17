import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type pg from "pg";
import { connect, inTenant, outcome } from "../helpers/pg";
import { twoSchools, type SchoolFixture } from "../helpers/fixture";

let su: pg.Client;
let app: pg.Client;
let platform: pg.Client;
let A: SchoolFixture;

beforeAll(async () => {
  ({ A } = await twoSchools());
  su = await connect("superuser");
  app = await connect("app");
  platform = await connect("platform");
  // A few more events on school A's chain, written the way the API writes them.
  for (let i = 0; i < 3; i++) {
    await inTenant(
      app,
      A.schoolId,
      () => app.query(`INSERT INTO audit_events (realm, school_id, actor_type, actor_label, action, outcome) VALUES ('school', $1, 'user', 'test', 'school.test', 'success')`, [A.schoolId]),
      A.ownerUserId,
      true,
    );
  }
});
afterAll(async () => {
  await Promise.all([su?.end(), app?.end(), platform?.end()]);
});

const chainA = () => `school:${A.schoolId}`;
const verify = async (c: pg.Client) => (await c.query(`SELECT * FROM audit.verify_chains()`)).rows as { chain_key: string; events: string; valid: boolean; first_invalid_seq: string | null }[];

describe("audit log hash chain", () => {
  it("chains events per school and verifies as valid", async () => {
    const rows = await verify(platform);
    const a = rows.find((r) => r.chain_key === chainA())!;
    expect(a).toMatchObject({ valid: true, first_invalid_seq: null });
    expect(Number(a.events)).toBeGreaterThanOrEqual(4);
    expect(rows.every((r) => r.valid)).toBe(true);
  });

  it("ignores a caller-supplied timestamp, sequence and hash", async () => {
    const r = await inTenant(
      app,
      A.schoolId,
      () =>
        app.query(
          `INSERT INTO audit_events (realm, school_id, actor_type, actor_label, action, outcome, occurred_at, seq, hash, prev_hash, chain_key)
           VALUES ('school', $1, 'user', 'test', 'school.test', 'success', '2000-01-01', 999, '\\x01', '\\x02', 'forged') RETURNING occurred_at, seq, chain_key`,
          [A.schoolId],
        ),
      A.ownerUserId,
    );
    expect(r.rows[0].chain_key).toBe(chainA());
    expect(Number(r.rows[0].seq)).not.toBe(999);
    expect(new Date(r.rows[0].occurred_at).getFullYear()).toBeGreaterThan(2000);
  });

  it("runtime roles cannot change or remove events (no privilege)", async () => {
    await inTenant(app, A.schoolId, async () => {
      expect(await outcome(app, `UPDATE audit_events SET reason = 'x'`)).toBe("42501");
      expect(await outcome(app, `DELETE FROM audit_events`)).toBe("42501");
      expect(await outcome(app, `TRUNCATE audit_events`)).toBe("42501");
      expect(await outcome(app, `UPDATE audit_chain_heads SET seq = 0`)).toBe("42501");
    });
    await platform.query("BEGIN");
    expect(await outcome(platform, `UPDATE audit_events SET reason = 'x'`)).toBe("42501");
    expect(await outcome(platform, `DELETE FROM audit_events`)).toBe("42501");
    await platform.query("ROLLBACK");
  });

  it("even a superuser is stopped by the append-only triggers", async () => {
    await su.query("BEGIN");
    try {
      expect(await outcome(su, `UPDATE audit_events SET reason = 'x' WHERE chain_key = $1`, [chainA()])).toBe("42501");
      expect(await outcome(su, `DELETE FROM audit_events WHERE chain_key = $1`, [chainA()])).toBe("42501");
      expect(await outcome(su, `TRUNCATE audit_events`)).toBe("42501");
      expect(await outcome(su, `DELETE FROM audit_chain_heads WHERE chain_key = $1`, [chainA()])).toBe("42501");
    } finally {
      await su.query("ROLLBACK");
    }
  });

  // Triggers can be bypassed by a superuser (session_replication_role = replica). The chain is
  // what makes that detectable. Each case runs in a rolled-back transaction.
  async function tampered(sql: string) {
    await su.query("BEGIN");
    try {
      await su.query(`SET LOCAL session_replication_role = replica`);
      await su.query(sql, [chainA()]);
      return (await verify(su)).find((r) => r.chain_key === chainA())!;
    } finally {
      await su.query("ROLLBACK");
    }
  }

  it("detects an edited event", async () => {
    const r = await tampered(`UPDATE audit_events SET reason = 'edited' WHERE chain_key = $1 AND seq = 2`);
    expect(r).toMatchObject({ valid: false, first_invalid_seq: "2" });
  });

  it("detects a removed event in the middle of the chain", async () => {
    const r = await tampered(`DELETE FROM audit_events WHERE chain_key = $1 AND seq = 2`);
    expect(r).toMatchObject({ valid: false, first_invalid_seq: "3" });
  });

  it("detects removal of the newest event (head and events disagree)", async () => {
    const r = await tampered(`DELETE FROM audit_events WHERE chain_key = $1 AND seq = (SELECT max(seq) FROM audit_events WHERE chain_key = $1)`);
    expect(r.valid).toBe(false);
  });

  it("detects a recomputed-looking forgery that does not know the previous hash", async () => {
    const r = await tampered(`UPDATE audit_events SET hash = sha256(hash) WHERE chain_key = $1 AND seq = 1`);
    expect(r).toMatchObject({ valid: false, first_invalid_seq: "1" });
  });

  it("the chain is valid again once the tampering is rolled back", async () => {
    expect((await verify(platform)).every((r) => r.valid)).toBe(true);
  });
});
