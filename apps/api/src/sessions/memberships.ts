import { Inject, Injectable } from "@nestjs/common";
import type Redis from "ioredis";
import { TenantDb } from "../database/tenant-db";
import { REDIS } from "../security/redis";

export interface MembershipRow {
  membership_id: string;
  school_id: string;
  school_name: string;
  school_status: "active" | "inactive" | "trial";
  membership_status: "invited" | "active" | "suspended";
  profile_type: string | null;
  profile_ref: string | null;
  role_keys: string[];
  /** Permissions per role key held in this membership. */
  role_permissions: Record<string, string[]>;
}

/** A membership a session may use: active, in an active or trial school, holding the role. */
export const usable = (m: MembershipRow, role: string) =>
  m.membership_status === "active" && (m.school_status === "active" || m.school_status === "trial") && m.role_keys.includes(role);

/** Least privilege: a session carries only the permissions of the role it signed in with. */
export const permissionsFor = (m: MembershipRow, role: string): string[] => [...(m.role_permissions[role] ?? [])].sort();

const versionKey = (schoolId: string) => `permver:school:${schoolId}`;

@Injectable()
export class Memberships {
  constructor(
    private readonly db: TenantDb,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  /** Fresh from the database every time (sign-in, school selection, revalidation). */
  forUser(userId: string): Promise<MembershipRow[]> {
    return this.db.runWithoutTenant((tx) => tx.$queryRaw<MembershipRow[]>`SELECT * FROM auth.memberships_for_user(${userId}::uuid)`);
  }

  async version(schoolId: string): Promise<number> {
    return Number((await this.redis.get(versionKey(schoolId))) ?? 0);
  }

  /** Call after any change to roles, permissions, memberships or the school's status. */
  async bump(schoolId: string): Promise<void> {
    await this.redis.incr(versionKey(schoolId));
  }
}
