import { uid } from "@/lib/utils";
import { portalForRole } from "@/constants/roles";
import { NAVIGATION } from "@/constants/navigation";
import { can } from "@/constants/permissions";
import type { AppNotification, ChatMessage, Conversation, NotificationCategory, Portal, SessionUser } from "@/types";
import type { CommunicationService, NotificationPreferences, NotificationService, ProfileService, SearchResult, SearchService } from "../contracts";
import { clone, delay, denyStudentSettingsWrite, notFound } from "./helpers";
import { DEMO_IDS, assignments, classById, classes, exams, staff, studentById, students, subjects, teachers } from "./data/db";
import { conversations, meetingRequests, messages, notices, notificationsByPortal } from "./data/static";

// ---------------- Notifications ----------------
const CATEGORIES: NotificationCategory[] = ["Academic", "Attendance", "Assignments", "Examinations", "Fees", "Transport", "Messages", "Announcements", "Emergency"];
const notifStore = new Map<string, AppNotification[]>();
const prefStore = new Map<string, NotificationPreferences>();
function notifsFor(user: SessionUser) {
  let list = notifStore.get(user.id);
  if (!list) {
    list = clone(notificationsByPortal[portalForRole(user.role)]);
    notifStore.set(user.id, list);
  }
  return list;
}
const LIVE: Record<Portal, Omit<AppNotification, "id" | "createdAt" | "read">> = {
  student: { title: "Assignment feedback received", body: "Kavitha Iyer commented on your English essay.", category: "Assignments", link: "/student/assignments" },
  parent: { title: "Aarav checked in at school", body: "Arrived at 8:24 AM via Bus R3.", category: "Attendance", link: "/parent/attendance" },
  teacher: { title: "New submission", body: "Diya Reddy submitted 'Problem set on Squares and Square Roots'.", category: "Assignments", link: "/teacher/assignments" },
  admin: { title: "Payment received", body: "₹38,600 received from Aarav Sharma's family via UPI.", category: "Fees", link: "/admin/fees" },
  platform: { title: "New school registration", body: "Little Lotus Montessori (Pune) submitted an application.", category: "Announcements", link: "/platform/registrations" },
  driver: { title: "Message from transport desk", body: "Please wait 2 minutes at Road No. 3 today.", category: "Transport", link: "/driver/route" },
};

export const mockNotificationService: NotificationService = {
  async list(user) {
    await delay(200, 400);
    return clone(notifsFor(user)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
  async markRead(user, ids) {
    await delay(100, 250);
    notifsFor(user).forEach((n) => ids.includes(n.id) && (n.read = true));
  },
  async markAllRead(user) {
    await delay(200, 350);
    notifsFor(user).forEach((n) => (n.read = true));
  },
  async remove(user, id) {
    await delay(150, 300);
    const list = notifsFor(user);
    const idx = list.findIndex((n) => n.id === id);
    if (idx >= 0) list.splice(idx, 1);
  },
  async getPreferences(user) {
    await delay(150, 300);
    return clone(prefStore.get(user.id) ?? { channels: { inApp: true, email: true, sms: true, push: false }, categories: Object.fromEntries(CATEGORIES.map((c) => [c, true])) as Record<NotificationCategory, boolean>, quietHours: { enabled: true, from: "21:30", to: "06:30" } });
  },
  async savePreferences(user, prefs) {
    await delay(400, 700);
    denyStudentSettingsWrite(user);
    denyStudentSettingsWrite();
    prefStore.set(user.id, clone(prefs));
  },
  subscribe(user, cb) {
    const timer = setTimeout(() => {
      const n: AppNotification = { ...LIVE[portalForRole(user.role)], id: uid("nt"), createdAt: new Date().toISOString(), read: false };
      notifsFor(user).unshift(n);
      cb(clone(n));
    }, 45_000);
    return () => clearTimeout(timer);
  },
};

// ---------------- Messaging ----------------
const convKey = (user: SessionUser) => (conversations[user.id] ? user.id : `usr_${portalForRole(user.role)}`);
const convsFor = (user: SessionUser) => (conversations[convKey(user)] ||= []);
const myIds = (user: SessionUser) => [user.id, user.profileId].filter(Boolean) as string[];
const broadcasts: Awaited<ReturnType<CommunicationService["listBroadcasts"]>> = [
  { id: "bc_1", title: "Winter uniform from 15 December", audience: ["Parents", "Students"], channels: ["App", "SMS"], sentAt: new Date(Date.now() - 4 * 864e5).toISOString(), recipients: 1820, delivered: 1796, emergency: false },
  { id: "bc_2", title: "Rain advisory: transport timings", audience: ["All"], channels: ["App", "SMS", "Email"], sentAt: new Date(Date.now() - 15 * 864e5).toISOString(), recipients: 2410, delivered: 2398, emergency: true },
  { id: "bc_3", title: "PTM slot booking is open", audience: ["Parents"], channels: ["App", "Email"], sentAt: new Date(Date.now() - 6 * 864e5).toISOString(), recipients: 1504, delivered: 1501, emergency: false },
];

export const mockCommunicationService: CommunicationService = {
  async listConversations(user) {
    await delay();
    return clone(convsFor(user)).sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
  },
  async getMessages(conversationId) {
    await delay(200, 450);
    return clone(messages.filter((m) => m.conversationId === conversationId)).sort((a, b) => a.sentAt.localeCompare(b.sentAt));
  },
  async sendMessage(user, conversationId, { body, attachments }) {
    await delay(300, 600);
    const conv = convsFor(user).find((c) => c.id === conversationId);
    if (!conv) notFound("Conversation");
    const msg: ChatMessage = { id: uid("msg"), conversationId, senderId: myIds(user)[0]!, body, attachments, sentAt: new Date().toISOString(), status: "delivered" };
    messages.push(msg);
    conv.lastMessage = body || `📎 ${attachments?.[0]?.name ?? "Attachment"}`;
    conv.lastMessageAt = msg.sentAt;
    return clone(msg);
  },
  async markConversationRead(user, conversationId) {
    await delay(80, 160);
    const conv = convsFor(user).find((c) => c.id === conversationId);
    if (conv) conv.unread = 0;
  },
  async listContacts(user) {
    await delay();
    const portal = portalForRole(user.role);
    if (portal === "student" || portal === "parent") {
      const kids = portal === "parent" ? (user.childIds ?? []) : [user.profileId!];
      const seen = new Set<string>();
      return kids.flatMap((sid) => {
        const s = studentById(sid);
        if (!s) return [];
        return teachers.filter((t) => t.classIds.includes(s.classId) && !seen.has(t.id) && seen.add(t.id)).map((t) => ({ id: t.id, name: t.name, role: "Teacher", subtitle: `${t.subjects[0]} · ${s.name.split(" ")[0]}'s class` }));
      });
    }
    if (portal === "teacher") {
      const t = teachers.find((x) => x.id === user.profileId);
      const parents = students.filter((s) => t?.classIds.includes(s.classId)).map((s) => ({ id: `parent_${s.id}`, name: s.guardians[0]!.name, role: "Parent", subtitle: `Parent of ${s.name} · ${classById(s.classId)?.name}` }));
      const colleagues = staff.slice(0, 6).map((s) => ({ id: s.id, name: s.name, role: s.role, subtitle: s.department }));
      return [...colleagues, ...parents];
    }
    return [...teachers.slice(0, 30).map((t) => ({ id: t.id, name: t.name, role: "Teacher", subtitle: t.subjects[0]! })), ...staff.slice(0, 12).map((s) => ({ id: s.id, name: s.name, role: s.role, subtitle: s.department }))];
  },
  async startConversation(user, contactId) {
    await delay(300, 500);
    const existing = convsFor(user).find((c) => c.participantId === contactId);
    if (existing) return clone(existing);
    const contacts = await this.listContacts(user);
    const c = contacts.find((x) => x.id === contactId);
    if (!c) notFound("Contact");
    const conv: Conversation = { id: uid("cv"), participantId: c.id, participantName: c.name, participantRole: c.role, subtitle: c.subtitle, lastMessage: "Start the conversation", lastMessageAt: new Date().toISOString(), unread: 0 };
    convsFor(user).unshift(conv);
    return clone(conv);
  },
  async listNotices(audience) {
    await delay();
    const map: Record<Portal, string> = { student: "Students", parent: "Parents", teacher: "Teachers", admin: "Staff", platform: "Staff", driver: "Staff" };
    const list = audience && audience !== "admin" ? notices.filter((n) => n.audience.includes("All") || n.audience.includes(map[audience] as never)) : notices;
    return clone(list).sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.postedAt.localeCompare(a.postedAt));
  },
  async createNotice(input) {
    await delay(500, 800);
    const n = { ...input, id: uid("ntc"), postedAt: new Date().toISOString() };
    notices.unshift(n);
    return clone(n);
  },
  async updateNotice(id, patch) {
    await delay(400, 700);
    const n = notices.find((x) => x.id === id);
    if (!n) notFound("Notice");
    Object.assign(n, patch, { id });
    return clone(n);
  },
  async deleteNotice(id) {
    await delay(400, 600);
    const idx = notices.findIndex((x) => x.id === id);
    if (idx < 0) notFound("Notice");
    notices.splice(idx, 1);
  },
  async listMeetings({ teacherId, studentIds }) {
    await delay();
    return clone(meetingRequests.filter((m) => (!teacherId || m.teacherId === teacherId) && (!studentIds || studentIds.includes(m.studentId)))).sort((a, b) => a.preferredDate.localeCompare(b.preferredDate));
  },
  async requestMeeting(input) {
    await delay(600, 900);
    const m = { ...input, id: uid("mt"), createdAt: new Date().toISOString(), status: "Requested" as const };
    meetingRequests.unshift(m);
    return clone(m);
  },
  async updateMeeting(id, patch) {
    await delay(400, 700);
    const m = meetingRequests.find((x) => x.id === id);
    if (!m) notFound("Meeting");
    Object.assign(m, patch, { id });
    return clone(m);
  },
  async broadcast(input) {
    await delay(900, 1400);
    const sizes: Record<string, number> = { All: 2410, Parents: 1504, Students: 920, Teachers: teachers.length, Staff: staff.length };
    const classIds = input.classIds ?? [];
    const recipients = classIds.length
      ? classIds.reduce((a, id) => a + students.filter((st) => st.classId === id).length, 0) * Math.max(1, input.audience.length)
      : input.audience.reduce((a, g) => a + (sizes[g] ?? 30), 0);
    const classLabel = classIds.map((id) => classById(id)?.name).filter(Boolean).join(", ");
    broadcasts.unshift({ id: uid("bc"), title: input.title, audience: input.audience, channels: input.channels, sentAt: new Date().toISOString(), recipients, delivered: Math.round(recipients * 0.99), emergency: !!input.emergency });
    notices.unshift({ id: uid("ntc"), title: classLabel ? `${classLabel}: ${input.title}` : input.title, body: input.body, category: input.emergency ? "Emergency" : input.category, postedBy: input.postedBy ?? "Administration", postedAt: new Date().toISOString(), audience: input.audience as never, pinned: input.emergency });
    return { recipients };
  },
  async listBroadcasts() {
    await delay();
    return clone(broadcasts);
  },
};

// ---------------- Search (respects role scope) ----------------
export const mockSearchService: SearchService = {
  async search(user, query, types) {
    await delay(150, 300);
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    const portal = portalForRole(user.role);
    const base = `/${portal}`;
    const has = (s: string) => s.toLowerCase().includes(q);
    const out: SearchResult[] = [];
    const want = (t: SearchResult["type"]) => !types?.length || types.includes(t);

    // Pages the user can access
    if (want("Page")) for (const g of NAVIGATION[portal]) for (const item of g.items) {
      if (item.permission && !can(user.role, item.permission)) continue;
      if (has(item.label)) out.push({ id: `pg_${item.to}`, type: "Page", title: item.label, subtitle: "Go to page", to: item.to });
    }

    // Platform and driver accounts: pages only. They never search school records.
    if (portal === "platform" || portal === "driver") return out;

    // Scope: which students/classes this user may see.
    let scopeStudents = students;
    let scopeClasses = classes;
    if (portal === "student") { scopeStudents = []; scopeClasses = classes.filter((c) => c.id === studentById(user.profileId!)?.classId); }
    if (portal === "parent") { scopeStudents = students.filter((s) => user.childIds?.includes(s.id)); scopeClasses = classes.filter((c) => scopeStudents.some((s) => s.classId === c.id)); }
    if (portal === "teacher") { const t = teachers.find((x) => x.id === user.profileId); scopeClasses = classes.filter((c) => t?.classIds.includes(c.id)); scopeStudents = students.filter((s) => scopeClasses.some((c) => c.id === s.classId)); }
    if (portal === "admin" && !can(user.role, "students.view")) scopeStudents = [];

    if (want("Student")) scopeStudents.filter((s) => has(s.name) || has(s.admissionNo)).slice(0, 6).forEach((s) => out.push({ id: s.id, type: "Student", title: s.name, subtitle: `${classById(s.classId)?.name} · ${s.admissionNo}`, to: portal === "admin" ? `/admin/students/${s.id}` : portal === "teacher" ? `/teacher/students/${s.id}` : `${base}/performance` }));
    if (want("Teacher")) {
      const visible = portal === "admin" || portal === "teacher" ? teachers : teachers.filter((t) => scopeClasses.some((c) => t.classIds.includes(c.id)));
      visible.filter((t) => has(t.name) || t.subjects.some(has)).slice(0, 5).forEach((t) => out.push({ id: t.id, type: "Teacher", title: t.name, subtitle: `${t.subjects.join(", ")} · ${t.designation}`, to: portal === "admin" ? "/admin/staff" : `${base}/messages` }));
    }
    if (want("Class")) scopeClasses.filter((c) => has(c.name) || has(`${c.grade}-${c.section}`) || has(`${c.grade}${c.section}`)).slice(0, 5).forEach((c) => out.push({ id: c.id, type: "Class", title: c.name, subtitle: `${c.studentCount} students · Room ${c.room}`, to: portal === "teacher" ? `/teacher/classes/${c.id}` : portal === "admin" ? "/admin/academics" : `${base}/timetable` }));
    if (want("Subject")) subjects.filter((s) => has(s.name) || has(s.code)).slice(0, 4).forEach((s) => out.push({ id: s.id, type: "Subject", title: s.name, subtitle: `${s.code} · ${s.type}`, to: portal === "student" ? "/student/subjects" : portal === "admin" ? "/admin/academics" : `${base}` }));
    if (want("Assignment")) assignments.filter((a) => scopeClasses.some((c) => c.id === a.classId) && (has(a.title) || has(a.subject))).slice(0, 5).forEach((a) => out.push({ id: a.id, type: "Assignment", title: a.title, subtitle: `${a.subject} · ${a.className}`, to: `${base}/assignments` }));
    if (want("Exam")) exams.filter((e) => scopeClasses.some((c) => c.id === e.classId) && (has(e.name) || has(e.subject))).slice(0, 5).forEach((e) => out.push({ id: e.id, type: "Exam", title: `${e.name} – ${e.subject}`, subtitle: e.className, to: portal === "parent" ? "/parent/exams-events" : portal === "admin" ? "/admin/examinations" : portal === "teacher" ? "/teacher/exams" : "/student/notices" }));
    // Students only find notices addressed to students or everyone (parent- and staff-only notices stay hidden).
    const noticeVisible = (n: (typeof notices)[number]) => portal !== "student" || n.audience.includes("All") || n.audience.includes("Students");
    if (want("Notice")) notices.filter((n) => noticeVisible(n) && (has(n.title) || has(n.body))).slice(0, 4).forEach((n) => out.push({ id: n.id, type: "Notice", title: n.title, subtitle: `${n.category} notice`, to: portal === "admin" ? "/admin/communication" : `${base}/notices` }));
    if (want("Message")) convsFor(user).filter((c) => has(c.participantName) || has(c.lastMessage)).slice(0, 4).forEach((c) => out.push({ id: c.id, type: "Message", title: c.participantName, subtitle: c.lastMessage, to: `${base}/messages?c=${c.id}` }));
    return out;
  },
};

// ---------------- Profile ----------------
export const mockProfileService: ProfileService = {
  async updateProfile(user, patch) {
    await delay(500, 800);
    denyStudentSettingsWrite(user);
    denyStudentSettingsWrite();
    if (user.profileId === DEMO_IDS.student) {
      const s = studentById(DEMO_IDS.student)!;
      if (patch.phone) s.phone = patch.phone;
      if (patch.address) s.address = patch.address;
    }
    const { address: _ignored, ...rest } = patch;
    void _ignored;
    return { ...user, ...rest };
  },
};
