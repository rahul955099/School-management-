import pg from "pg";

export type Role = "app" | "platform" | "migrator" | "backup" | "superuser";

export const urls: Record<Role, string> = {
  app: process.env.TEST_DATABASE_APP_URL!,
  platform: process.env.TEST_DATABASE_PLATFORM_URL!,
  migrator: process.env.TEST_DATABASE_MIGRATOR_URL!,
  backup: process.env.TEST_DATABASE_BACKUP_URL!,
  superuser: process.env.TEST_DATABASE_SUPERUSER_URL!.replace(/\/postgres$/, "/acharya_test"),
};

/** A single connection as one database role. */
export async function connect(role: Role): Promise<pg.Client> {
  const c = new pg.Client({ connectionString: urls[role] });
  await c.connect();
  return c;
}

export async function withClient<T>(role: Role, fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const c = await connect(role);
  try {
    return await fn(c);
  } finally {
    await c.end();
  }
}

/** Runs `fn` in a transaction with the tenant context set exactly as the API does, then rolls back. */
export async function inTenant<T>(c: pg.Client, schoolId: string | null, fn: () => Promise<T>, userId: string | null = null, commit = false): Promise<T> {
  await c.query("BEGIN");
  try {
    if (schoolId) await c.query("SELECT set_config('app.school_id', $1, true)", [schoolId]);
    if (userId) await c.query("SELECT set_config('app.user_id', $1, true)", [userId]);
    const r = await fn();
    await c.query(commit ? "COMMIT" : "ROLLBACK");
    return r;
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  }
}

/** The SQLSTATE an operation fails with, or "ok". Uses a savepoint so the transaction survives. */
export async function outcome(c: pg.Client, sql: string, params: unknown[] = []): Promise<string> {
  await c.query("SAVEPOINT probe");
  try {
    const r = await c.query(sql, params);
    await c.query("RELEASE SAVEPOINT probe");
    return `ok:${r.rowCount ?? 0}`;
  } catch (e) {
    await c.query("ROLLBACK TO SAVEPOINT probe");
    return (e as { code?: string }).code ?? "error";
  }
}

export const count = async (c: pg.Client, sql: string, params: unknown[] = []) => Number((await c.query(sql, params)).rows[0].count);
