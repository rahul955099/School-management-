import { Inject, Injectable } from "@nestjs/common";
import { AuditService } from "../audit/audit.service";
import { Errors } from "../common/errors";
import type { RequestMeta } from "../common/request";
import { ENV, type Env } from "../config/env";
import type { Tx } from "../database/clients";
import { TenantDb } from "../database/tenant-db";
import { MessageDelivery } from "../delivery/delivery";
import { toAuditLog, toSubscription, BOARD, SCHOOL_STATUS, TICKET_CATEGORY, TICKET_PRIORITY, TICKET_STATUS, invert } from "../platform/mappers";
import { randomToken, sha256 } from "../security/crypto";
import { tenantOf } from "../sessions/decorators";
import { Memberships } from "../sessions/memberships";
import type { LoadedSession, SchoolSession } from "../sessions/types";

const INVITE_TTL_MS = 72 * 3600 * 1000;
const OWNER = "super_admin";

type S = LoadedSession<SchoolSession>;

/**
 * School administration for the signed-in school only. Every query runs in a tenant transaction
 * built from the session (tenantOf), so row-level security scopes it to that school; a record
 * id from another school is simply not found.
 */
@Injectable()
export class SchoolService {
  constructor(
    private readonly db: TenantDb,
    private readonly audit: AuditService,
    private readonly memberships: Memberships,
    private readonly delivery: MessageDelivery,
    @Inject(ENV) private readonly env: Env,
  ) {}

  // ------------------------------------------------------------------ profile

  profile(s: S) {
    return this.db.run(tenantOf(s.data), async (tx) => {
      const school = await tx.school.findFirstOrThrow();
      const settings = await tx.schoolSetting.findFirst();
      const sub = await tx.schoolSubscription.findFirst({ where: { status: { in: ["trialing", "active", "grace"] } }, include: { planVersion: true } });
      return {
        school: { id: school.id, name: school.name, code: school.code, board: BOARD[school.board], city: school.city, state: school.state, status: SCHOOL_STATUS[school.status], academicYear: school.academicYear },
        settings: settings && { address: settings.address, phone: settings.phone, email: settings.email, website: settings.website, timezone: settings.timezone },
        subscription: sub ? toSubscription(sub) : null,
      };
    });
  }

  async updateProfile(s: S, patch: { address?: string; phone?: string; email?: string; website?: string; timezone?: string }, meta: RequestMeta) {
    await this.db.run(tenantOf(s.data), async (tx) => {
      await tx.schoolSetting.update({ where: { schoolId: s.data.schoolId! }, data: patch });
      await this.audit.school(tx, s.data, { action: "school.profile_updated", targetType: "school", targetId: s.data.schoolId!, changes: patch }, meta);
    });
    return this.profile(s);
  }

  // --------------------------------------------------------------- onboarding

  onboarding(s: S) {
    return this.db.run(tenantOf(s.data), async (tx) => {
      const settings = await tx.schoolSetting.findFirstOrThrow();
      const flags = (settings.onboarding ?? {}) as Record<string, boolean>;
      const steps = [
        { key: "profile", label: "Complete the school profile (address and phone)", done: !!settings.address && !!settings.phone },
        { key: "academic_year", label: "Set up the academic year", done: (await tx.academicYear.count()) > 0 },
        { key: "campus", label: "Add your campuses / branches", done: (await tx.campus.count()) > 0 },
        { key: "roles_reviewed", label: "Review roles and permissions", done: !!flags.rolesReviewed },
        { key: "staff_invited", label: "Invite your staff", done: (await tx.schoolMembership.count()) > 1 },
      ];
      return { steps, completed: steps.filter((x) => x.done).length, total: steps.length };
    });
  }

  async markRolesReviewed(s: S, done: boolean, meta: RequestMeta) {
    await this.db.run(tenantOf(s.data), async (tx) => {
      const settings = await tx.schoolSetting.findFirstOrThrow();
      await tx.schoolSetting.update({ where: { schoolId: settings.schoolId }, data: { onboarding: { ...((settings.onboarding ?? {}) as object), rolesReviewed: done } } });
      await this.audit.school(tx, s.data, { action: "school.onboarding_updated", changes: { rolesReviewed: done } }, meta);
    });
    return this.onboarding(s);
  }

  academicYears(s: S) {
    return this.db.run(tenantOf(s.data), (tx) => tx.academicYear.findMany({ orderBy: { startsOn: "desc" } }));
  }

  async addAcademicYear(s: S, y: { name: string; startsOn: string; endsOn: string; isCurrent: boolean }, meta: RequestMeta) {
    if (y.endsOn <= y.startsOn) throw Errors.validation("The academic year must end after it starts.");
    return this.db.run(tenantOf(s.data), async (tx) => {
      if (y.isCurrent) await tx.academicYear.updateMany({ data: { isCurrent: false } });
      const row = await tx.academicYear.create({ data: { schoolId: s.data.schoolId!, name: y.name, startsOn: new Date(y.startsOn), endsOn: new Date(y.endsOn), isCurrent: y.isCurrent } });
      await this.audit.school(tx, s.data, { action: "school.academic_year_added", targetType: "academic_year", targetId: row.id, changes: y }, meta);
      return row;
    });
  }

  campuses(s: S) {
    return this.db.run(tenantOf(s.data), (tx) => tx.campus.findMany({ orderBy: [{ isPrimary: "desc" }, { name: "asc" }] }));
  }

  async addCampus(s: S, c: { name: string; city: string }, meta: RequestMeta) {
    return this.db.run(tenantOf(s.data), async (tx) => {
      const row = await tx.campus.create({ data: { schoolId: s.data.schoolId!, name: c.name, city: c.city } });
      await this.audit.school(tx, s.data, { action: "school.campus_added", targetType: "campus", targetId: row.id, changes: c }, meta);
      return row;
    });
  }

  // ------------------------------------------------------------------ members

  async members(s: S, q: { page: number; pageSize: number; q?: string }) {
    return this.db.run(tenantOf(s.data), async (tx) => {
      const where = q.q
        ? { user: { OR: [{ fullName: { contains: q.q, mode: "insensitive" as const } }, { email: { contains: q.q, mode: "insensitive" as const } }, { phoneE164: { contains: q.q } }] } }
        : {};
      const [total, rows] = await Promise.all([
        tx.schoolMembership.count({ where }),
        tx.schoolMembership.findMany({ where, include: { user: true, roles: { include: { role: true } } }, orderBy: { createdAt: "asc" }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
      ]);
      return {
        items: rows.map((m) => ({ id: m.id, userId: m.userId, name: m.user.fullName, email: m.user.email, phone: m.user.phoneE164, status: m.status, roles: m.roles.map((r) => r.role.key) })),
        total,
        page: q.page,
        pageSize: q.pageSize,
      };
    });
  }

  async invite(s: S, input: { fullName: string; email?: string; phone?: string; roleKey: string }, meta: RequestMeta) {
    if (input.roleKey === OWNER && !s.data.roles.includes(OWNER)) throw Errors.forbidden("Only the School Owner can invite another School Owner.");
    const token = randomToken(32);
    const membership = await this.db.run(tenantOf(s.data), async (tx) => {
      const role = await tx.role.findFirst({ where: { key: input.roleKey } });
      if (!role) throw Errors.validation("Unknown role.");
      const [{ id: userId }] = await tx.$queryRaw<{ id: string }[]>`SELECT auth.find_or_create_user(${input.email ?? null}, ${input.phone ?? null}, ${input.fullName}) AS id`;
      if (await tx.schoolMembership.findUnique({ where: { schoolId_userId: { schoolId: s.data.schoolId!, userId } } })) throw Errors.conflict("This person is already a member of your school.");
      const m = await tx.schoolMembership.create({ data: { schoolId: s.data.schoolId!, userId, status: "invited", profileType: ["student", "parent"].includes(input.roleKey) ? (input.roleKey === "student" ? "student" : "guardian") : "staff" } });
      await tx.membershipRole.create({ data: { schoolId: s.data.schoolId!, membershipId: m.id, roleId: role.id } });
      await tx.invitation.create({ data: { schoolId: s.data.schoolId!, membershipId: m.id, tokenHash: new Uint8Array(sha256(token)), expiresAt: new Date(Date.now() + INVITE_TTL_MS) } });
      await this.audit.school(tx, s.data, { action: "membership.invited", targetType: "school_membership", targetId: m.id, changes: { role: input.roleKey, email: input.email, phone: input.phone } }, meta);
      return m;
    });
    await this.delivery.send({
      kind: "invitation",
      channel: input.email ? "email" : "sms",
      to: (input.email ?? input.phone)!,
      subject: `You have been invited to ${s.data.schoolName} on School Management System`,
      body: `Accept within 72 hours: ${this.env.PUBLIC_APP_URL}/accept-invitation#token=${token}`,
    });
    return { id: membership.id, status: membership.status };
  }

  async setMemberRoles(s: S, membershipId: string, roleKeys: string[], meta: RequestMeta) {
    if (membershipId === s.data.membershipId) throw Errors.forbidden("You cannot change your own roles.");
    await this.db.run(tenantOf(s.data), async (tx) => {
      const m = await tx.schoolMembership.findUnique({ where: { id: membershipId }, include: { roles: { include: { role: true } } } });
      if (!m) throw Errors.notFound("Member not found.");
      const before = m.roles.map((r) => r.role.key);
      const touchesOwner = before.includes(OWNER) !== roleKeys.includes(OWNER);
      if (touchesOwner && !s.data.roles.includes(OWNER)) throw Errors.forbidden("Only the School Owner can grant or remove the School Owner role.");
      if (before.includes(OWNER) && !roleKeys.includes(OWNER)) await this.assertAnotherOwner(tx, membershipId);
      const roles = await tx.role.findMany({ where: { key: { in: roleKeys } } });
      if (roles.length !== new Set(roleKeys).size) throw Errors.validation("Unknown role.");
      await tx.membershipRole.deleteMany({ where: { membershipId } });
      await tx.membershipRole.createMany({ data: roles.map((r) => ({ schoolId: s.data.schoolId!, membershipId, roleId: r.id })) });
      await this.audit.school(tx, s.data, { action: "membership.roles_changed", targetType: "school_membership", targetId: membershipId, changes: { from: before, to: roleKeys } }, meta);
    });
    await this.memberships.bump(s.data.schoolId!);
  }

  async setMemberStatus(s: S, membershipId: string, status: "active" | "suspended", meta: RequestMeta) {
    if (membershipId === s.data.membershipId) throw Errors.forbidden("You cannot change your own status.");
    await this.db.run(tenantOf(s.data), async (tx) => {
      const m = await tx.schoolMembership.findUnique({ where: { id: membershipId }, include: { roles: { include: { role: true } } } });
      if (!m) throw Errors.notFound("Member not found.");
      if (m.status === "invited") throw Errors.conflict("This person has not accepted their invitation yet.");
      const owner = m.roles.some((r) => r.role.key === OWNER);
      if (owner && !s.data.roles.includes(OWNER)) throw Errors.forbidden("Only the School Owner can change another School Owner.");
      if (owner && status === "suspended") await this.assertAnotherOwner(tx, membershipId);
      await tx.schoolMembership.update({ where: { id: membershipId }, data: { status } });
      await this.audit.school(tx, s.data, { action: "membership.status_changed", targetType: "school_membership", targetId: membershipId, changes: { from: m.status, to: status } }, meta);
    });
    // Sessions of the member revalidate on their next request and end if the membership is suspended.
    await this.memberships.bump(s.data.schoolId!);
  }

  private async assertAnotherOwner(tx: Tx, excludingMembershipId: string) {
    const others = await tx.membershipRole.count({ where: { role: { key: OWNER }, membershipId: { not: excludingMembershipId }, membership: { status: "active" } } });
    if (others === 0) throw Errors.conflict("A school must keep at least one active School Owner.");
  }

  // -------------------------------------------------------- roles & permissions

  roles(s: S) {
    return this.db.run(tenantOf(s.data), async (tx) =>
      (await tx.role.findMany({ include: { permissions: true }, orderBy: { name: "asc" } })).map((r) => ({
        id: r.id,
        key: r.key,
        name: r.name,
        description: r.description,
        isSystem: r.isSystem,
        permissions: r.permissions.map((p) => p.permissionKey).sort(),
      })),
    );
  }

  /** The permissions a school role may hold (platform permissions are never offered). */
  permissionCatalogue(s: S) {
    return this.db.run(tenantOf(s.data), (tx) => tx.permission.findMany({ where: { scope: { in: ["school", "driver"] } }, orderBy: [{ groupName: "asc" }, { key: "asc" }] }));
  }

  async setRolePermissions(s: S, roleId: string, keys: string[], meta: RequestMeta) {
    await this.db.run(tenantOf(s.data), async (tx) => {
      const role = await tx.role.findUnique({ where: { id: roleId }, include: { permissions: true } });
      if (!role) throw Errors.notFound("Role not found.");
      if (role.key === OWNER) throw Errors.forbidden("The School Owner role always has every school permission.");
      const known = await tx.permission.findMany({ where: { key: { in: keys }, scope: { in: ["school", "driver"] } } });
      if (known.length !== new Set(keys).size) throw Errors.validation("Unknown or platform-only permission.");
      if (keys.includes("permissions.manage") && !s.data.roles.includes(OWNER)) throw Errors.forbidden("Only the School Owner can grant permission management.");
      await tx.rolePermission.deleteMany({ where: { roleId } });
      await tx.rolePermission.createMany({ data: keys.map((permissionKey) => ({ schoolId: s.data.schoolId!, roleId, permissionKey })) });
      await this.audit.school(tx, s.data, { action: "role.permissions_changed", targetType: "role", targetId: roleId, changes: { role: role.key, from: role.permissions.map((p) => p.permissionKey).sort(), to: [...keys].sort() } }, meta);
    });
    await this.memberships.bump(s.data.schoolId!);
    return this.roles(s);
  }

  // --------------------------------------------------------- audit & support

  auditLogs(s: S) {
    return this.db.run(tenantOf(s.data), async (tx) => (await tx.auditEvent.findMany({ orderBy: [{ occurredAt: "desc" }, { seq: "desc" }], take: 500 })).map(toAuditLog));
  }

  tickets(s: S) {
    return this.db.run(tenantOf(s.data), async (tx) =>
      (await tx.supportTicket.findMany({ orderBy: { createdAt: "desc" } })).map((t) => ({
        id: t.id,
        ticketNo: t.ticketNo,
        subject: t.subject,
        category: TICKET_CATEGORY[t.category],
        priority: TICKET_PRIORITY[t.priority],
        status: TICKET_STATUS[t.status],
        createdAt: t.createdAt.toISOString(),
        updatedAt: t.updatedAt.toISOString(),
      })),
    );
  }

  async raiseTicket(s: S, t: { subject: string; category: string; priority: string }, meta: RequestMeta) {
    return this.db.run(tenantOf(s.data), async (tx) => {
      const row = await tx.supportTicket.create({
        data: {
          ticketNo: `TCK-${Date.now().toString(36).toUpperCase()}-${randomToken(3).toUpperCase()}`,
          schoolId: s.data.schoolId!,
          subject: t.subject,
          category: invert(TICKET_CATEGORY)[t.category as "Billing"],
          priority: invert(TICKET_PRIORITY)[t.priority as "Low"],
          createdByMembershipId: s.data.membershipId,
        },
      });
      await this.audit.school(tx, s.data, { action: "support.ticket_raised", targetType: "support_ticket", targetId: row.id }, meta);
      return { id: row.id, ticketNo: row.ticketNo, status: TICKET_STATUS[row.status] };
    });
  }
}
