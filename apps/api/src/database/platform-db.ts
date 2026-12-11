import { Inject, Injectable } from "@nestjs/common";
import { PLATFORM_DB, type Db, type Tx } from "./clients";

const TX = { maxWait: 5_000, timeout: 10_000 } as const;

/**
 * Platform-realm database access (role acharya_platform): the school registry, plans,
 * subscriptions, registrations, platform staff, support and platform audit. This role has
 * no privilege on any school-owned table; school counts come from stats.* aggregates only.
 */
@Injectable()
export class PlatformDb {
  constructor(@Inject(PLATFORM_DB) private readonly db: Db) {}

  run<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
    return this.db.$transaction(work, TX);
  }

  /** Anonymous school registration: drops to acharya_public for the whole transaction. */
  runAsPublic<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
    return this.db.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL ROLE acharya_public`;
      return work(tx);
    }, TX);
  }

  ping(): Promise<unknown> {
    return this.db.$queryRaw`SELECT 1`;
  }
}
