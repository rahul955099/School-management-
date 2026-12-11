import { Controller, Get, Inject, Res } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import type Redis from "ioredis";
import { PlatformDb } from "../database/platform-db";
import { TenantDb } from "../database/tenant-db";
import { REDIS } from "../security/redis";
import { Realm } from "../sessions/decorators";

/** Migrations shipped with this build (prisma/migrations next to the package root). */
function shippedMigrations(): string[] {
  try {
    return readdirSync(resolve(__dirname, /[\\/]dist[\\/]/.test(__dirname) ? "../../../prisma/migrations" : "../../prisma/migrations"), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  } catch {
    return [];
  }
}

/** Liveness and readiness for the load balancer. Reports status only, never configuration. */
@ApiTags("health")
@Realm("public")
@Controller("health")
export class HealthController {
  private readonly expected = shippedMigrations();

  constructor(
    private readonly tenantDb: TenantDb,
    private readonly platformDb: PlatformDb,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  @Get("live")
  live() {
    return { status: "ok" };
  }

  @Get("ready")
  async ready(@Res({ passthrough: true }) res: Response) {
    const check = async (fn: () => Promise<unknown>) => fn().then(() => true, () => false);
    const checks = {
      database: await check(() => Promise.all([this.tenantDb.ping(), this.platformDb.ping()])),
      redis: await check(async () => {
        if ((await this.redis.ping()) !== "PONG") throw new Error("redis");
      }),
      migrations: await check(async () => {
        const applied = await this.tenantDb.runWithoutTenant((tx) =>
          tx.$queryRaw<{ migration_name: string }[]>`SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`,
        );
        const names = new Set(applied.map((a) => a.migration_name));
        if (!this.expected.length || this.expected.some((m) => !names.has(m))) throw new Error("migrations pending");
      }),
    };
    const ok = Object.values(checks).every(Boolean);
    res.status(ok ? 200 : 503);
    return { status: ok ? "ready" : "unavailable", checks };
  }
}
