import { Global, Inject, Module, type OnApplicationShutdown } from "@nestjs/common";
import { ENV, type Env } from "../config/env";
import { APP_DB, PLATFORM_DB, createDb, type Db } from "./clients";
import { PlatformDb } from "./platform-db";
import { TenantDb } from "./tenant-db";

/** Exports TenantDb and PlatformDb only; the raw clients stay inside this module. */
@Global()
@Module({
  providers: [
    { provide: APP_DB, inject: [ENV], useFactory: (env: Env) => createDb(env.DATABASE_APP_URL, "acharya-api-school") },
    { provide: PLATFORM_DB, inject: [ENV], useFactory: (env: Env) => createDb(env.DATABASE_PLATFORM_URL, "acharya-api-platform") },
    TenantDb,
    PlatformDb,
  ],
  exports: [TenantDb, PlatformDb],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(
    @Inject(APP_DB) private readonly app: Db,
    @Inject(PLATFORM_DB) private readonly platform: Db,
  ) {}

  async onApplicationShutdown() {
    await Promise.allSettled([this.app.$disconnect(), this.platform.$disconnect()]);
  }
}
