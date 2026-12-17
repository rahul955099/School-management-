import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard, CalendarDays, ClipboardList, BookOpen, Sparkles, Megaphone, MessageSquare, Trophy, Settings,
  Bell, CalendarCheck, HeartPulse, ChartLine, CalendarClock, Wallet, Users, UserCheck, FileText, ChartColumn,
  Calendar, Bot, School, UserPlus, GraduationCap, Briefcase, Layers, Clock, FilePen, Receipt, Landmark, Bus,
  Library, Package, Send, ShieldCheck, FileBarChart, BrainCircuit,
  Building2, ClipboardCheck, CreditCard, Gauge, Headset, Layers3, MapPinned, Navigation, Route, ScanFace,
  ScrollText, Siren, SlidersHorizontal, UserCog, UserRound, History, CalendarCheck2, ArrowDownToLine, ArrowUpFromLine,
} from "lucide-react";
import type { Portal } from "@/types";
import type { Permission } from "./permissions";

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  permission?: Permission;
  end?: boolean;
  badgeKey?: "notifications" | "messages";
}
export interface NavGroup {
  label?: string;
  items: NavItem[];
}

export const NAVIGATION: Record<Portal, NavGroup[]> = {
  student: [
    { items: [
      { label: "Dashboard", to: "/student", icon: LayoutDashboard, end: true },
      { label: "Timetable", to: "/student/timetable", icon: CalendarDays },
      { label: "Assignments", to: "/student/assignments", icon: ClipboardList },
      { label: "Subjects", to: "/student/subjects", icon: BookOpen },
    ] },
    { label: "Practice & help", items: [
      { label: "Assistant (Demo)", to: "/student/ai-assistant", icon: Sparkles },
      { label: "Practice Tests (Demo)", to: "/student/mock-tests", icon: BrainCircuit },
    ] },
    { label: "School life", items: [
      { label: "Notices", to: "/student/notices", icon: Megaphone },
      { label: "Messages", to: "/student/messages", icon: MessageSquare, badgeKey: "messages" },
      { label: "Achievements", to: "/student/achievements", icon: Trophy },
      { label: "Notifications", to: "/student/notifications", icon: Bell, badgeKey: "notifications" },
      { label: "Settings", to: "/student/settings", icon: Settings },
    ] },
  ],
  parent: [
    { items: [
      { label: "Dashboard", to: "/parent", icon: LayoutDashboard, end: true },
      { label: "Attendance", to: "/parent/attendance", icon: CalendarCheck },
      { label: "Performance", to: "/parent/performance", icon: ChartLine },
      { label: "Assignments", to: "/parent/assignments", icon: ClipboardList },
      { label: "Exams & Events", to: "/parent/exams-events", icon: CalendarClock },
      { label: "Health & Wellness", to: "/parent/health", icon: HeartPulse },
      { label: "Fees", to: "/parent/fees", icon: Wallet },
    ] },
    { label: "Stay connected", items: [
      { label: "Messages & Meetings", to: "/parent/messages", icon: MessageSquare, badgeKey: "messages" },
      { label: "Notices", to: "/parent/notices", icon: Megaphone },
      { label: "Assistant (Demo)", to: "/parent/ai-assistant", icon: Sparkles },
      { label: "Notifications", to: "/parent/notifications", icon: Bell, badgeKey: "notifications" },
      { label: "Settings", to: "/parent/settings", icon: Settings },
    ] },
  ],
  teacher: [
    { items: [
      { label: "Dashboard", to: "/teacher", icon: LayoutDashboard, end: true },
      { label: "My Classes", to: "/teacher/classes", icon: Users },
      { label: "Students", to: "/teacher/students", icon: GraduationCap },
      { label: "Attendance", to: "/teacher/attendance", icon: UserCheck },
      { label: "Assignments", to: "/teacher/assignments", icon: ClipboardList },
      { label: "Examinations", to: "/teacher/exams", icon: FileText },
      { label: "Performance", to: "/teacher/performance", icon: ChartColumn },
      { label: "Calendar", to: "/teacher/calendar", icon: Calendar },
    ] },
    { label: "Tools", items: [
      { label: "Assistant (Demo)", to: "/teacher/ai-assistant", icon: Bot },
      { label: "Messages", to: "/teacher/messages", icon: MessageSquare, badgeKey: "messages" },
      { label: "Notices", to: "/teacher/notices", icon: Megaphone },
      { label: "Notifications", to: "/teacher/notifications", icon: Bell, badgeKey: "notifications" },
      { label: "Settings", to: "/teacher/settings", icon: Settings },
    ] },
  ],
  admin: [
    { items: [
      { label: "Dashboard", to: "/admin", icon: LayoutDashboard, end: true, permission: "admin.dashboard" },
      { label: "Assistant (Demo)", to: "/admin/ai-assistant", icon: Sparkles, permission: "ai.use" },
    ] },
    { label: "People", items: [
      { label: "Admissions", to: "/admin/admissions", icon: UserPlus, permission: "admissions.view" },
      { label: "Students", to: "/admin/students", icon: GraduationCap, permission: "students.view" },
      { label: "Teachers & Staff", to: "/admin/staff", icon: Briefcase, permission: "staff.view" },
    ] },
    { label: "Academics", items: [
      { label: "Academic Setup", to: "/admin/academics", icon: Layers, permission: "academics.manage" },
      { label: "Timetable", to: "/admin/timetable", icon: Clock, permission: "timetable.manage" },
      { label: "Attendance", to: "/admin/attendance", icon: CalendarCheck, permission: "attendance.view" },
      { label: "Examinations", to: "/admin/examinations", icon: FilePen, permission: "exams.manage" },
    ] },
    { label: "Finance", items: [
      { label: "Fees & Billing", to: "/admin/fees", icon: Receipt, permission: "fees.view" },
      { label: "Finance", to: "/admin/finance", icon: Landmark, permission: "finance.view" },
    ] },
    { label: "Operations", items: [
      { label: "Transport", to: "/admin/transport", icon: Bus, permission: "transport.manage" },
      { label: "Library", to: "/admin/library", icon: Library, permission: "library.manage" },
      { label: "Inventory", to: "/admin/inventory", icon: Package, permission: "inventory.manage" },
      { label: "Communication", to: "/admin/communication", icon: Send, permission: "communication.send" },
    ] },
    { label: "Administration", items: [
      { label: "Reports", to: "/admin/reports", icon: FileBarChart, permission: "reports.view" },
      { label: "Users & Access", to: "/admin/users", icon: ShieldCheck, permission: "users.manage" },
      { label: "School Profile", to: "/admin/school-profile", icon: School, permission: "school.profile" },
      { label: "Notifications", to: "/admin/notifications", icon: Bell, badgeKey: "notifications" },
      { label: "Settings", to: "/admin/settings", icon: Settings },
    ] },
  ],
  // Platform Super Admin: the School Management System SaaS platform. No school-level (student) pages exist here.
  platform: [
    { items: [
      { label: "Platform Dashboard", to: "/platform", icon: Gauge, end: true, permission: "platform.dashboard" },
    ] },
    { label: "Schools", items: [
      { label: "School Management", to: "/platform/schools", icon: Building2, permission: "platform.schools.view" },
      { label: "School Registration Overview", to: "/platform/registrations", icon: ClipboardCheck, permission: "platform.registrations.review" },
    ] },
    { label: "Subscriptions", items: [
      { label: "Subscription Plans", to: "/platform/plans", icon: Layers3, permission: "platform.subscriptions.view" },
      { label: "Subscription Overview", to: "/platform/subscriptions", icon: CreditCard, permission: "platform.subscriptions.view" },
    ] },
    { label: "Operations", items: [
      { label: "Platform Users", to: "/platform/users", icon: UserCog, permission: "platform.users.manage" },
      { label: "Platform Analytics", to: "/platform/analytics", icon: ChartColumn, permission: "platform.analytics.view" },
      { label: "Support Management", to: "/platform/support", icon: Headset, permission: "platform.support.manage" },
      { label: "Notifications", to: "/platform/notifications", icon: Bell, badgeKey: "notifications" },
      { label: "Audit Logs", to: "/platform/audit-logs", icon: ScrollText, permission: "platform.audit.view" },
      { label: "Platform Settings", to: "/platform/settings", icon: SlidersHorizontal, permission: "platform.settings.manage" },
    ] },
  ],
  // Bus driver: own bus, own route, own trips. Mobile-first.
  driver: [
    { items: [
      { label: "Driver Dashboard", to: "/driver", icon: LayoutDashboard, end: true },
      { label: "Trip Management", to: "/driver/trip", icon: Navigation, permission: "driver.trip.manage" },
      { label: "Student Pickup", to: "/driver/pickup", icon: ArrowUpFromLine, permission: "driver.trip.manage" },
      { label: "Student Drop-off", to: "/driver/drop-off", icon: ArrowDownToLine, permission: "driver.trip.manage" },
    ] },
    { label: "Bus & route", items: [
      { label: "Assigned Bus", to: "/driver/bus", icon: Bus, permission: "driver.route.view" },
      { label: "My Route", to: "/driver/route", icon: Route, permission: "driver.route.view" },
      { label: "Vehicle Checklist", to: "/driver/checklist", icon: ClipboardCheck, permission: "driver.vehicle.checklist" },
      { label: "GPS Tracking", to: "/driver/gps", icon: MapPinned, permission: "driver.route.view" },
    ] },
    { label: "Me", items: [
      { label: "Face Verification", to: "/driver/verification", icon: ScanFace, permission: "driver.verify" },
      { label: "Driver Attendance", to: "/driver/attendance", icon: CalendarCheck2 },
      { label: "Trip History", to: "/driver/history", icon: History, permission: "driver.trip.manage" },
      { label: "My Profile", to: "/driver/profile", icon: UserRound },
      { label: "Emergency Support", to: "/driver/emergency", icon: Siren },
      { label: "Notifications", to: "/driver/notifications", icon: Bell, badgeKey: "notifications" },
      { label: "Settings", to: "/driver/settings", icon: Settings },
    ] },
  ],
};
