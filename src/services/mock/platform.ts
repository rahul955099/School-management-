/**
 * MOCK platform administration service — DEVELOPMENT ONLY.
 * Operates on in-memory sample data (reset on reload). No payments are processed and no
 * email or SMS is sent. Every method simulates the server-side role check.
 */
import { addMonths, format } from "date-fns";
import type { PlanId, School, SchoolBoard, SubscriptionAlert, SubscriptionStatus } from "@/types";
import { uid } from "@/lib/utils";
import { ServiceError, type PlatformService } from "../contracts";
import { clone, delay, notFound, requireCaller } from "./helpers";
import { TODAY, daysFromToday, iso } from "./data/db";
import { planById, plans, platformActivity, platformAudit, platformSettings, platformUsers, registrations, revenueTrend, schools, supportTickets } from "./data/platform";

const caller = () => requireCaller("platform_super_admin");

function audit(action: string, entity: string, details: string) {
  const u = caller();
  const at = new Date().toISOString();
  platformAudit.unshift({ id: uid("pal"), at, actor: u.name, actorRole: "Platform Super Admin", action, entity, details, ip: "mock" });
  platformActivity.unshift({ id: uid("pa"), at, actor: u.name, action, target: details, category: entity === "Registration" ? "Registration" : entity === "Settings" ? "Settings" : "School" });
}

/** Monthly-equivalent revenue of paid, non-expired subscriptions (sample figures). */
function monthlyRevenue() {
  return schools
    .filter((s) => s.subscription.planId !== "trial" && s.subscription.status !== "Expired" && s.status !== "Inactive")
    .reduce((sum, s) => sum + (s.subscription.billingCycle === "Annual" ? s.subscription.amount / 12 : s.subscription.amount), 0);
}

function alerts(): SubscriptionAlert[] {
  const out: SubscriptionAlert[] = [];
  const days = (d: string) => Math.round((new Date(d).getTime() - TODAY.getTime()) / 86_400_000);
  for (const s of schools) {
    const sub = s.subscription;
    const d = days(sub.renewsOn);
    if (sub.status === "Trialing" && d <= 14) out.push({ id: `al_${s.id}`, schoolId: s.id, schoolName: s.name, kind: "Trial ending", detail: `Trial ends in ${d} day${d === 1 ? "" : "s"}; no paid plan selected.`, dueOn: sub.renewsOn, severity: d <= 5 ? "warning" : "info" });
    else if (sub.status === "Grace period") out.push({ id: `al_${s.id}`, schoolId: s.id, schoolName: s.name, kind: "Grace period", detail: `Renewal overdue by ${-d} days. Access continues until the grace period ends.`, dueOn: daysFromToday(platformSettings.gracePeriodDays + d), severity: "critical" });
    else if (sub.status === "Expired") out.push({ id: `al_${s.id}`, schoolId: s.id, schoolName: s.name, kind: "Expired", detail: "Subscription expired. The workspace is read-only.", dueOn: sub.renewsOn, severity: "critical" });
    else if (sub.status === "Active" && d <= 30 && !sub.autoRenew) out.push({ id: `al_${s.id}`, schoolId: s.id, schoolName: s.name, kind: "Renewal due", detail: `Renews in ${d} days; auto-renew is off.`, dueOn: sub.renewsOn, severity: "warning" });
  }
  const rank = { critical: 0, warning: 1, info: 2 } as const;
  return out.sort((a, b) => rank[a.severity] - rank[b.severity] || a.dueOn.localeCompare(b.dueOn));
}

const countBy = <K extends string>(keys: readonly K[], get: (s: School) => K) => Object.fromEntries(keys.map((k) => [k, schools.filter((s) => get(s) === k).length])) as Record<K, number>;

export const mockPlatformService: PlatformService = {
  async overview() {
    caller();
    await delay();
    const monthly = Math.round(monthlyRevenue());
    const last = revenueTrend[revenueTrend.length - 1]!.revenue;
    const sum = (k: keyof School["counts"]) => schools.reduce((n, s) => n + s.counts[k], 0);
    const st = countBy(["Active", "Inactive", "Trial"] as const, (s) => s.status);
    return clone({
      schools: { total: schools.length, active: st.Active, inactive: st.Inactive, trial: st.Trial },
      subscriptions: countBy<SubscriptionStatus>(["Trialing", "Active", "Grace period", "Expired"], (s) => s.subscription.status),
      platformUsers: { total: platformUsers.length, active: platformUsers.filter((u) => u.status === "Active").length },
      schoolUsers: { students: sum("students"), teachers: sum("teachers"), staff: sum("staff"), parents: sum("parents") },
      revenue: {
        monthly,
        annual: monthly * 12,
        trend: revenueTrend.map((r) => ({ month: format(addMonths(TODAY, r.monthOffset), "MMM yy"), revenue: Math.round((r.revenue / last) * monthly) })),
      },
      recentRegistrations: [...registrations].sort((a, b) => b.submittedOn.localeCompare(a.submittedOn)).slice(0, 5),
      recentActivity: platformActivity.slice(0, 6),
      alerts: alerts().slice(0, 6),
    });
  },
  async listSchools(query = {}) {
    caller();
    await delay();
    const q = query.q?.trim().toLowerCase();
    return clone(
      schools.filter(
        (s) =>
          (!query.status || query.status === "All" || s.status === query.status) &&
          (!query.planId || query.planId === "All" || s.subscription.planId === query.planId) &&
          (!q || [s.name, s.code, s.city, s.state, s.admin.name].some((v) => v.toLowerCase().includes(q))),
      ),
    );
  },
  async getSchool(id) {
    caller();
    await delay(150, 350);
    const s = schools.find((x) => x.id === id);
    if (!s) notFound("School");
    return clone(s);
  },
  async setSchoolStatus(id, status, reason) {
    caller();
    await delay(400, 800);
    const s = schools.find((x) => x.id === id);
    if (!s) notFound("School");
    if (!reason.trim()) throw new ServiceError("VALIDATION", "Give a reason for this change.");
    if (status === "Active" && s.subscription.status === "Expired") throw new ServiceError("CONFLICT", "This school's subscription has expired. Renew it before reactivating the workspace.");
    s.status = status === "Active" && s.subscription.status === "Trialing" ? "Trial" : status;
    s.statusReason = status === "Inactive" ? reason.trim() : undefined;
    audit(status === "Active" ? "Activated school" : "Deactivated school", "School", `${s.name}: ${reason.trim()}`);
    return clone(s);
  },
  async listRegistrations() {
    caller();
    await delay();
    return clone([...registrations].sort((a, b) => b.submittedOn.localeCompare(a.submittedOn)));
  },
  async reviewRegistration(id, decision, note) {
    const u = caller();
    await delay(500, 900);
    const r = registrations.find((x) => x.id === id);
    if (!r) notFound("Registration");
    if (r.status === "Approved" || r.status === "Rejected") throw new ServiceError("CONFLICT", "This application has already been decided.");
    if ((decision === "Rejected" || decision === "Needs information") && !note.trim()) throw new ServiceError("VALIDATION", "Add a note for the applicant.");
    r.status = decision;
    r.reviewNote = note.trim() || undefined;
    r.reviewedBy = u.name;
    r.reviewedOn = iso(new Date());
    if (decision === "Approved") {
      // Creates a trial workspace in the sample data. In production this would provision a tenant and invite the contact.
      const plan = planById("trial");
      const school: School = {
        id: uid("sch"), name: r.schoolName, code: `${r.schoolName.split(" ").map((w) => w[0]).join("").slice(0, 4).toUpperCase()}-NEW`, board: r.board, city: r.city, state: r.state,
        status: "Trial", registeredOn: iso(new Date()), lastActiveAt: iso(new Date()),
        admin: { name: r.contactName, email: r.contactEmail, phone: r.contactPhone },
        counts: { students: 0, teachers: 0, staff: 0, parents: 0 },
        subscription: { planId: "trial", status: "Trialing", billingCycle: "Monthly", startedOn: iso(new Date()), renewsOn: daysFromToday(plan.trialDays ?? 30), amount: 0, autoRenew: false },
        config: { academicYear: "2026-27", modules: ["Students", "Attendance", "Timetable", "Fees"], branches: 1, languages: ["English"], smsEnabled: false, aiEnabled: true, dataRegion: platformSettings.dataRegion },
      };
      schools.push(school);
      r.schoolId = school.id;
    }
    audit(`Registration ${decision.toLowerCase()}`, "Registration", r.schoolName);
    return clone(r);
  },
  async listPlans() {
    caller();
    await delay(150, 350);
    return clone(plans);
  },
  async listSubscriptionAlerts() {
    caller();
    await delay(150, 350);
    return clone(alerts());
  },
  async listPlatformUsers() {
    caller();
    await delay();
    return clone(platformUsers);
  },
  async analytics() {
    caller();
    await delay();
    const months = Array.from({ length: 12 }, (_, i) => addMonths(TODAY, i - 11));
    const growth = months.map((m, i) => {
      const end = new Date(m.getFullYear(), m.getMonth() + 1, 0).toISOString();
      const total = schools.filter((s) => s.registeredOn <= end).length;
      const prev = i === 0 ? total : schools.filter((s) => s.registeredOn <= new Date(m.getFullYear(), m.getMonth(), 0).toISOString()).length;
      return { month: format(m, "MMM yy"), schools: total, newSchools: Math.max(0, total - prev) };
    });
    const states = [...new Set(schools.map((s) => s.state))];
    const students = schools.reduce((n, s) => n + s.counts.students, 0);
    return clone({
      growth,
      planMix: plans.map((p) => ({ planId: p.id as PlanId, name: p.name, schools: schools.filter((s) => s.subscription.planId === p.id).length })),
      byBoard: (["CBSE", "ICSE", "State Board", "IB", "Cambridge"] as SchoolBoard[]).map((board) => ({ board, schools: schools.filter((s) => s.board === board).length })),
      byState: states.map((state) => ({ state, schools: schools.filter((s) => s.state === state).length })).sort((a, b) => b.schools - a.schools).slice(0, 8),
      usage: months.map((m, i) => ({ month: format(m, "MMM yy"), activeUsers: 18_000 + i * 1_450 + (i % 4) * 600, aiQueries: 52_000 + i * 6_800 + (i % 3) * 2_100 })),
      churnRatePct: 2.4,
      avgStudentsPerSchool: Math.round(students / schools.length),
    });
  },
  async listSupportTickets() {
    caller();
    await delay();
    return clone(supportTickets);
  },
  async updateTicket(id, patch) {
    caller();
    await delay(300, 600);
    const t = supportTickets.find((x) => x.id === id);
    if (!t) notFound("Ticket");
    Object.assign(t, patch, { updatedAt: iso(new Date()) });
    audit("Updated support ticket", "Support", `${t.ticketNo}: ${Object.entries(patch).map(([k, v]) => `${k} → ${v}`).join(", ")}`);
    return clone(t);
  },
  async listAuditLogs() {
    caller();
    await delay();
    return clone(platformAudit);
  },
  async getSettings() {
    caller();
    await delay(150, 350);
    return clone(platformSettings);
  },
  async updateSettings(patch) {
    caller();
    await delay(400, 700);
    if (patch.defaultTrialDays !== undefined && (patch.defaultTrialDays < 7 || patch.defaultTrialDays > 90)) throw new ServiceError("VALIDATION", "Trial length must be between 7 and 90 days.");
    if (patch.gracePeriodDays !== undefined && (patch.gracePeriodDays < 0 || patch.gracePeriodDays > 60)) throw new ServiceError("VALIDATION", "Grace period must be between 0 and 60 days.");
    Object.assign(platformSettings, patch);
    audit("Updated platform settings", "Settings", Object.keys(patch).join(", "));
    return clone(platformSettings);
  },
};
