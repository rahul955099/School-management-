import type { Role } from "@/types";

/**
 * Simulated permission model for the frontend.
 * IMPORTANT: this only shapes the interface (what is shown). Every permission must be
 * enforced again by the backend — never trust a check that runs in the browser.
 */
export type Permission =
  | "admin.dashboard"
  | "school.profile"
  | "admissions.view"
  | "admissions.approve"
  | "students.view"
  | "students.manage"
  | "students.delete"
  | "staff.view"
  | "staff.manage"
  | "academics.manage"
  | "timetable.manage"
  | "attendance.view"
  | "attendance.edit"
  | "exams.manage"
  | "exams.publish"
  | "fees.view"
  | "fees.manage"
  | "fees.refund"
  | "finance.view"
  | "transport.manage"
  | "library.manage"
  | "inventory.manage"
  | "communication.send"
  | "communication.emergency"
  | "users.manage"
  | "permissions.manage"
  | "reports.view"
  | "settings.manage"
  | "ai.use"
  // Platform (all schools). Only the Platform Super Admin has these.
  | "platform.dashboard"
  | "platform.schools.view"
  | "platform.schools.manage"
  | "platform.registrations.review"
  | "platform.subscriptions.view"
  | "platform.users.manage"
  | "platform.analytics.view"
  | "platform.support.manage"
  | "platform.audit.view"
  | "platform.settings.manage"
  // Bus driver (own assigned bus and route only).
  | "driver.trip.manage"
  | "driver.route.view"
  | "driver.vehicle.checklist"
  | "driver.verify";

const ALL: Permission[] = [
  "admin.dashboard", "school.profile", "admissions.view", "admissions.approve", "students.view", "students.manage",
  "students.delete", "staff.view", "staff.manage", "academics.manage", "timetable.manage", "attendance.view",
  "attendance.edit", "exams.manage", "exams.publish", "fees.view", "fees.manage", "fees.refund", "finance.view",
  "transport.manage", "library.manage", "inventory.manage", "communication.send", "communication.emergency",
  "users.manage", "permissions.manage", "reports.view", "settings.manage", "ai.use",
];

/** School-level permissions (unchanged from Phase 1). */
export const SCHOOL_PERMISSIONS: readonly Permission[] = ALL;

/**
 * Platform permissions. Deliberately contain NO school permission (e.g. students.view):
 * the platform team manages schools and subscriptions, never individual student records.
 */
export const PLATFORM_PERMISSIONS: readonly Permission[] = [
  "platform.dashboard", "platform.schools.view", "platform.schools.manage", "platform.registrations.review", "platform.subscriptions.view",
  "platform.users.manage", "platform.analytics.view", "platform.support.manage", "platform.audit.view", "platform.settings.manage",
];

/** Bus driver: own trip, own route and own vehicle only. No academic, fee or health data. */
export const DRIVER_PERMISSIONS: readonly Permission[] = ["driver.trip.manage", "driver.route.view", "driver.vehicle.checklist", "driver.verify"];

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  platform_super_admin: [...PLATFORM_PERMISSIONS],
  bus_driver: [...DRIVER_PERMISSIONS],
  // School Owner / Super Admin: every school permission for their own school; no platform permission.
  super_admin: ALL,
  school_admin: ALL.filter((p) => p !== "permissions.manage"),
  principal: ALL.filter((p) => !["users.manage", "permissions.manage", "fees.refund", "settings.manage"].includes(p)),
  vice_principal: [
    "admin.dashboard", "admissions.view", "students.view", "students.manage", "staff.view", "academics.manage",
    "timetable.manage", "attendance.view", "attendance.edit", "exams.manage", "communication.send", "reports.view", "ai.use",
  ],
  accountant: ["admin.dashboard", "students.view", "fees.view", "fees.manage", "fees.refund", "finance.view", "reports.view", "ai.use"],
  hr_manager: ["admin.dashboard", "staff.view", "staff.manage", "attendance.view", "communication.send", "reports.view", "ai.use"],
  librarian: ["admin.dashboard", "students.view", "library.manage", "reports.view", "ai.use"],
  transport_manager: ["admin.dashboard", "students.view", "transport.manage", "communication.send", "reports.view", "ai.use"],
  receptionist: ["admin.dashboard", "admissions.view", "students.view", "communication.send", "ai.use"],
  teacher: ["ai.use"],
  student: ["ai.use"],
  parent: ["ai.use"],
};

export const can = (role: Role | undefined, permission: Permission) =>
  !!role && ROLE_PERMISSIONS[role].includes(permission);

export const PERMISSION_GROUPS: { group: string; items: { key: Permission; label: string }[] }[] = [
  { group: "Dashboard & School", items: [{ key: "admin.dashboard", label: "View admin dashboard" }, { key: "school.profile", label: "Edit school profile" }, { key: "settings.manage", label: "System settings" }] },
  { group: "Admissions & Students", items: [{ key: "admissions.view", label: "View admissions" }, { key: "admissions.approve", label: "Approve / reject admissions" }, { key: "students.view", label: "View students" }, { key: "students.manage", label: "Add & edit students" }, { key: "students.delete", label: "Delete students" }] },
  { group: "Staff", items: [{ key: "staff.view", label: "View staff" }, { key: "staff.manage", label: "Manage staff, leave & payroll" }] },
  { group: "Academics", items: [{ key: "academics.manage", label: "Classes, subjects & syllabus" }, { key: "timetable.manage", label: "Timetables" }, { key: "attendance.view", label: "View attendance" }, { key: "attendance.edit", label: "Edit attendance" }, { key: "exams.manage", label: "Manage examinations" }, { key: "exams.publish", label: "Publish results" }] },
  { group: "Finance", items: [{ key: "fees.view", label: "View fees" }, { key: "fees.manage", label: "Manage fees & invoices" }, { key: "fees.refund", label: "Process refunds" }, { key: "finance.view", label: "Financial management" }] },
  { group: "Operations", items: [{ key: "transport.manage", label: "Transport" }, { key: "library.manage", label: "Library" }, { key: "inventory.manage", label: "Inventory" }] },
  { group: "Communication & Access", items: [{ key: "communication.send", label: "Send announcements" }, { key: "communication.emergency", label: "Emergency broadcasts" }, { key: "users.manage", label: "Manage user accounts" }, { key: "permissions.manage", label: "Change role permissions" }, { key: "reports.view", label: "Reports" }, { key: "ai.use", label: "Use assistant (demo)" }] },
];
