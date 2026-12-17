import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

export type Db = PrismaClient;
export type Tx = Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0];

/** One Prisma client per database role. The URL decides the role, so the role decides the access. */
export function createDb(connectionString: string, applicationName: string): Db {
  const adapter = new PrismaPg({ connectionString, application_name: applicationName, max: 10 });
  return new PrismaClient({ adapter });
}

// Injection tokens. Only the database module and the Tenant/Platform wrappers may use these.
export const APP_DB = Symbol("APP_DB");
export const PLATFORM_DB = Symbol("PLATFORM_DB");
