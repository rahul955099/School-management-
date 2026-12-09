import { addDays, format, parseISO, subMonths } from "date-fns";
import { average, uid } from "@/lib/utils";
import { ROLE_PERMISSIONS } from "@/constants/permissions";
import type { Payment, Role, TimetableSlot } from "@/types";
import { ServiceError, type AdminService, type FeeService, type FinanceService } from "../contracts";
import { clone, createCollection, delay, notFound } from "./helpers";
import {
  TODAY, admissions, budgets, classById, classes, exams, feeStructures, invoices, leaveRequests, payments, staff, students,
  subjects, teacherById, teachers, timetable, transactions,
} from "./data/db";
import {
  activities, auditLogs, bookIssues, books, drivers, events, inventory, messageTemplates, routes, schoolProfile, userAccounts, vehicles,
} from "./data/static";
import { markFor } from "./academic";

const netOf = (i: (typeof invoices)[number]) => i.amount - i.discount;
const isOverdue = (i: (typeof invoices)[number]) => i.status !== "Paid" && i.status !== "Waived" && parseISO(i.dueDate) < TODAY;

function refreshStatus(i: (typeof invoices)[number]) {
  if (i.status === "Waived") return;
  const due = netOf(i);
  i.status = i.paid >= due ? "Paid" : parseISO(i.dueDate) < TODAY ? "Overdue" : i.paid > 0 ? "Partially Paid" : "Pending";
}
invoices.forEach((i) => { if (i.status === "Pending" && isOverdue(i)) i.status = "Overdue"; });

// ---------------- Fees ----------------
export const mockFeeService: FeeService = {
  async listInvoices(filter) {
    await delay();
    return clone(filter?.studentId ? invoices.filter((i) => i.studentId === filter.studentId) : invoices);
  },
  async listPayments(filter) {
    await delay();
    const list = filter?.studentId ? payments.filter((p) => p.studentId === filter.studentId) : payments;
    return clone([...list].sort((a, b) => b.paidAt.localeCompare(a.paidAt)));
  },
  async summary() {
    await delay();
    const collected = payments.reduce((a, p) => a + p.amount, 0);
    const outstanding = invoices.filter((i) => i.status !== "Paid" && i.status !== "Waived");
    const pending = outstanding.filter((i) => !isOverdue(i)).reduce((a, i) => a + netOf(i) - i.paid, 0);
    const overdue = outstanding.filter(isOverdue).reduce((a, i) => a + netOf(i) - i.paid, 0);
    const billed = invoices.reduce((a, i) => a + netOf(i), 0);
    const byGrade = Array.from({ length: 12 }, (_, g) => {
      const inv = invoices.filter((i) => i.className.startsWith(`${g + 1}-`));
      return { grade: `G${g + 1}`, collected: inv.reduce((a, i) => a + i.paid, 0), pending: inv.reduce((a, i) => a + netOf(i) - i.paid, 0) };
    });
    const monthly = Array.from({ length: 9 }, (_, k) => {
      const m = subMonths(TODAY, 8 - k);
      const key = format(m, "yyyy-MM");
      return { month: format(m, "MMM"), collected: payments.filter((p) => p.paidAt.startsWith(key)).reduce((a, p) => a + p.amount, 0) };
    });
    const methods = ["UPI", "Net Banking", "Card", "Cash", "Cheque"].map((method) => ({ method, amount: payments.filter((p) => p.method === method).reduce((a, p) => a + p.amount, 0) }));
    return { collected, pending, overdue, invoiceCount: invoices.length, collectionRate: Math.round((collected / billed) * 1000) / 10, byGrade, monthly, methods };
  },
  async recordPayment(invoiceId, { amount, method, reference }) {
    await delay(900, 1400);
    const inv = invoices.find((i) => i.id === invoiceId);
    if (!inv) notFound("Invoice");
    const balance = netOf(inv) - inv.paid;
    if (amount <= 0 || amount > balance) throw new ServiceError("VALIDATION", `Amount must be between ₹1 and ₹${balance.toLocaleString("en-IN")}.`);
    inv.paid += amount;
    refreshStatus(inv);
    const p: Payment = { id: uid("pay"), receiptNo: `RCPT-${String(payments.length + 1).padStart(6, "0")}`, invoiceId: inv.id, invoiceNo: inv.invoiceNo, studentId: inv.studentId, studentName: inv.studentName, amount, method, paidAt: new Date().toISOString(), reference: reference || `MOCK${Date.now().toString().slice(-9)}` };
    payments.unshift(p);
    return clone(p);
  },
  async applyConcession(invoiceId, { amount, type }) {
    await delay(500, 900);
    const inv = invoices.find((i) => i.id === invoiceId);
    if (!inv) notFound("Invoice");
    if (type === "Waiver") { inv.discount = inv.amount - inv.paid; inv.status = "Waived"; }
    else {
      if (amount <= 0 || amount > netOf(inv) - inv.paid) throw new ServiceError("VALIDATION", "Concession cannot exceed the outstanding balance.");
      inv.discount += amount;
      refreshStatus(inv);
    }
    return clone(inv);
  },
  async refund(paymentId, { amount }) {
    await delay(800, 1200);
    const p = payments.find((x) => x.id === paymentId);
    if (!p) notFound("Payment");
    if (amount <= 0 || amount > p.amount) throw new ServiceError("VALIDATION", "Refund cannot exceed the payment amount.");
    const inv = invoices.find((i) => i.id === p.invoiceId);
    if (inv) { inv.paid -= amount; refreshStatus(inv); }
    const r: Payment = { ...p, id: uid("ref"), receiptNo: `RFND-${String(payments.length + 1).padStart(6, "0")}`, amount: -amount, paidAt: new Date().toISOString(), reference: `REFUND of ${p.receiptNo}` };
    payments.unshift(r);
    return clone(r);
  },
  async sendReminders(ids) {
    await delay(700, 1100);
    return ids.length;
  },
  async createInvoice({ studentId, term, dueDate, items }) {
    await delay(600, 900);
    const s = students.find((x) => x.id === studentId);
    if (!s) notFound("Student");
    const amount = items.reduce((a, b) => a + b.amount, 0);
    const inv = { id: uid("inv"), invoiceNo: `INV-2026-${String(invoices.length + 1).padStart(5, "0")}`, studentId, studentName: s.name, className: `${s.grade}-${s.section}`, term, issueDate: new Date().toISOString(), dueDate, items, amount, discount: 0, paid: 0, status: "Pending" as const };
    invoices.unshift(inv);
    return clone(inv);
  },
  structures: createCollection("Fee structure", feeStructures, "fs"),
};

// ---------------- Finance ----------------
export const mockFinanceService: FinanceService = {
  async summary() {
    await delay();
    const monthly = Array.from({ length: 12 }, (_, k) => {
      const m = subMonths(TODAY, 11 - k);
      const key = format(m, "yyyy-MM");
      const tx = transactions.filter((t) => t.date.startsWith(key));
      const income = tx.filter((t) => t.type === "Income").reduce((a, t) => a + t.amount, 0);
      const expenses = tx.filter((t) => t.type === "Expense").reduce((a, t) => a + t.amount, 0);
      return { month: format(m, "MMM yy"), income, expenses, profit: income - expenses };
    });
    const revenue = monthly.reduce((a, m) => a + m.income, 0);
    const expenses = monthly.reduce((a, m) => a + m.expenses, 0);
    const last = monthly[11]!, prev = monthly[10]!;
    const byCat = new Map<string, number>();
    transactions.filter((t) => t.type === "Expense").forEach((t) => byCat.set(t.category, (byCat.get(t.category) ?? 0) + t.amount));
    const avgIncome = average(monthly.map((m) => m.income));
    const forecast = Array.from({ length: 4 }, (_, k) => {
      const projected = Math.round(avgIncome * (1.02 + k * 0.01) + (k === 3 ? avgIncome * 1.6 : 0));
      return { month: format(addDays(subMonths(TODAY, -(k + 1)), 0), "MMM yy"), projected, low: Math.round(projected * 0.9), high: Math.round(projected * 1.08) };
    });
    return {
      revenue, expenses, net: revenue - expenses,
      budgetRemaining: budgets.reduce((a, b) => a + b.allocated - b.spent, 0),
      revenueChange: prev.income ? Math.round(((last.income - prev.income) / prev.income) * 1000) / 10 : 0,
      expenseChange: prev.expenses ? Math.round(((last.expenses - prev.expenses) / prev.expenses) * 1000) / 10 : 0,
      monthly, expenseBreakdown: [...byCat].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount), forecast,
      outstanding: invoices.reduce((a, i) => a + (i.status === "Paid" || i.status === "Waived" ? 0 : netOf(i) - i.paid), 0),
    };
  },
  transactions: createCollection("Transaction", transactions, "tx"),
  budgets: createCollection("Budget", budgets, "bud"),
};

// ---------------- Admin ----------------
const rolePermissions: Record<Role, string[]> = clone(ROLE_PERMISSIONS) as Record<Role, string[]>;
const academicYears = [
  { id: "ay_1", name: "2024-25", start: "2024-04-01", end: "2025-03-31", status: "Closed" as const },
  { id: "ay_2", name: "2025-26", start: "2025-04-01", end: "2026-03-31", status: "Closed" as const },
  { id: "ay_3", name: "2026-27", start: "2026-04-01", end: "2027-03-31", status: "Active" as const },
  { id: "ay_4", name: "2027-28", start: "2027-04-01", end: "2028-03-31", status: "Upcoming" as const },
];
const gradeScale = [
  ["A1", 91, 100, 10, "Outstanding"], ["A2", 81, 90, 9, "Excellent"], ["B1", 71, 80, 8, "Very good"], ["B2", 61, 70, 7, "Good"],
  ["C1", 51, 60, 6, "Above average"], ["C2", 41, 50, 5, "Average"], ["D", 33, 40, 4, "Needs improvement"], ["E", 0, 32, 0, "Needs support"],
].map(([grade, min, max, points, remark], i) => ({ id: `gs_${i}`, grade: grade as string, min: min as number, max: max as number, points: points as number, remark: remark as string }));

function conflictsFor(slot: TimetableSlot) {
  return timetable.filter((t) => t.id !== slot.id && t.day === slot.day && t.period === slot.period && (t.teacherId === slot.teacherId || (t.room === slot.room && !["Sports Ground"].includes(t.room))));
}

export const mockAdminService: AdminService = {
  async overview() {
    await delay();
    const active = students.filter((s) => s.status === "Active");
    const fin = await mockFinanceService.summary();
    const feeMonthKey = format(TODAY, "yyyy-MM");
    const midterms = exams.filter((e) => e.name === "Mid-Term Examination");
    const classPerformance = Array.from({ length: 12 }, (_, g) => {
      const list = midterms.filter((e) => classById(e.classId)?.grade === g + 1).slice(0, 6);
      const sample = active.filter((s) => s.grade === g + 1).filter((_, i) => i % 4 === 0);
      const avg = average(list.flatMap((e) => sample.filter((s) => s.classId === e.classId).map((s) => ((markFor(e, s.id) ?? 0) / e.maxMarks) * 100)));
      return { grade: `G${g + 1}`, average: Math.round(avg * 10) / 10 };
    });
    const overdue = invoices.filter(isOverdue).reduce((a, i) => a + netOf(i) - i.paid, 0);
    const pending = invoices.filter((i) => i.status !== "Paid" && i.status !== "Waived" && !isOverdue(i)).reduce((a, i) => a + netOf(i) - i.paid, 0);
    const lastMonth = fin.monthly[fin.monthly.length - 1]!;
    const overdue60 = invoices.filter((i) => isOverdue(i) && parseISO(i.dueDate) < addDays(TODAY, -60));
    return {
      totals: { students: active.length, teachers: teachers.length, staff: staff.length, classes: classes.length, newAdmissions: admissions.filter((a) => a.status !== "Rejected").length },
      attendanceToday: 93.4,
      fees: { collectedThisMonth: payments.filter((p) => p.paidAt.startsWith(feeMonthKey)).reduce((a, p) => a + p.amount, 0), pending, overdue },
      revenue: fin.monthly.slice(-8).map((m) => ({ month: m.month, revenue: m.income, expenses: m.expenses })),
      monthlyRevenue: lastMonth.income, monthlyExpenses: lastMonth.expenses, classPerformance,
      expenseBreakdown: fin.expenseBreakdown.slice(0, 6), activities: clone(activities),
      genderSplit: [{ label: "Boys", value: active.filter((s) => s.gender === "Male").length }, { label: "Girls", value: active.filter((s) => s.gender === "Female").length }],
      insights: [
        { id: "in_1", severity: "critical", title: "Revenue leakage risk", metric: `₹${(overdue60.reduce((a, i) => a + netOf(i) - i.paid, 0) / 1e5).toFixed(1)}L`, detail: `${overdue60.length} invoices have been overdue for more than 60 days. Automated reminders reach families; 18 of these families have not opened the last two reminders.`, action: { label: "Review defaulters", to: "/admin/fees" } },
        { id: "in_2", severity: "warning", title: "Grade 9 attendance dip", metric: "−4.1%", detail: "Attendance in Grade 9 fell this week, mostly on Mondays. The pattern matches the period after the inter-school sports trials.", action: { label: "Open attendance", to: "/admin/attendance" } },
        { id: "in_3", severity: "positive", title: "Term 3 collection is ahead of last year", metric: "+6.2%", detail: "UPI adoption is now 61% of all payments, which shortens collection time by about 4 days on average." },
        { id: "in_4", severity: "info", title: "Revenue forecast (estimate)", metric: `₹${(fin.forecast[0]!.projected / 1e5).toFixed(1)}L`, detail: `Projected income next month, likely range ₹${(fin.forecast[0]!.low / 1e5).toFixed(1)}L–₹${(fin.forecast[0]!.high / 1e5).toFixed(1)}L, based on 12-month trends. Estimate only — not a guarantee.`, action: { label: "Open finance", to: "/admin/finance" } },
      ],
    };
  },
  async getSchoolProfile() {
    await delay();
    return clone(schoolProfile);
  },
  async updateSchoolProfile(patch) {
    await delay(500, 800);
    Object.assign(schoolProfile, patch);
    return clone(schoolProfile);
  },
  async approveAdmission(id, { classId }) {
    await delay(700, 1100);
    const a = admissions.find((x) => x.id === id);
    if (!a) notFound("Application");
    const c = classById(classId);
    if (!c) throw new ServiceError("VALIDATION", "Select a class.");
    if (c.studentCount >= c.capacity) throw new ServiceError("CONFLICT", `${c.name} is at full capacity (${c.capacity}).`);
    a.status = "Approved";
    a.assignedClassId = classId;
    a.admissionNo = `AAIS/2027/${2001 + admissions.indexOf(a) + 40}`;
    return clone(a);
  },
  async rejectAdmission(id, reason) {
    await delay(500, 800);
    const a = admissions.find((x) => x.id === id);
    if (!a) notFound("Application");
    a.status = "Rejected";
    a.notes = reason;
    return clone(a);
  },
  async getRolePermissions() {
    await delay();
    return clone(rolePermissions);
  },
  async setRolePermissions(role, perms) {
    await delay(500, 800);
    if (role === "super_admin") throw new ServiceError("FORBIDDEN", "Super Admin permissions cannot be reduced.");
    rolePermissions[role] = [...perms];
  },
  async generateCredentials(userId) {
    await delay(600, 900);
    const u = userAccounts.find((x) => x.id === userId);
    if (!u) notFound("User");
    // A random one-time password is shown once in the UI and must be changed at first login.
    // In production this is generated and delivered by the server — never by the browser.
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
    const bytes = crypto.getRandomValues(new Uint8Array(10));
    const temporaryPassword = `${Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("")}#7`;
    u.status = "Invited";
    return { username: u.username, temporaryPassword, expiresAt: addDays(new Date(), 3).toISOString() };
  },
  async getTimetable(classId) {
    await delay();
    return clone(timetable.filter((t) => t.classId === classId));
  },
  async saveTimetableSlot(slot) {
    await delay(400, 700);
    const t = teacherById(slot.teacherId);
    const next = { ...slot, teacherName: t?.name ?? slot.teacherName };
    const idx = timetable.findIndex((x) => x.id === slot.id);
    if (idx >= 0) timetable[idx] = next;
    else timetable.push(next);
    return { slot: clone(next), conflicts: clone(conflictsFor(next)) };
  },
  async findConflicts(classId) {
    await delay(150, 300);
    return timetable.filter((s) => s.classId === classId).flatMap((s) => conflictsFor(s).map((w) => ({ slotId: s.id, with: clone(w) })));
  },
  async availableSubstitutes(day, period) {
    await delay();
    const busyIds = new Set(timetable.filter((t) => t.day === day && t.period === period).map((t) => t.teacherId));
    return clone(teachers.filter((t) => !busyIds.has(t.id) && t.status === "Active").slice(0, 12));
  },
  collections: {
    teachers: createCollection("Teacher", teachers, "tch"),
    staff: createCollection("Staff member", staff, "stf"),
    admissions: createCollection("Application", admissions, "adm"),
    classes: createCollection("Class", classes, "cls"),
    subjects: createCollection("Subject", subjects, "sub"),
    events: createCollection("Event", events, "ev"),
    leaves: createCollection("Leave request", leaveRequests, "lv"),
    vehicles: createCollection("Vehicle", vehicles, "veh"),
    drivers: createCollection("Driver", drivers, "drv"),
    routes: createCollection("Route", routes, "rt"),
    books: createCollection("Book", books, "bk"),
    bookIssues: createCollection("Issue", bookIssues, "iss"),
    inventory: createCollection("Item", inventory, "inv"),
    users: createCollection("User", userAccounts, "ua"),
    auditLogs: createCollection("Audit log", auditLogs, "aud"),
    academicYears: createCollection("Academic year", academicYears, "ay"),
    gradeScale: createCollection("Grade band", gradeScale, "gs"),
    templates: createCollection("Template", messageTemplates, "tpl"),
  },
};

