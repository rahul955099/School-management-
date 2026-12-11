import { Inject, Injectable } from "@nestjs/common";
import { APP_DB, type Db, type Tx } from "./clients";
import type { TenantContext } from "./tenant-context";

const TX = { maxWait: 5_000, timeout: 10_000 } as const;

/**
 * School-realm database access (role acharya_app). Every call runs in ONE transaction whose
 * first statement sets the tenant context with set_config(..., is_local => true): the
 * setting ends with the transaction, so a pooled connection never carries it into another
 * request. PostgreSQL row-level security then limits every statement to that school.
 */
@Injectable()
export class TenantDb {
  constructor(@Inject(APP_DB) private readonly db: Db) {}

  run<T>(ctx: TenantContext, work: (tx: Tx) => Promise<T>): Promise<T> {
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.school_id', ${ctx.schoolId}, true),
                                set_config('app.user_id', ${ctx.userId ?? ""}, true),
                                set_config('app.membership_id', ${ctx.membershipId ?? ""}, true)`;
      return work(tx);
    }, TX);
  }

  /**
   * No tenant context: only the auth.* SECURITY DEFINER functions are useful here (sign-in,
   * school selection, invitations, reset). Every school-owned table returns zero rows.
   */
  runWithoutTenant<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
    return this.db.$transaction(work, TX);
  }

  ping(): Promise<unknown> {
    return this.db.$queryRaw`SELECT 1`;
  }
}
