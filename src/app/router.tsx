import * as React from "react";
import { createBrowserRouter, Navigate, type RouteObject } from "react-router";
import { AuthLayout } from "./layouts/auth-layout";
import { PortalLayout } from "./layouts/portal-layout";
import { RedirectIfAuthenticated, RequireAuth, RequirePermission } from "./guards";
import { RouteError } from "./route-error";
import type { Permission } from "@/constants/permissions";

// Every page is code-split so each portal only downloads what it uses.
const L = (factory: () => Promise<{ default: React.ComponentType }>) => {
  const C = React.lazy(factory);
  return <C />;
};
const named = <K extends string>(factory: () => Promise<Record<K, React.ComponentType>>, name: K) =>
  L(() => factory().then((m) => ({ default: m[name] })));

const auth = () => import("@/features/authentication/recovery-pages");
const status = () => import("@/features/authentication/status-pages");

const shared = {
  ai: () => L(() => import("@/features/ai-assistant/ai-assistant-page")),
  notices: () => L(() => import("@/features/communication/notices-page")),
  messages: () => L(() => import("@/features/communication/messages-page")),
  notifications: () => L(() => import("@/features/notifications/notifications-page")),
  settings: () => L(() => import("@/features/settings/settings-page")),
};

const guard = (permission: Permission, el: React.ReactElement) => <RequirePermission permission={permission}>{el}</RequirePermission>;

const studentRoutes: RouteObject[] = [
  { index: true, element: L(() => import("@/features/student/dashboard")) },
  { path: "timetable", element: L(() => import("@/features/student/timetable")) },
  { path: "assignments", element: L(() => import("@/features/student/assignments")) },
  { path: "subjects", element: L(() => import("@/features/student/subjects")) },
  { path: "mock-tests", element: L(() => import("@/features/student/mock-tests")) },
  { path: "mock-tests/take", element: L(() => import("@/features/student/mock-test-take")) },
  { path: "mock-tests/result", element: L(() => import("@/features/student/mock-test-result")) },
  { path: "achievements", element: L(() => import("@/features/student/achievements")) },
  { path: "ai-assistant", element: shared.ai() },
  { path: "notices", element: shared.notices() },
  { path: "messages", element: shared.messages() },
  { path: "notifications", element: shared.notifications() },
  { path: "settings", element: shared.settings() },
];

const parentRoutes: RouteObject[] = [
  { index: true, element: L(() => import("@/features/parent/dashboard")) },
  { path: "attendance", element: L(() => import("@/features/parent/attendance")) },
  { path: "performance", element: L(() => import("@/features/parent/performance")) },
  { path: "assignments", element: L(() => import("@/features/parent/assignments")) },
  { path: "exams-events", element: L(() => import("@/features/parent/exams-events")) },
  { path: "health", element: L(() => import("@/features/parent/health")) },
  { path: "fees", element: L(() => import("@/features/parent/fees")) },
  { path: "messages", element: L(() => import("@/features/parent/messages-meetings")) },
  { path: "ai-assistant", element: shared.ai() },
  { path: "notices", element: shared.notices() },
  { path: "notifications", element: shared.notifications() },
  { path: "settings", element: shared.settings() },
];

const teacherRoutes: RouteObject[] = [
  { index: true, element: L(() => import("@/features/teacher/dashboard")) },
  { path: "classes", element: L(() => import("@/features/teacher/classes")) },
  { path: "classes/:classId", element: L(() => import("@/features/teacher/class-detail")) },
  { path: "students", element: L(() => import("@/features/teacher/students")) },
  { path: "students/:studentId", element: L(() => import("@/features/teacher/student-detail")) },
  { path: "attendance", element: L(() => import("@/features/teacher/attendance")) },
  { path: "assignments", element: L(() => import("@/features/teacher/assignments")) },
  { path: "exams", element: L(() => import("@/features/teacher/exams")) },
  { path: "performance", element: L(() => import("@/features/teacher/performance")) },
  { path: "calendar", element: L(() => import("@/features/teacher/calendar")) },
  { path: "ai-assistant", element: L(() => import("@/features/teacher/ai-teaching-assistant")) },
  { path: "messages", element: shared.messages() },
  { path: "notices", element: shared.notices() },
  { path: "notifications", element: shared.notifications() },
  { path: "settings", element: shared.settings() },
];

const adminRoutes: RouteObject[] = [
  { index: true, element: guard("admin.dashboard", L(() => import("@/features/admin/dashboard"))) },
  { path: "ai-assistant", element: guard("ai.use", shared.ai()) },
  { path: "school-profile", element: guard("school.profile", L(() => import("@/features/admin/school-profile"))) },
  { path: "admissions", element: guard("admissions.view", L(() => import("@/features/admissions/admissions-page"))) },
  { path: "students", element: guard("students.view", L(() => import("@/features/admin/students"))) },
  { path: "students/:studentId", element: guard("students.view", L(() => import("@/features/admin/student-detail"))) },
  { path: "staff", element: guard("staff.view", L(() => import("@/features/admin/staff"))) },
  { path: "academics", element: guard("academics.manage", L(() => import("@/features/academics/academics-page"))) },
  { path: "timetable", element: guard("timetable.manage", L(() => import("@/features/admin/timetable"))) },
  { path: "attendance", element: guard("attendance.view", L(() => import("@/features/attendance/admin-attendance"))) },
  { path: "examinations", element: guard("exams.manage", L(() => import("@/features/examinations/admin-examinations"))) },
  { path: "fees", element: guard("fees.view", L(() => import("@/features/fees/admin-fees"))) },
  { path: "finance", element: guard("finance.view", L(() => import("@/features/finance/finance-page"))) },
  { path: "transport", element: guard("transport.manage", L(() => import("@/features/transport/transport-page"))) },
  { path: "library", element: guard("library.manage", L(() => import("@/features/library/library-page"))) },
  { path: "inventory", element: guard("inventory.manage", L(() => import("@/features/admin/inventory"))) },
  { path: "communication", element: guard("communication.send", L(() => import("@/features/communication/admin-communication"))) },
  { path: "users", element: guard("users.manage", L(() => import("@/features/admin/users"))) },
  { path: "reports", element: guard("reports.view", L(() => import("@/features/analytics/reports-page"))) },
  { path: "notifications", element: shared.notifications() },
  { path: "settings", element: L(() => import("@/features/settings/admin-settings")) },
];

export const router = createBrowserRouter([
  { path: "/", element: <Navigate to="/login" replace />, errorElement: <RouteError /> },
  {
    element: <AuthLayout />,
    errorElement: <RouteError />,
    children: [
      { path: "login", element: <RedirectIfAuthenticated>{L(() => import("@/features/authentication/login-page"))}</RedirectIfAuthenticated> },
      { path: "forgot-password", element: named(auth, "ForgotPasswordPage") },
      { path: "verify-otp", element: named(auth, "VerifyOtpPage") },
      { path: "reset-password", element: named(auth, "ResetPasswordPage") },
      { path: "create-password", element: named(auth, "CreatePasswordPage") },
      { path: "password-changed", element: named(auth, "PasswordChangedPage") },
      { path: "account-locked", element: named(status, "AccountLockedPage") },
      { path: "session-expired", element: named(status, "SessionExpiredPage") },
    ],
  },
  { path: "unauthorized", element: named(status, "UnauthorizedPage") },
  { path: "logout", element: named(status, "LogoutPage") },
  ...(["student", "parent", "teacher", "admin"] as const).map((portal) => ({
    path: portal,
    element: <RequireAuth portal={portal} />,
    errorElement: <RouteError />,
    children: [{ element: <PortalLayout />, children: { student: studentRoutes, parent: parentRoutes, teacher: teacherRoutes, admin: adminRoutes }[portal] }],
  })),
  { path: "*", element: named(status, "NotFoundPage") },
]);
