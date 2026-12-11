/**
 * SAMPLE DATA for the Platform Super Admin portal — DEVELOPMENT ONLY.
 * Schools, plans, prices and revenue are invented. Nothing here comes from a billing system.
 * Schools carry aggregate counts only; no individual student records exist at platform level.
 */
import { createRng } from "@/lib/utils";
import { SCHOOL_NAME } from "@/constants";
import type {
  AuditLog, BillingCycle, PlanId, PlatformActivity, PlatformSettings, PlatformUser, School, SchoolBoard, SchoolRegistration, SchoolStatus,
  SubscriptionPlan, SubscriptionStatus, SupportTicket,
} from "@/types";
import { atTime, daysFromToday, students } from "./db";

const rng = createRng(90210);

export const plans: SubscriptionPlan[] = [
  {
    id: "trial", name: "Free trial", tagline: "Explore every module for 30 days", priceAnnual: 0, priceMonthly: 0, billingCycles: ["Monthly"], trialDays: 30,
    limits: { students: 200, staff: 25, storageGb: 5, aiQueriesPerMonth: 500, branches: 1 },
    features: ["All core modules", "Sample data import", "Email support"], support: "Email (2 business days)",
  },
  {
    id: "basic", name: "Basic", tagline: "Core ERP for small schools", priceAnnual: 60000, priceMonthly: 5500, billingCycles: ["Annual", "Monthly"],
    limits: { students: 500, staff: 50, storageGb: 25, aiQueriesPerMonth: 2000, branches: 1 },
    features: ["Students, attendance & timetable", "Fees & receipts", "Parent app", "Email support"], support: "Email (1 business day)",
  },
  {
    id: "standard", name: "Standard", tagline: "Academics, finance and communication", priceAnnual: 150000, priceMonthly: 13500, billingCycles: ["Annual", "Monthly"],
    limits: { students: 1500, staff: 150, storageGb: 100, aiQueriesPerMonth: 10000, branches: 2 },
    features: ["Everything in Basic", "Examinations & report cards", "Transport & library", "SMS notifications", "Phone support"], support: "Phone & email (same day)",
    highlighted: true,
  },
  {
    id: "premium", name: "Premium", tagline: "AI learning and multi-campus operations", priceAnnual: 320000, priceMonthly: 29000, billingCycles: ["Annual", "Monthly"],
    limits: { students: 4000, staff: 400, storageGb: 500, aiQueriesPerMonth: 50000, branches: 5 },
    features: ["Everything in Standard", "AI study & teaching assistants", "HR & payroll", "Advanced analytics", "Priority support"], support: "Priority (4-hour response)",
  },
  {
    id: "enterprise", name: "Enterprise", tagline: "School groups and trusts", priceAnnual: null, priceMonthly: null, billingCycles: ["Annual"],
    limits: { students: null, staff: null, storageGb: null, aiQueriesPerMonth: null, branches: null },
    features: ["Everything in Premium", "Unlimited campuses", "Dedicated success manager", "Custom integrations", "Data residency options"], support: "Dedicated manager (1-hour response)",
  },
];
export const planById = (id: PlanId) => plans.find((p) => p.id === id)!;

const SCHOOL_DEF: [string, SchoolBoard, string, string][] = [
  ["Greenfield Public School", "CBSE", "Bengaluru", "Karnataka"],
  ["St. Joseph's Convent", "ICSE", "Chennai", "Tamil Nadu"],
  ["Vidya Niketan High School", "State Board", "Vijayawada", "Andhra Pradesh"],
  ["Delhi Modern School", "CBSE", "New Delhi", "Delhi"],
  ["Sunrise Public School", "CBSE", "Jaipur", "Rajasthan"],
  ["Harmony International", "IB", "Mumbai", "Maharashtra"],
  ["Kendriya Gyan Mandir", "CBSE", "Lucknow", "Uttar Pradesh"],
  ["Little Flower High School", "State Board", "Warangal", "Telangana"],
  ["Cambridge Heights Academy", "Cambridge", "Pune", "Maharashtra"],
  ["Sarada Vidyalaya", "State Board", "Kochi", "Kerala"],
  ["National Model School", "CBSE", "Bhopal", "Madhya Pradesh"],
  ["Holy Cross School", "ICSE", "Kolkata", "West Bengal"],
  ["Aditya Global School", "CBSE", "Visakhapatnam", "Andhra Pradesh"],
  ["Riverdale Academy", "Cambridge", "Gurugram", "Haryana"],
  ["Saraswati Shishu Mandir", "State Board", "Nagpur", "Maharashtra"],
  ["Bluebells School", "CBSE", "Chandigarh", "Chandigarh"],
  ["Oakridge Valley School", "IB", "Hyderabad", "Telangana"],
  ["Gurukul Residential School", "CBSE", "Dehradun", "Uttarakhand"],
  ["Mount Carmel School", "ICSE", "Ahmedabad", "Gujarat"],
  ["Navodaya Excellence School", "State Board", "Mysuru", "Karnataka"],
  ["Pinewood Junior College", "State Board", "Guntur", "Andhra Pradesh"],
  ["Lotus Valley School", "CBSE", "Noida", "Uttar Pradesh"],
];
const PLAN_CYCLE: PlanId[] = ["standard", "premium", "basic", "standard", "trial", "premium", "basic", "trial", "enterprise", "standard", "basic", "premium"];
const FIRST = ["Ramesh", "Sunita", "Arjun", "Kavitha", "Mohammed", "Neha", "Joseph", "Lakshmi", "Harpreet", "Deepa", "Sanjay", "Fatima"];
const LAST = ["Iyer", "Kapoor", "Rao", "Thomas", "Khan", "Desai", "Fernandes", "Reddy", "Singh", "Menon", "Patel", "Bose"];
const MODULES = ["Students", "Attendance", "Timetable", "Fees", "Examinations", "Transport", "Library", "HR", "Communication", "AI assistant"];

function subscriptionFor(planId: PlanId, i: number): School["subscription"] {
  const plan = planById(planId);
  const cycle: BillingCycle = planId === "trial" ? "Monthly" : i % 4 === 1 ? "Monthly" : "Annual";
  const status: SubscriptionStatus = planId === "trial" ? "Trialing" : i % 9 === 4 ? "Grace period" : i % 11 === 7 ? "Expired" : "Active";
  const renewsIn = planId === "trial" ? [3, 12, 21][i % 3]! : status === "Grace period" ? -4 : status === "Expired" ? -21 : rng.int(9, 330);
  const amount = planId === "trial" ? 0 : planId === "enterprise" ? 640000 : cycle === "Annual" ? plan.priceAnnual! : plan.priceMonthly!;
  return { planId, status, billingCycle: cycle, startedOn: daysFromToday(renewsIn - (cycle === "Annual" ? 365 : 30)), renewsOn: daysFromToday(renewsIn), amount, autoRenew: status === "Active" && i % 3 !== 2 };
}

function makeSchool(i: number, [name, board, city, state]: (typeof SCHOOL_DEF)[number]): School {
  const planId = PLAN_CYCLE[i % PLAN_CYCLE.length]!;
  const sub = subscriptionFor(planId, i);
  const status: SchoolStatus = planId === "trial" ? "Trial" : sub.status === "Expired" || i % 10 === 6 ? "Inactive" : "Active";
  const studentsN = planId === "trial" ? rng.int(80, 190) : rng.int(350, Math.min(planById(planId).limits.students ?? 5200, 5200));
  const admin = `${FIRST[i % FIRST.length]} ${LAST[(i * 5) % LAST.length]}`;
  return {
    id: `sch_${String(i + 1).padStart(3, "0")}`, name, code: `${name.split(" ").map((w) => w[0]).join("").slice(0, 4).toUpperCase()}-${city.slice(0, 3).toUpperCase()}-${String(i + 1).padStart(2, "0")}`,
    board, city, state, status, statusReason: status === "Inactive" ? (sub.status === "Expired" ? "Subscription expired" : "Deactivated at the school's request") : undefined,
    registeredOn: daysFromToday(-rng.int(40, 900)), lastActiveAt: atTime(-(status === "Inactive" ? rng.int(12, 60) : rng.int(0, 3)), `${rng.int(8, 19)}:${String(rng.int(0, 59)).padStart(2, "0")}`),
    admin: { name: admin, email: `admin@${name.toLowerCase().replace(/[^a-z]+/g, "").slice(0, 14)}.example.in`, phone: `98${rng.int(10000000, 99999999)}` },
    counts: { students: studentsN, teachers: Math.round(studentsN / 22), staff: Math.round(studentsN / 40), parents: Math.round(studentsN * 1.6) },
    subscription: sub,
    config: {
      academicYear: "2026-27", modules: MODULES.slice(0, planId === "basic" ? 4 : planId === "standard" ? 8 : 10), branches: planId === "enterprise" ? 6 : planId === "premium" ? 2 : 1,
      languages: ["English", ...(state === "Telangana" || state === "Andhra Pradesh" ? ["Telugu"] : ["Hindi"])], smsEnabled: planId !== "basic" && planId !== "trial",
      aiEnabled: planId === "premium" || planId === "enterprise" || planId === "trial", dataRegion: "India (Mumbai)",
    },
  };
}

export const schools: School[] = [
  {
    // The demo school used by every school portal in this build.
    id: "sch_aais", name: SCHOOL_NAME, code: "AAIS-HYD-01", board: "CBSE", city: "Hyderabad", state: "Telangana", status: "Active",
    registeredOn: daysFromToday(-620), lastActiveAt: atTime(0, "08:05"),
    admin: { name: "Vikram Reddy", email: "superadmin@aiacharya.edu.in", phone: "9000000001" },
    counts: { students: students.length + 1050, teachers: 96, staff: 58, parents: Math.round((students.length + 1050) * 1.6) },
    subscription: { planId: "premium", status: "Active", billingCycle: "Annual", startedOn: daysFromToday(-180), renewsOn: daysFromToday(185), amount: 320000, autoRenew: true },
    config: { academicYear: "2026-27", modules: MODULES, branches: 3, languages: ["English", "Telugu", "Hindi"], smsEnabled: true, aiEnabled: true, dataRegion: "India (Mumbai)" },
  },
  ...SCHOOL_DEF.map((d, i) => makeSchool(i, d)),
];

const REG_DEF: [string, SchoolBoard, string, string, PlanId, SchoolRegistration["status"]][] = [
  ["Sri Chaitanya Vidyalaya", "State Board", "Tirupati", "Andhra Pradesh", "standard", "Pending review"],
  ["Greenwood High", "ICSE", "Bengaluru", "Karnataka", "premium", "Pending review"],
  ["Little Lotus Montessori", "CBSE", "Pune", "Maharashtra", "trial", "Pending review"],
  ["Shanti Niketan Academy", "CBSE", "Patna", "Bihar", "basic", "Needs information"],
  ["Westbrook International", "IB", "Goa", "Goa", "enterprise", "Needs information"],
  ["Ankur Public School", "CBSE", "Indore", "Madhya Pradesh", "standard", "Approved"],
  ["Coastal Valley School", "State Board", "Mangaluru", "Karnataka", "basic", "Rejected"],
];
export const registrations: SchoolRegistration[] = REG_DEF.map(([schoolName, board, city, state, requestedPlan, status], i) => ({
  id: `reg_${i + 1}`, applicationNo: `REG-2026-${String(141 + i).padStart(4, "0")}`, schoolName, board, city, state,
  contactName: `${FIRST[(i + 3) % FIRST.length]} ${LAST[(i + 7) % LAST.length]}`, contactRole: i % 2 ? "Principal" : "Managing Trustee",
  contactEmail: `contact@${schoolName.toLowerCase().replace(/[^a-z]+/g, "").slice(0, 14)}.example.in`, contactPhone: `97${rng.int(10000000, 99999999)}`,
  studentsEstimate: rng.int(150, 2400), requestedPlan, submittedOn: daysFromToday(-[0, 1, 1, 4, 6, 12, 15][i]!), status,
  documents: [
    { name: "Board affiliation certificate", verified: status === "Approved" || i === 1 },
    { name: "Trust / society registration", verified: status === "Approved" },
    { name: "Authorised signatory ID", verified: status !== "Needs information" && status !== "Pending review" },
  ],
  reviewNote: status === "Needs information" ? "Affiliation certificate is unreadable. Please upload a clearer copy." : status === "Rejected" ? "Duplicate of an existing workspace." : status === "Approved" ? "Documents verified." : undefined,
  reviewedBy: status === "Pending review" ? undefined : "Nandini Rao", reviewedOn: status === "Pending review" ? undefined : daysFromToday(-[0, 0, 0, 2, 3, 10, 13][i]!),
}));

export const platformUsers: PlatformUser[] = [
  { id: "pu_1", name: "Nandini Rao", email: "platform@aiacharya.app", role: "Platform Super Admin", status: "Active", lastLogin: atTime(0, "08:30"), twoFactor: true },
  { id: "pu_2", name: "Karthik Subramanian", email: "karthik@aiacharya.app", role: "Support Agent", status: "Active", lastLogin: atTime(0, "09:12"), twoFactor: true },
  { id: "pu_3", name: "Ayesha Siddiqui", email: "ayesha@aiacharya.app", role: "Support Agent", status: "Active", lastLogin: atTime(-1, "17:40"), twoFactor: false },
  { id: "pu_4", name: "Rohan Mehta", email: "rohan@aiacharya.app", role: "Billing Manager", status: "Active", lastLogin: atTime(-2, "11:05"), twoFactor: true },
  { id: "pu_5", name: "Divya Pillai", email: "divya@aiacharya.app", role: "Onboarding Specialist", status: "Active", lastLogin: atTime(0, "07:58"), twoFactor: true },
  { id: "pu_6", name: "Imran Sheikh", email: "imran@aiacharya.app", role: "Support Agent", status: "Invited", twoFactor: false },
  { id: "pu_7", name: "Shreya Ghosh", email: "shreya@aiacharya.app", role: "Billing Manager", status: "Inactive", lastLogin: atTime(-64, "10:00"), twoFactor: true },
];

const TICKETS: [string, SupportTicket["category"], SupportTicket["priority"], SupportTicket["status"]][] = [
  ["SMS notifications delayed by several hours", "Technical", "Urgent", "In progress"],
  ["Invoice shows the wrong GST number", "Billing", "High", "Open"],
  ["Help importing last year's marks", "Onboarding", "Medium", "Waiting on school"],
  ["Request: export of all fee receipts", "Data request", "Medium", "Open"],
  ["Parent app login OTP not received", "Technical", "High", "Open"],
  ["Add Kannada as a report card language", "Feature request", "Low", "Open"],
  ["Upgrade from Basic to Standard", "Billing", "Medium", "Resolved"],
  ["Timetable clash warning is incorrect", "Technical", "Low", "Resolved"],
];
export const supportTickets: SupportTicket[] = TICKETS.map(([subject, category, priority, status], i) => {
  const s = schools[(i * 3 + 4) % schools.length]!;
  return {
    id: `tk_${i + 1}`, ticketNo: `SUP-${String(2380 + i)}`, schoolId: s.id, schoolName: s.name, subject, category, priority, status,
    createdAt: atTime(-[0, 1, 2, 3, 3, 6, 8, 11][i]!, `${rng.int(9, 18)}:${String(rng.int(0, 59)).padStart(2, "0")}`), updatedAt: atTime(-[0, 0, 1, 2, 3, 5, 7, 9][i]!, "16:20"),
    assignee: status === "Open" && i % 2 ? undefined : platformUsers[1 + (i % 2)]!.name,
  };
});

export const platformActivity: PlatformActivity[] = [
  { id: "pa_1", at: atTime(0, "09:02"), actor: "Divya Pillai", action: "Started onboarding call", target: "Little Lotus Montessori", category: "Registration" },
  { id: "pa_2", at: atTime(0, "08:41"), actor: "System", action: "New registration submitted", target: "Sri Chaitanya Vidyalaya", category: "Registration" },
  { id: "pa_3", at: atTime(-1, "18:15"), actor: "Rohan Mehta", action: "Renewed annual subscription", target: "Greenfield Public School", category: "Subscription" },
  { id: "pa_4", at: atTime(-1, "16:02"), actor: "Karthik Subramanian", action: "Escalated support ticket SUP-2380", target: "Delhi Modern School", category: "Support" },
  { id: "pa_5", at: atTime(-2, "12:30"), actor: "Nandini Rao", action: "Approved registration", target: "Ankur Public School", category: "Registration" },
  { id: "pa_6", at: atTime(-3, "10:10"), actor: "System", action: "Moved to grace period", target: schools.find((s) => s.subscription.status === "Grace period")?.name ?? "—", category: "Subscription" },
  { id: "pa_7", at: atTime(-4, "15:45"), actor: "Nandini Rao", action: "Enabled two-factor sign-in for all platform users", target: "Platform", category: "Security" },
];

export const platformAudit: AuditLog[] = [
  ...platformActivity.map((a, i) => ({ id: `pal_${i + 1}`, at: a.at, actor: a.actor, actorRole: a.actor === "System" ? "System" : platformUsers.find((u) => u.name === a.actor)?.role ?? "Platform", action: a.action, entity: a.category, details: a.target, ip: a.actor === "System" ? "—" : `10.20.${i}.${11 + i}` })),
  { id: "pal_8", at: atTime(-5, "09:00"), actor: "Nandini Rao", actorRole: "Platform Super Admin", action: "Signed in", entity: "Session", details: "Two-factor verified", ip: "10.20.0.4" },
  { id: "pal_9", at: atTime(-6, "14:22"), actor: "Rohan Mehta", actorRole: "Billing Manager", action: "Updated plan price", entity: "Plan", details: "Standard (annual): unchanged after review", ip: "10.20.1.9" },
];

export const platformSettings: PlatformSettings = {
  platformName: "AI Acharya", supportEmail: "support@aiacharya.example", supportPhone: "18004190000", defaultTrialDays: 30, gracePeriodDays: 15,
  renewalReminderDays: [30, 14, 7, 1], allowSelfRegistration: true, requireManualApproval: true, maintenanceMode: false, dataRegion: "India (Mumbai)",
};

/** Sample monthly recurring revenue (INR) for the last 12 months. Illustrative only. */
export const revenueTrend = Array.from({ length: 12 }, (_, i) => ({ monthOffset: i - 11, revenue: Math.round(1_350_000 + i * 62_000 + (i % 3) * 21_000) }));
