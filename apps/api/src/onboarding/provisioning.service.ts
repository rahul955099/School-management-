import { Inject, Injectable } from "@nestjs/common";
import { randomInt } from "node:crypto";
import { AuditService } from "../audit/audit.service";
import { Errors } from "../common/errors";
import { logger } from "../common/logger";
import type { RequestMeta } from "../common/request";
import { ENV, type Env } from "../config/env";
import type { Tx } from "../database/clients";
import { PlatformDb } from "../database/platform-db";
import { tenantContext } from "../database/tenant-context";
import { TenantDb } from "../database/tenant-db";
import { MessageDelivery } from "../delivery/delivery";
import { randomToken, sha256 } from "../security/crypto";
import { Memberships } from "../sessions/memberships";
import type { PlatformSession } from "../sessions/types";

const INVITE_TTL_MS = 72 * 3600 * 1000;
const DAY_MS = 86_400_000;

/** Indian academic year (April–March) containing `d`, e.g. "2026-27". */
export function academicYearOf(d = new Date()) {
  const start = d.getUTCMonth() >= 3 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
  return { name: `${start}-${String((start + 1) % 100).padStart(2, "0")}`, startsOn: new Date(Date.UTC(start, 3, 1)), endsOn: new Date(Date.UTC(start + 1, 2, 31)) };
}

async function uniqueSchoolCode(tx: Tx, name: string): Promise<string> {
  const initials = name.split(/\s+/).map((w) => w.replace(/[^A-Za-z]/g, "")[0] ?? "").join("").toUpperCase().slice(0, 5) || "SCH";
  for (let i = 0; i < 8; i++) {
    const code = `${initials}-${randomInt(1000, 10000)}`;
    if (!(await tx.school.findUnique({ where: { code } }))) return code;
  }
  throw Errors.conflict("Could not allocate a school code. Try again.");
}

/**
 * Creates a school workspace from an approved registration. Idempotent: every step checks what
 * already exists, so a failed run can simply be retried.
 *   1. platform role: school row, trial subscription, registration → approved/in_progress
 *   2. school role, tenant = the new school (read from the database): role templates copied,
 *      settings, primary campus, academic year, owner account + membership + invitation
 *   3. platform role: provisioning → completed; owner invitation delivered (dev adapter)
 */
@Injectable()
export class ProvisioningService {
  constructor(
    private readonly platformDb: PlatformDb,
    private readonly tenantDb: TenantDb,
    private readonly audit: AuditService,
    private readonly delivery: MessageDelivery,
    private readonly memberships: Memberships,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async provision(registrationId: string, actor: PlatformSession | null, note: string | null, meta: RequestMeta) {
    const step1 = await this.platformDb.run(async (tx) => {
      await tx.$queryRaw`SELECT id FROM school_registrations WHERE id = ${registrationId}::uuid FOR UPDATE`;
      const r = await tx.schoolRegistration.findUnique({ where: { id: registrationId } });
      if (!r) throw Errors.notFound("Registration not found.");
      if (r.status === "rejected") throw Errors.conflict("A rejected application cannot be approved.");
      if (r.provisioningState === "completed") return { r, schoolId: r.schoolId!, done: true };

      let schoolId = r.schoolId;
      if (!schoolId) {
        const settings = await tx.platformSetting.findUniqueOrThrow({ where: { id: 1 } });
        const year = academicYearOf();
        const school = await tx.school.create({
          data: {
            code: await uniqueSchoolCode(tx, r.schoolName),
            name: r.schoolName,
            board: r.board,
            city: r.city,
            state: r.state,
            status: "trial",
            contactName: r.contactName,
            contactEmail: r.contactEmail,
            contactPhone: r.contactPhone,
            academicYear: year.name,
            dataRegion: settings.dataRegion,
          },
        });
        const trial = await tx.planVersion.findFirstOrThrow({ where: { planId: "trial", effectiveFrom: { lte: new Date() } }, orderBy: { effectiveFrom: "desc" } });
        const today = new Date(new Date().toISOString().slice(0, 10));
        await tx.schoolSubscription.create({
          data: {
            schoolId: school.id,
            planVersionId: trial.id,
            status: "trialing",
            billingCycle: "monthly",
            currentPeriodStart: today,
            currentPeriodEnd: new Date(today.getTime() + settings.defaultTrialDays * DAY_MS),
            amountPaise: 0n,
          },
        });
        schoolId = school.id;
      }
      await tx.schoolRegistration.update({
        where: { id: registrationId },
        data: { schoolId, status: "approved", provisioningState: "in_progress", provisioningError: null, reviewedById: actor?.staffId ?? r.reviewedById, reviewedAt: new Date(), reviewNote: note ?? r.reviewNote },
      });
      await this.audit.platform(tx, actor, { action: "registration.approved", targetType: "school_registration", targetId: registrationId, schoolId, reason: note ?? undefined }, meta);
      return { r, schoolId, done: false };
    });
    if (step1.done) return { schoolId: step1.schoolId, invitationSent: false };
    const { r, schoolId } = step1;

    try {
      const token = await this.tenantDb.run(tenantContext(schoolId), async (tx) => {
        if ((await tx.role.count()) === 0) {
          for (const t of await tx.roleTemplate.findMany({ orderBy: { sortOrder: "asc" } })) {
            const role = await tx.role.create({ data: { schoolId, key: t.key, name: t.name, description: t.description, isSystem: true } });
            await tx.rolePermission.createMany({ data: t.permissions.map((permissionKey) => ({ schoolId, roleId: role.id, permissionKey })) });
          }
        }
        await tx.schoolSetting.upsert({ where: { schoolId }, create: { schoolId, email: r.contactEmail, phone: r.contactPhone }, update: {} });
        if ((await tx.campus.count()) === 0) await tx.campus.create({ data: { schoolId, name: "Main campus", city: r.city, isPrimary: true } });
        if ((await tx.academicYear.count()) === 0) await tx.academicYear.create({ data: { schoolId, ...academicYearOf(), isCurrent: true } });

        const [{ id: userId }] = await tx.$queryRaw<{ id: string }[]>`SELECT auth.find_or_create_user(${r.contactEmail}, ${r.contactPhone}, ${r.contactName}) AS id`;
        const membership =
          (await tx.schoolMembership.findUnique({ where: { schoolId_userId: { schoolId, userId } } })) ??
          (await tx.schoolMembership.create({ data: { schoolId, userId, status: "invited", profileType: "staff" } }));
        const owner = await tx.role.findUniqueOrThrow({ where: { schoolId_key: { schoolId, key: "super_admin" } } });
        await tx.membershipRole.createMany({ data: [{ schoolId, membershipId: membership.id, roleId: owner.id }], skipDuplicates: true });

        if (membership.status !== "invited") return null; // already accepted on an earlier run
        await tx.invitation.updateMany({ where: { membershipId: membership.id, acceptedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
        const token = randomToken(32);
        await tx.invitation.create({ data: { schoolId, membershipId: membership.id, tokenHash: new Uint8Array(sha256(token)), expiresAt: new Date(Date.now() + INVITE_TTL_MS) } });
        await this.audit.schoolAs(
          tx,
          schoolId,
          actor ? { type: "platform_staff", id: actor.staffId, label: actor.name, role: "platform_super_admin" } : { type: "system", id: null, label: "System" },
          { action: "school.provisioned", targetType: "school", targetId: schoolId, changes: { ownerEmail: r.contactEmail } },
          meta,
        );
        return token;
      });

      await this.platformDb.run(async (tx) => {
        await tx.schoolRegistration.update({ where: { id: registrationId }, data: { provisioningState: "completed" } });
        await this.audit.platform(tx, actor, { action: "school.provisioned", targetType: "school", targetId: schoolId, schoolId }, meta);
      });
      await this.memberships.bump(schoolId);

      if (token) {
        await this.delivery.send({
          kind: "invitation",
          channel: "email",
          to: r.contactEmail,
          subject: `Your School Management System workspace for ${r.schoolName} is ready`,
          body: `Accept your School Owner invitation within 72 hours: ${this.env.PUBLIC_APP_URL}/accept-invitation#token=${token}`,
        });
      }
      return { schoolId, invitationSent: !!token };
    } catch (err) {
      logger.error({ err, registrationId }, "provisioning failed");
      await this.platformDb.run((tx) =>
        tx.schoolRegistration.update({ where: { id: registrationId }, data: { provisioningState: "failed", provisioningError: "Provisioning failed; see server logs. Retry is safe." } }),
      );
      throw err;
    }
  }
}
