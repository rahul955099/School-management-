import type { Portal, Role } from "@/types";

export interface RoleMeta {
  role: Role;
  label: string;
  portal: Portal;
  description: string;
  /** Who this role is for, shown on the role picker. */
  group: "Learners & Families" | "Teaching" | "Leadership" | "Operations" | "Platform";
}

export const ROLES: Record<Role, RoleMeta> = {
  platform_super_admin: { role: "platform_super_admin", label: "Platform Super Admin", portal: "platform", group: "Platform", description: "Runs the AI Acharya platform: schools, subscriptions and platform support. No access to student records" },
  student: { role: "student", label: "Student", portal: "student", group: "Learners & Families", description: "Classes, assignments, mock tests and the AI study assistant" },
  parent: { role: "parent", label: "Parent / Guardian", portal: "parent", group: "Learners & Families", description: "Your child's progress, attendance, fees and messages" },
  teacher: { role: "teacher", label: "Teacher", portal: "teacher", group: "Teaching", description: "Classes, attendance, assessments and the AI teaching assistant" },
  super_admin: { role: "super_admin", label: "School Owner / Super Admin", portal: "admin", group: "Leadership", description: "Full control of one school: every module, branch and permission" },
  school_admin: { role: "school_admin", label: "School Administrator", portal: "admin", group: "Leadership", description: "Day-to-day administration of the school ERP" },
  principal: { role: "principal", label: "Principal", portal: "admin", group: "Leadership", description: "Academic leadership, approvals and school analytics" },
  vice_principal: { role: "vice_principal", label: "Vice Principal", portal: "admin", group: "Leadership", description: "Academics, timetables, examinations and discipline" },
  accountant: { role: "accountant", label: "Accountant", portal: "admin", group: "Operations", description: "Fees, invoices, receipts and financial reports" },
  hr_manager: { role: "hr_manager", label: "HR Manager", portal: "admin", group: "Operations", description: "Staff records, leave, attendance and payroll overview" },
  librarian: { role: "librarian", label: "Librarian", portal: "admin", group: "Operations", description: "Catalogue, issues, returns, reservations and fines" },
  transport_manager: { role: "transport_manager", label: "Transport Manager", portal: "admin", group: "Operations", description: "Fleet, drivers, routes and student allocation" },
  receptionist: { role: "receptionist", label: "Receptionist", portal: "admin", group: "Operations", description: "Admissions enquiries, visitors and front-desk communication" },
  bus_driver: { role: "bus_driver", label: "Bus Driver", portal: "driver", group: "Operations", description: "Assigned bus and route, trips, pickups, drop-offs and vehicle checks" },
};

export const ROLE_LIST = Object.values(ROLES);

export const PORTAL_HOME: Record<Portal, string> = {
  student: "/student",
  parent: "/parent",
  teacher: "/teacher",
  admin: "/admin",
  platform: "/platform",
  driver: "/driver",
};

export const PORTAL_LABEL: Record<Portal, string> = {
  student: "Student Portal",
  parent: "Parent Portal",
  teacher: "Teacher Portal",
  admin: "Administration",
  platform: "Platform Administration",
  driver: "Driver Portal",
};

/** Where the profile menu's "My profile", "Notifications" and "Settings" items go in each portal. */
export const ACCOUNT_LINKS: Record<Portal, { profile: string; notifications: string; settings: string }> = {
  student: { profile: "/student/settings", notifications: "/student/notifications", settings: "/student/settings" },
  parent: { profile: "/parent/settings", notifications: "/parent/notifications", settings: "/parent/settings" },
  teacher: { profile: "/teacher/settings", notifications: "/teacher/notifications", settings: "/teacher/settings" },
  admin: { profile: "/admin/settings", notifications: "/admin/notifications", settings: "/admin/settings" },
  platform: { profile: "/platform/account", notifications: "/platform/notifications", settings: "/platform/account" },
  driver: { profile: "/driver/profile", notifications: "/driver/notifications", settings: "/driver/settings" },
};

/** Portals whose users belong to a school (everything except the platform). */
export const isSchoolPortal = (portal: Portal) => portal !== "platform";

/** Portals that offer the AI assistant (floating button, sidebar card, /ai-assistant). */
export const hasAssistant = (portal: Portal) => portal !== "platform" && portal !== "driver";

export const portalForRole = (role: Role): Portal => ROLES[role].portal;
