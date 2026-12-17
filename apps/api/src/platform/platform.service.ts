import { Injectable } from "@nestjs/common";
import { AuditService } from "../audit/audit.service";
import { Errors } from "../common/errors";
import type { RequestMeta } from "../common/request";
import type { Tx } from "../database/clients";
import { PlatformDb } from "../database/platform-db";
import { MessageDelivery } from "../delivery/delivery";
import { ProvisioningService } from "../onboarding/provisioning.service";
import { PlatformAuthService } from "../platform-auth/platform-auth.service";
import { Memberships } from "../sessions/memberships";
import { SessionStore } from "../sessions/session.store";
import type { LoadedSession, PlatformSession } from "../sessions/types";
import {
  BOARD,
  SCHOOL_STATUS,
  SUB_STATUS,
  TICKET_PRIORITY,
  TICKET_STATUS,
  invert,
  toActivity,
  toAuditLog,
  toPlan,
  toPlatformUser,
  toRegistration,
  toSchool,
  toTicket,
  type Counts,
  type SubscriptionWithPlan,
} from "./mappers";

const CURRENT = ["trialing", "active", "grace"] as const;
const DAY_MS = 86_400_000;

type StaffRole = PlatformSession["platformRole"];

@Injectable()
export class PlatformService {
  constructor(
    private readonly db: PlatformDb,
    private readonly audit: AuditService,
    private readonly provisioning: ProvisioningService,
    private readonly sessions: SessionStore,
    private readonly memberships: Memberships,
    private readonly platformAuth: PlatformAuthService,
    private readonly delivery: MessageDelivery,
  ) {}

  // ------------------------------------------------------------------ schools

  /** Aggregate counts per school (stats.school_counts: counts only, never records). */
  private async counts(tx: Tx): Promise<Map<string, Counts>> {
    const rows = await tx.$queryRaw<{ school_id: string; students: bigint; teachers: bigint; staff: bigint; parents: bigint; campuses: bigint }[]>`SELECT * FROM stats.school_counts()`;
    return new Map(rows.map((r) => [r.school_id, { students: Number(r.students), teachers: Number(r.teachers), staff: Number(r.staff), parents: Number(r.parents), campuses: Number(r.campuses) }]));
  }

  /** Latest subscription per school (current one when there is one). */
  private async subscriptions(tx: Tx, schoolIds?: string[]): Promise<Map<string, SubscriptionWithPlan>> {
    const subs = await tx.schoolSubscription.findMany({
      where: schoolIds ? { schoolId: { in: schoolIds } } : undefined,
      include: { planVersion: true },
      orderBy: { createdAt: "asc" },
    });
    const map = new Map<string, SubscriptionWithPlan>();
    for (const s of subs) {
      const prev = map.get(s.schoolId);
      const isCurrent = (CURRENT as readonly string[]).includes(s.status);
      if (!prev || isCurrent || !(CURRENT as readonly string[]).includes(prev.status)) map.set(s.schoolId, s);
    }
    return map;
  }

  async listSchools(q: { q?: string; status?: string; planId?: string }) {
    return this.db.run(async (tx) => {
      const status = q.status && q.status !== "All" ? invert(SCHOOL_STATUS)[q.status as "Active"] : undefined;
      const schools = await tx.school.findMany({
        where: {
          status,
          ...(q.q
            ? { OR: [{ name: { contains: q.q, mode: "insensitive" } }, { code: { contains: q.q, mode: "insensitive" } }, { city: { contains: q.q, mode: "insensitive" } }] }
            : {}),
        },
        orderBy: { name: "asc" },
        take: 500,
      });
      const [subs, counts] = [await this.subscriptions(tx, schools.map((s) => s.id)), await this.counts(tx)];
      return schools
        .map((s) => toSchool(s, subs.get(s.id), counts.get(s.id)))
        .filter((s) => !q.planId || q.planId === "All" || s.subscription.planId === q.planId);
    });
  }

  async getSchool(id: string) {
    return this.db.run(async (tx) => {
      const s = await tx.school.findUnique({ where: { id } });
      if (!s) throw Errors.notFound("School not found.");
      return toSchool(s, (await this.subscriptions(tx, [id])).get(id), (await this.counts(tx)).get(id));
    });
  }

  /** Deactivation ends every session of the school at once. */
  async setSchoolStatus(actor: LoadedSession<PlatformSession>, id: string, status: "Active" | "Inactive", reason: string, meta: RequestMeta) {
    const school = await this.db.run(async (tx) => {
      const before = await tx.school.findUnique({ where: { id } });
      if (!before) throw Errors.notFound("School not found.");
      const after = await tx.school.update({ where: { id }, data: { status: status === "Active" ? "active" : "inactive", statusReason: reason } });
      await this.audit.platform(
        tx,
        actor.data,
        { action: "school.status_changed", targetType: "school", targetId: id, schoolId: id, reason, changes: { from: before.status, to: after.status } },
        meta,
      );
      return after;
    });
    await this.memberships.bump(id);
    if (school.status === "inactive") await this.sessions.revokeSchool(id);
    return this.getSchool(id);
  }

  // ------------------------------------------------------------ registrations

  listRegistrations() {
    return this.db.run(async (tx) =>
      (await tx.schoolRegistration.findMany({ orderBy: { submittedAt: "desc" }, take: 500, include: { reviewedBy: { select: { fullName: true } } } })).map(toRegistration),
    );
  }

  async reviewRegistration(actor: LoadedSession<PlatformSession>, id: string, decision: "Approved" | "Rejected" | "Needs information", note: string, meta: RequestMeta) {
    if (decision === "Approved") {
      await this.provisioning.provision(id, actor.data, note || null, meta);
    } else {
      await this.db.run(async (tx) => {
        const r = await tx.schoolRegistration.findUnique({ where: { id } });
        if (!r) throw Errors.notFound("Registration not found.");
        if (r.status === "approved" || r.status === "rejected") throw Errors.conflict("This application has already been decided.");
        await tx.schoolRegistration.update({
          where: { id },
          data: { status: decision === "Rejected" ? "rejected" : "needs_information", reviewNote: note, reviewedById: actor.data.staffId, reviewedAt: new Date() },
        });
        await this.audit.platform(tx, actor.data, { action: `registration.${decision === "Rejected" ? "rejected" : "needs_information"}`, targetType: "school_registration", targetId: id, reason: note }, meta);
      });
    }
    return this.db.run(async (tx) => toRegistration(await tx.schoolRegistration.findUniqueOrThrow({ where: { id }, include: { reviewedBy: { select: { fullName: true } } } })));
  }

  async retryProvisioning(actor: LoadedSession<PlatformSession>, id: string, meta: RequestMeta) {
    const r = await this.db.run((tx) => tx.schoolRegistration.findUnique({ where: { id } }));
    if (!r) throw Errors.notFound("Registration not found.");
    if (r.status !== "approved") throw Errors.conflict("Only approved applications can be provisioned.");
    return this.provisioning.provision(id, actor.data, null, meta);
  }

  // ------------------------------------------------------ plans & subscriptions

  listPlans() {
    return this.db.run(async (tx) => {
      const plans = await tx.plan.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" }, include: { versions: { where: { effectiveFrom: { lte: new Date() } }, orderBy: { effectiveFrom: "desc" }, take: 1 } } });
      return plans.filter((p) => p.versions[0]).map((p) => toPlan(p, p.versions[0]));
    });
  }

  async listSubscriptionAlerts() {
    return this.db.run(async (tx) => {
      const settings = await tx.platformSetting.findUniqueOrThrow({ where: { id: 1 } });
      const window = Math.max(...settings.renewalReminderDays, 30);
      const schools = new Map((await tx.school.findMany({ select: { id: true, name: true } })).map((s) => [s.id, s.name]));
      const alerts = [];
      for (const [schoolId, s] of await this.subscriptions(tx)) {
        const days = Math.ceil((s.currentPeriodEnd.getTime() - Date.now()) / DAY_MS);
        const base = { id: `${s.id}`, schoolId, schoolName: schools.get(schoolId) ?? "", dueOn: s.currentPeriodEnd.toISOString().slice(0, 10) };
        if (s.status === "trialing" && days <= 14) alerts.push({ ...base, kind: "Trial ending", detail: `Trial ends in ${Math.max(0, days)} day(s)`, severity: days <= 3 ? "critical" : "warning" });
        else if (s.status === "active" && !s.autoRenew && days <= window) alerts.push({ ...base, kind: "Renewal due", detail: `Renews in ${Math.max(0, days)} day(s)`, severity: days <= 7 ? "warning" : "info" });
        else if (s.status === "grace") alerts.push({ ...base, kind: "Grace period", detail: `Grace period: renewal overdue`, severity: "critical" });
        else if (s.status === "expired" || s.status === "cancelled") alerts.push({ ...base, kind: "Expired", detail: "Subscription expired", severity: "critical" });
      }
      return alerts.sort((a, b) => a.dueOn.localeCompare(b.dueOn));
    });
  }

  // ------------------------------------------------------- overview & analytics

  async overview() {
    const [schools, alerts, registrations] = [await this.listSchools({}), await this.listSubscriptionAlerts(), await this.listRegistrations()];
    return this.db.run(async (tx) => {
      const staff = await tx.platformStaff.findMany({ select: { status: true } });
      const subscriptions = { Trialing: 0, Active: 0, "Grace period": 0, Expired: 0 } as Record<(typeof SUB_STATUS)[keyof typeof SUB_STATUS], number>;
      let monthly = 0;
      let annual = 0;
      for (const s of schools) {
        subscriptions[s.subscription.status] += 1;
        if (s.subscription.status === "Active" || s.subscription.status === "Grace period") {
          monthly += s.subscription.billingCycle === "Monthly" ? s.subscription.amount : s.subscription.amount / 12;
          annual += s.subscription.billingCycle === "Annual" ? s.subscription.amount : s.subscription.amount * 12;
        }
      }
      const recent = await tx.auditEvent.findMany({ where: { realm: "platform" }, orderBy: { occurredAt: "desc" }, take: 8 });
      const sum = (k: "students" | "teachers" | "staff" | "parents") => schools.reduce((n, s) => n + s.counts[k], 0);
      return {
        schools: { total: schools.length, active: schools.filter((s) => s.status === "Active").length, inactive: schools.filter((s) => s.status === "Inactive").length, trial: schools.filter((s) => s.status === "Trial").length },
        subscriptions,
        platformUsers: { total: staff.length, active: staff.filter((s) => s.status === "active").length },
        schoolUsers: { students: sum("students"), teachers: sum("teachers"), staff: sum("staff"), parents: sum("parents") },
        // Contract values of current subscriptions. No billing system is connected (Phase 3), so no trend yet.
        revenue: { monthly: Math.round(monthly), annual: Math.round(annual), trend: [] as { month: string; revenue: number }[] },
        recentRegistrations: registrations.slice(0, 5),
        recentActivity: recent.map(toActivity),
        alerts: alerts.slice(0, 6),
      };
    });
  }

  async analytics() {
    const schools = await this.listSchools({});
    return this.db.run(async (tx) => {
      const created = await tx.school.findMany({ select: { createdAt: true } });
      const months: { month: string; schools: number; newSchools: number }[] = [];
      const now = new Date();
      for (let i = 11; i >= 0; i--) {
        const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
        const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i + 1, 1));
        months.push({
          month: start.toLocaleString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" }),
          schools: created.filter((c) => c.createdAt < end).length,
          newSchools: created.filter((c) => c.createdAt >= start && c.createdAt < end).length,
        });
      }
      const plans = await this.listPlans();
      const tally = <K extends string>(keys: K[], pick: (s: (typeof schools)[number]) => K) => keys.map((k) => ({ k, n: schools.filter((s) => pick(s) === k).length }));
      const states = [...new Set(schools.map((s) => s.state))];
      return {
        growth: months,
        planMix: plans.map((p) => ({ planId: p.id, name: p.name, schools: schools.filter((s) => s.subscription.planId === p.id).length })),
        byBoard: tally(Object.values(BOARD), (s) => s.board).map(({ k, n }) => ({ board: k, schools: n })),
        byState: tally(states, (s) => s.state).map(({ k, n }) => ({ state: k, schools: n })).sort((a, b) => b.schools - a.schools),
        // Usage telemetry (active users, AI queries) is not collected yet; empty rather than invented.
        usage: [] as { month: string; activeUsers: number; aiQueries: number }[],
        churnRatePct: schools.length ? Math.round((schools.filter((s) => s.status === "Inactive").length / schools.length) * 1000) / 10 : 0,
        avgStudentsPerSchool: schools.length ? Math.round(schools.reduce((n, s) => n + s.counts.students, 0) / schools.length) : 0,
      };
    });
  }

  // -------------------------------------------------------------- platform team

  listPlatformUsers() {
    return this.db.run(async (tx) => (await tx.platformStaff.findMany({ orderBy: { fullName: "asc" } })).map(toPlatformUser));
  }

  async inviteStaff(actor: LoadedSession<PlatformSession>, input: { email: string; fullName: string; role: StaffRole }, meta: RequestMeta) {
    if (input.role === "super_admin" && actor.data.platformRole !== "super_admin") throw Errors.forbidden();
    const { staff, token } = await this.platformAuth.invite(actor, input, meta);
    await this.delivery.send({
      kind: "platform_invitation",
      channel: "email",
      to: input.email,
      subject: "You have been invited to the School Management System platform team",
      body: `Set your password within 72 hours with this one-time token: ${token}`,
    });
    return toPlatformUser(staff);
  }

  async updateStaff(actor: LoadedSession<PlatformSession>, id: string, patch: { status?: "active" | "disabled"; role?: StaffRole }, meta: RequestMeta) {
    if (id === actor.data.staffId) throw Errors.forbidden("You cannot change your own role or status.");
    const updated = await this.db.run(async (tx) => {
      const before = await tx.platformStaff.findUnique({ where: { id } });
      if (!before) throw Errors.notFound();
      if (patch.status === "active" && before.status === "invited") throw Errors.conflict("This person has not accepted their invitation yet.");
      const after = await tx.platformStaff.update({ where: { id }, data: patch });
      await this.audit.platform(tx, actor.data, { action: "platform.staff.updated", targetType: "platform_staff", targetId: id, changes: { from: { status: before.status, role: before.role }, to: patch } }, meta);
      return after;
    });
    // Any change of role or status ends their sessions; the next sign-in loads the new permissions.
    await this.sessions.revokePrincipal("platform", id);
    return toPlatformUser(updated);
  }

  // ----------------------------------------------------------------- support

  listSupportTickets() {
    return this.db.run(async (tx) =>
      (await tx.supportTicket.findMany({ orderBy: { updatedAt: "desc" }, take: 500, include: { school: { select: { name: true } }, assignee: { select: { fullName: true } } } })).map(toTicket),
    );
  }

  async updateTicket(actor: LoadedSession<PlatformSession>, id: string, patch: { status?: string; priority?: string; assignee?: string }, meta: RequestMeta) {
    return this.db.run(async (tx) => {
      const ticket = await tx.supportTicket.findUnique({ where: { id } });
      if (!ticket) throw Errors.notFound();
      let assigneeId: string | null | undefined;
      if (patch.assignee !== undefined) {
        if (patch.assignee === "") assigneeId = null;
        else {
          const staff = await tx.platformStaff.findFirst({ where: { OR: [{ fullName: patch.assignee }, { id: /^[0-9a-f-]{36}$/i.test(patch.assignee) ? patch.assignee : undefined }], status: "active" } });
          if (!staff) throw Errors.validation("Unknown assignee.");
          assigneeId = staff.id;
        }
      }
      const updated = await tx.supportTicket.update({
        where: { id },
        data: {
          status: patch.status ? invert(TICKET_STATUS)[patch.status as "Open"] : undefined,
          priority: patch.priority ? invert(TICKET_PRIORITY)[patch.priority as "Low"] : undefined,
          assigneeId,
        },
        include: { school: { select: { name: true } }, assignee: { select: { fullName: true } } },
      });
      await this.audit.platform(tx, actor.data, { action: "support.ticket_updated", targetType: "support_ticket", targetId: id, schoolId: ticket.schoolId, changes: patch }, meta);
      return toTicket(updated);
    });
  }

  // ------------------------------------------------------------- audit & settings

  listAuditLogs() {
    return this.db.run(async (tx) => (await tx.auditEvent.findMany({ orderBy: [{ occurredAt: "desc" }, { seq: "desc" }], take: 500 })).map(toAuditLog));
  }

  /** Recomputes every hash chain in the database. Returns counts and booleans only. */
  verifyAuditChains() {
    return this.db.run((tx) =>
      tx.$queryRaw<{ chain_key: string; events: bigint; valid: boolean; first_invalid_seq: bigint | null }[]>`SELECT * FROM audit.verify_chains()`.then((rows) =>
        rows.map((r) => ({ chain: r.chain_key.startsWith("school:") ? "school" : r.chain_key, events: Number(r.events), valid: r.valid, firstInvalidSeq: r.first_invalid_seq === null ? null : Number(r.first_invalid_seq) })),
      ),
    );
  }

  getSettings() {
    return this.db.run(async (tx) => {
      const { id: _id, updatedAt: _u, updatedById: _b, ...s } = await tx.platformSetting.findUniqueOrThrow({ where: { id: 1 } });
      return s;
    });
  }

  async updateSettings(actor: LoadedSession<PlatformSession>, patch: Record<string, unknown>, meta: RequestMeta) {
    await this.db.run(async (tx) => {
      await tx.platformSetting.update({ where: { id: 1 }, data: { ...patch, updatedById: actor.data.staffId } });
      await this.audit.platform(tx, actor.data, { action: "platform.settings_updated", targetType: "platform_settings", changes: patch }, meta);
    });
    return this.getSettings();
  }
}
