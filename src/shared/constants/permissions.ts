/**
 * Permission catalogue and default role permissions, shared by the web app and the API.
 * The API seeds its `permissions` and `role_templates` tables from this file and enforces
 * every key server-side. The web app uses the same keys only to shape the interface.
 * Kept identical to src/constants/permissions.ts by src/shared/shared.test.ts.
 */
import type { RoleId } from "../schemas/auth";

export type PermissionScope = "school" | "driver" | "platform";

export const PERMISSION_CATALOGUE = [
  { key: "admin.dashboard", scope: "school", group: "Dashboard & School", label: "View admin dashboard" },
  { key: "school.profile", scope: "school", group: "Dashboard & School", label: "Edit school profile" },
  { key: "settings.manage", scope: "school", group: "Dashboard & School", label: "System settings" },
  { key: "admissions.view", scope: "school", group: "Admissions & Students", label: "View admissions" },
  { key: "admissions.approve", scope: "school", group: "Admissions & Students", label: "Approve / reject admissions" },
  { key: "students.view", scope: "school", group: "Admissions & Students", label: "View students" },
  { key: "students.manage", scope: "school", group: "Admissions & Students", label: "Add & edit students" },
  { key: "students.delete", scope: "school", group: "Admissions & Students", label: "Delete students" },
  { key: "staff.view", scope: "school", group: "Staff", label: "View staff" },
  { key: "staff.manage", scope: "school", group: "Staff", label: "Manage staff, leave & payroll" },
  { key: "academics.manage", scope: "school", group: "Academics", label: "Classes, subjects & syllabus" },
  { key: "timetable.manage", scope: "school", group: "Academics", label: "Timetables" },
  { key: "attendance.view", scope: "school", group: "Academics", label: "View attendance" },
  { key: "attendance.edit", scope: "school", group: "Academics", label: "Edit attendance" },
  { key: "exams.manage", scope: "school", group: "Academics", label: "Manage examinations" },
  { key: "exams.publish", scope: "school", group: "Academics", label: "Publish results" },
  { key: "fees.view", scope: "school", group: "Finance", label: "View fees" },
  { key: "fees.manage", scope: "school", group: "Finance", label: "Manage fees & invoices" },
  { key: "fees.refund", scope: "school", group: "Finance", label: "Process refunds" },
  { key: "finance.view", scope: "school", group: "Finance", label: "Financial management" },
  { key: "transport.manage", scope: "school", group: "Operations", label: "Transport" },
  { key: "library.manage", scope: "school", group: "Operations", label: "Library" },
  { key: "inventory.manage", scope: "school", group: "Operations", label: "Inventory" },
  { key: "communication.send", scope: "school", group: "Communication & Access", label: "Send announcements" },
  { key: "communication.emergency", scope: "school", group: "Communication & Access", label: "Emergency broadcasts" },
  { key: "users.manage", scope: "school", group: "Communication & Access", label: "Manage user accounts" },
  { key: "permissions.manage", scope: "school", group: "Communication & Access", label: "Change role permissions" },
  { key: "reports.view", scope: "school", group: "Communication & Access", label: "Reports" },
  { key: "ai.use", scope: "school", group: "Communication & Access", label: "Use assistant (demo)" },
  { key: "platform.dashboard", scope: "platform", group: "Platform", label: "Platform dashboard" },
  { key: "platform.schools.view", scope: "platform", group: "Platform", label: "View schools" },
  { key: "platform.schools.manage", scope: "platform", group: "Platform", label: "Activate / deactivate schools" },
  { key: "platform.registrations.review", scope: "platform", group: "Platform", label: "Review school registrations" },
  { key: "platform.subscriptions.view", scope: "platform", group: "Platform", label: "Plans and subscriptions" },
  { key: "platform.users.manage", scope: "platform", group: "Platform", label: "Manage platform team" },
  { key: "platform.analytics.view", scope: "platform", group: "Platform", label: "Platform analytics" },
  { key: "platform.support.manage", scope: "platform", group: "Platform", label: "Support tickets" },
  { key: "platform.audit.view", scope: "platform", group: "Platform", label: "Platform audit log" },
  { key: "platform.settings.manage", scope: "platform", group: "Platform", label: "Platform settings" },
  { key: "driver.trip.manage", scope: "driver", group: "Transport (driver)", label: "Run own trips" },
  { key: "driver.route.view", scope: "driver", group: "Transport (driver)", label: "View own route" },
  { key: "driver.vehicle.checklist", scope: "driver", group: "Transport (driver)", label: "Vehicle checklist" },
  { key: "driver.verify", scope: "driver", group: "Transport (driver)", label: "Driver verification" },
] as const satisfies readonly { key: string; scope: PermissionScope; group: string; label: string }[];

export type PermissionKey = (typeof PERMISSION_CATALOGUE)[number]["key"];

const keysOf = (scope: PermissionScope): PermissionKey[] => PERMISSION_CATALOGUE.filter((p) => p.scope === scope).map((p) => p.key);

export const SCHOOL_PERMISSION_KEYS: readonly PermissionKey[] = keysOf("school");
export const PLATFORM_PERMISSION_KEYS: readonly PermissionKey[] = keysOf("platform");
export const DRIVER_PERMISSION_KEYS: readonly PermissionKey[] = keysOf("driver");

const ALL = SCHOOL_PERMISSION_KEYS;
const except = (...omit: PermissionKey[]) => ALL.filter((p) => !omit.includes(p));

/** Default permissions per role. Schools start from these and may customise their own roles. */
export const DEFAULT_ROLE_PERMISSIONS: Record<RoleId, readonly PermissionKey[]> = {
  platform_super_admin: PLATFORM_PERMISSION_KEYS,
  bus_driver: DRIVER_PERMISSION_KEYS,
  super_admin: ALL,
  school_admin: except("permissions.manage"),
  principal: except("users.manage", "permissions.manage", "fees.refund", "settings.manage"),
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

/** Display names for role templates (the web app's ROLES map adds portal and grouping). */
export const ROLE_TEMPLATE_INFO: Record<Exclude<RoleId, "platform_super_admin">, { name: string; description: string }> = {
  super_admin: { name: "School Owner / Super Admin", description: "Full control of one school: every module, branch and permission" },
  school_admin: { name: "School Administrator", description: "Day-to-day administration of the school ERP" },
  principal: { name: "Principal", description: "Academic leadership, approvals and school analytics" },
  vice_principal: { name: "Vice Principal", description: "Academics, timetables, examinations and discipline" },
  accountant: { name: "Accountant", description: "Fees, invoices, receipts and financial reports" },
  hr_manager: { name: "HR Manager", description: "Staff records, leave, attendance and payroll overview" },
  teacher: { name: "Teacher", description: "Classes, attendance, assessments and the teaching assistant (demo)" },
  student: { name: "Student", description: "Classes, assignments, practice tests and the study assistant (demo)" },
  parent: { name: "Parent / Guardian", description: "Your child's progress, attendance, fees and messages" },
  librarian: { name: "Librarian", description: "Catalogue, issues, returns, reservations and fines" },
  transport_manager: { name: "Transport Manager", description: "Fleet, drivers, routes and student allocation" },
  receptionist: { name: "Receptionist", description: "Admissions enquiries, visitors and front-desk communication" },
  bus_driver: { name: "Bus Driver", description: "Assigned bus and route, trips, pickups, drop-offs and vehicle checks" },
};

/** Roles that only exist on the platform side (never a school membership role). */
export const PLATFORM_ONLY_ROLES: readonly RoleId[] = ["platform_super_admin"];
