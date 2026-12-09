import type { Portal, Role } from "@/types";

export interface RoleMeta {
  role: Role;
  label: string;
  portal: Portal;
  description: string;
  /** Who this role is for, shown on the role picker. */
  group: "Learners & Families" | "Teaching" | "Leadership" | "Operations";
}

export const ROLES: Record<Role, RoleMeta> = {
  student: { role: "student", label: "Student", portal: "student", group: "Learners & Families", description: "Classes, assignments, mock tests and the AI study assistant" },
  parent: { role: "parent", label: "Parent / Guardian", portal: "parent", group: "Learners & Families", description: "Your child's progress, attendance, fees and messages" },
  teacher: { role: "teacher", label: "Teacher", portal: "teacher", group: "Teaching", description: "Classes, attendance, assessments and the AI teaching assistant" },
  super_admin: { role: "super_admin", label: "School Super Admin", portal: "admin", group: "Leadership", description: "Full control of every module, branch and permission" },
  school_admin: { role: "school_admin", label: "School Administrator", portal: "admin", group: "Leadership", description: "Day-to-day administration of the school ERP" },
  principal: { role: "principal", label: "Principal", portal: "admin", group: "Leadership", description: "Academic leadership, approvals and school analytics" },
  vice_principal: { role: "vice_principal", label: "Vice Principal", portal: "admin", group: "Leadership", description: "Academics, timetables, examinations and discipline" },
  accountant: { role: "accountant", label: "Accountant", portal: "admin", group: "Operations", description: "Fees, invoices, receipts and financial reports" },
  hr_manager: { role: "hr_manager", label: "HR Manager", portal: "admin", group: "Operations", description: "Staff records, leave, attendance and payroll overview" },
  librarian: { role: "librarian", label: "Librarian", portal: "admin", group: "Operations", description: "Catalogue, issues, returns, reservations and fines" },
  transport_manager: { role: "transport_manager", label: "Transport Manager", portal: "admin", group: "Operations", description: "Fleet, drivers, routes and student allocation" },
  receptionist: { role: "receptionist", label: "Receptionist", portal: "admin", group: "Operations", description: "Admissions enquiries, visitors and front-desk communication" },
};

export const ROLE_LIST = Object.values(ROLES);

export const PORTAL_HOME: Record<Portal, string> = {
  student: "/student",
  parent: "/parent",
  teacher: "/teacher",
  admin: "/admin",
};

export const PORTAL_LABEL: Record<Portal, string> = {
  student: "Student Portal",
  parent: "Parent Portal",
  teacher: "Teacher Portal",
  admin: "Administration",
};

export const portalForRole = (role: Role): Portal => ROLES[role].portal;
