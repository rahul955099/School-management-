/**
 * Database rows → the response shapes apps/web already renders (src/types/index.ts:
 * School, SchoolRegistration, SubscriptionPlan, PlatformUser, SupportTicket, AuditLog…).
 */
import type { AuditEvent, Plan, PlanVersion, PlatformStaff, School, SchoolRegistration, SchoolSubscription, SupportTicket } from "../generated/prisma/client";

export const BOARD = { cbse: "CBSE", icse: "ICSE", state_board: "State Board", ib: "IB", cambridge: "Cambridge" } as const;
export const BOARD_IN = Object.fromEntries(Object.entries(BOARD).map(([k, v]) => [v, k])) as Record<(typeof BOARD)[keyof typeof BOARD], keyof typeof BOARD>;
export const SCHOOL_STATUS = { active: "Active", inactive: "Inactive", trial: "Trial" } as const;
export const SUB_STATUS = { trialing: "Trialing", active: "Active", grace: "Grace period", expired: "Expired", cancelled: "Expired" } as const;
export const CYCLE = { annual: "Annual", monthly: "Monthly" } as const;
export const REG_STATUS = { pending_review: "Pending review", needs_information: "Needs information", approved: "Approved", rejected: "Rejected" } as const;
export const STAFF_ROLE = { super_admin: "Platform Super Admin", support: "Support Agent", billing: "Billing Manager", onboarding: "Onboarding Specialist" } as const;
export const STAFF_STATUS = { invited: "Invited", active: "Active", disabled: "Inactive" } as const;
export const TICKET_CATEGORY = { billing: "Billing", technical: "Technical", onboarding: "Onboarding", data_request: "Data request", feature_request: "Feature request" } as const;
export const TICKET_PRIORITY = { low: "Low", medium: "Medium", high: "High", urgent: "Urgent" } as const;
export const TICKET_STATUS = { open: "Open", in_progress: "In progress", waiting_on_school: "Waiting on school", resolved: "Resolved" } as const;

export const invert = <T extends Record<string, string>>(m: T) => Object.fromEntries(Object.entries(m).map(([k, v]) => [v, k])) as { [V in T[keyof T]]: keyof T };

const rupees = (paise: bigint | null) => (paise === null ? null : Number(paise) / 100);
const day = (d: Date) => d.toISOString().slice(0, 10);

export type Counts = { students: number; teachers: number; staff: number; parents: number; campuses: number };
export type SubscriptionWithPlan = SchoolSubscription & { planVersion: PlanVersion };

export function toSubscription(s: SubscriptionWithPlan) {
  return {
    planId: s.planVersion.planId,
    status: SUB_STATUS[s.status],
    billingCycle: CYCLE[s.billingCycle],
    startedOn: day(s.currentPeriodStart),
    renewsOn: day(s.currentPeriodEnd),
    amount: rupees(s.amountPaise) ?? 0,
    autoRenew: s.autoRenew,
  };
}

export function toSchool(s: School, sub: SubscriptionWithPlan | undefined, counts: Counts | undefined) {
  return {
    id: s.id,
    name: s.name,
    code: s.code,
    board: BOARD[s.board],
    city: s.city,
    state: s.state,
    status: SCHOOL_STATUS[s.status],
    statusReason: s.statusReason ?? undefined,
    registeredOn: day(s.createdAt),
    lastActiveAt: (s.lastActiveAt ?? s.createdAt).toISOString(),
    admin: { name: s.contactName, email: s.contactEmail, phone: s.contactPhone },
    // Aggregates from stats.school_counts(): the platform never reads member records.
    counts: { students: counts?.students ?? 0, teachers: counts?.teachers ?? 0, staff: counts?.staff ?? 0, parents: counts?.parents ?? 0 },
    subscription: sub
      ? toSubscription(sub)
      : ({ planId: "trial", status: "Expired", billingCycle: "Monthly", startedOn: day(s.createdAt), renewsOn: day(s.createdAt), amount: 0, autoRenew: false } as const),
    config: {
      academicYear: s.academicYear,
      modules: s.modules,
      branches: counts?.campuses ?? 0,
      languages: s.languages,
      smsEnabled: s.smsEnabled,
      aiEnabled: s.aiEnabled,
      dataRegion: s.dataRegion,
    },
  };
}

export function toPlan(p: Plan, v: PlanVersion) {
  const limits = v.limits as Record<string, number | null>;
  return {
    id: p.id,
    name: p.name,
    tagline: p.tagline,
    priceAnnual: rupees(v.priceAnnualPaise),
    priceMonthly: rupees(v.priceMonthlyPaise),
    billingCycles: p.billingCycles.map((c) => CYCLE[c]),
    trialDays: p.trialDays ?? undefined,
    limits: {
      students: limits.students ?? null,
      staff: limits.staff ?? null,
      storageGb: limits.storageGb ?? null,
      aiQueriesPerMonth: limits.aiQueriesPerMonth ?? null,
      branches: limits.branches ?? null,
    },
    features: v.features,
    support: p.support,
    highlighted: p.highlighted || undefined,
  };
}

export function toRegistration(r: SchoolRegistration & { reviewedBy?: { fullName: string } | null }) {
  return {
    id: r.id,
    applicationNo: r.applicationNo,
    schoolName: r.schoolName,
    board: BOARD[r.board],
    city: r.city,
    state: r.state,
    contactName: r.contactName,
    contactRole: r.contactRole,
    contactEmail: r.contactEmail,
    contactPhone: r.contactPhone,
    studentsEstimate: r.studentsEstimate,
    requestedPlan: r.requestedPlanId,
    submittedOn: r.submittedAt.toISOString(),
    status: REG_STATUS[r.status],
    documents: (r.documents as { name: string; verified: boolean }[]) ?? [],
    reviewNote: r.reviewNote ?? undefined,
    reviewedBy: r.reviewedBy?.fullName,
    reviewedOn: r.reviewedAt?.toISOString(),
    schoolId: r.schoolId ?? undefined,
    provisioning: r.provisioningState,
  };
}

export function toPlatformUser(s: PlatformStaff) {
  return {
    id: s.id,
    name: s.fullName,
    email: s.email,
    role: STAFF_ROLE[s.role],
    status: STAFF_STATUS[s.status],
    lastLogin: s.lastLoginAt?.toISOString(),
    twoFactor: !!s.totpEnrolledAt,
  };
}

export function toTicket(t: SupportTicket & { school: { name: string }; assignee: { fullName: string } | null }) {
  return {
    id: t.id,
    ticketNo: t.ticketNo,
    schoolId: t.schoolId,
    schoolName: t.school.name,
    subject: t.subject,
    category: TICKET_CATEGORY[t.category],
    priority: TICKET_PRIORITY[t.priority],
    status: TICKET_STATUS[t.status],
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
    assignee: t.assignee?.fullName,
  };
}

export function toAuditLog(e: AuditEvent) {
  return {
    id: e.id,
    at: e.occurredAt.toISOString(),
    actor: e.actorLabel,
    actorRole: e.actorRole ?? e.actorType,
    action: e.action,
    entity: e.targetType ? `${e.targetType}${e.targetId ? ` ${e.targetId}` : ""}` : "",
    details: [e.outcome !== "success" ? e.outcome.toUpperCase() : null, e.reason, e.changes ? JSON.stringify(e.changes) : null].filter(Boolean).join(" · "),
    ip: e.ip ?? "",
  };
}

const CATEGORY: [RegExp, "School" | "Subscription" | "Registration" | "Support" | "Security" | "Settings"][] = [
  [/^platform\.(auth|staff)/, "Security"],
  [/registration|provision/, "Registration"],
  [/subscription|plan/, "Subscription"],
  [/ticket|support/, "Support"],
  [/settings/, "Settings"],
];

export function toActivity(e: AuditEvent) {
  return {
    id: e.id,
    at: e.occurredAt.toISOString(),
    actor: e.actorLabel,
    action: e.action,
    target: e.targetType ? `${e.targetType} ${e.targetId ?? ""}`.trim() : "",
    category: CATEGORY.find(([re]) => re.test(e.action))?.[1] ?? "School",
  };
}
