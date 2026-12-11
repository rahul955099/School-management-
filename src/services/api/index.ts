/**
 * Production HTTP implementations of the service contracts (Phase 2).
 * Endpoints follow REST conventions; adjust paths to the final backend API specification.
 * Pagination/filtering for large collections should move server-side when these are wired up.
 */
import { ServiceError, type LoginResult, type SecondFactorChallenge, type Services } from "../contracts";
import { del, get, httpCollection, patch, post, put, qs, streamText } from "./http";
import type { Portal } from "@/types";

/** The role of the stored session (non-secret profile data), to pick the realm for logout. */
function storedRole(): string | undefined {
  try {
    const raw = localStorage.getItem("acharya-session") ?? sessionStorage.getItem("acharya-session");
    return raw ? (JSON.parse(raw) as { user?: { role?: string } }).user?.role : undefined;
  } catch {
    return undefined;
  }
}

/** Password accepted, second factor still required: no session may be stored yet. */
/** A platform sign-in is waiting for its second factor (nothing is stored yet). */
let pendingPlatform = false;

function pendingPlatformLogin(email: string, secondFactor: SecondFactorChallenge): LoginResult {
  pendingPlatform = true;
  return {
    user: { id: "", name: "", email, phone: "", role: "platform_super_admin", schoolId: "platform" },
    sessionId: "",
    expiresAt: new Date(0).toISOString(),
    secondFactor,
  };
}

const PROMPTS: Record<Portal, string[]> = { student: [], parent: [], teacher: [], admin: [], platform: [], driver: [] };

export const apiServices: Services = {
  auth: {
    // Platform team and schools are separate realms with separate cookies and endpoints.
    login: (input) =>
      input.role === "platform_super_admin"
        ? post<SecondFactorChallenge>("/platform/auth/login", { email: input.identifier, password: input.password }).then((secondFactor) => pendingPlatformLogin(input.identifier, secondFactor))
        : ((pendingPlatform = false), post<LoginResult>("/auth/login", input)),
    logout: () => {
      const platform = pendingPlatform || storedRole() === "platform_super_admin";
      pendingPlatform = false;
      return post(platform ? "/platform/auth/logout" : "/auth/logout");
    },
    selectSchool: (schoolId) => post("/auth/session/school", { schoolId }),
    verifySecondFactor: (input) => post("/platform/auth/totp", input),
    completeTotpEnrollment: (code) => post("/platform/auth/totp/enroll", { code }),
    requestPasswordReset: (identifier) => post("/auth/password/forgot", { identifier }),
    verifyOtp: (identifier, otp) => post("/auth/password/verify-otp", { identifier, otp }),
    resetPassword: (resetToken, newPassword) => post("/auth/password/reset", { resetToken, newPassword }),
    changePassword: (currentPassword, newPassword) => post("/auth/password/change", { currentPassword, newPassword }),
    getDemoAccounts: () => [],
  },
  students: {
    getDashboard: (id) => get(`/students/${id}/dashboard`),
    getParentDashboard: (id) => get(`/parents/me/children/${id}/dashboard`),
    getChildren: () => get("/parents/me/children"),
    get: (id) => get(`/students/${id}`),
    list: () => get("/students"),
    create: (input) => post("/students", input),
    update: (id, p) => patch(`/students/${id}`, p),
    remove: (id) => del(`/students/${id}`),
    promote: (studentIds, toClassId) => post("/students/promote", { studentIds, toClassId }),
    transfer: (id, reason) => post(`/students/${id}/transfer`, { reason }),
    getTimetable: (classId) => get(`/classes/${classId}/timetable`),
    getAssignments: (id) => get(`/students/${id}/assignments`),
    submitAssignment: (id, assignmentId, input) => post(`/students/${id}/assignments/${assignmentId}/submission`, input),
    getSubjects: (id) => get(`/students/${id}/subjects`),
    getMaterials: (id) => get(`/students/${id}/materials`),
    getAchievements: (id) => get(`/students/${id}/achievements`),
    getPerformance: (id) => get(`/students/${id}/performance`),
    getAttendance: (id) => get(`/students/${id}/attendance`),
    getExams: (id) => get(`/students/${id}/exams`),
    getHealth: (id) => get(`/students/${id}/health`),
  },
  teachers: {
    getDashboard: (id) => get(`/teachers/${id}/dashboard`),
    getClasses: (id) => get(`/teachers/${id}/classes`),
    getClassRoster: (classId) => get(`/classes/${classId}/students`),
    getStudents: (id) => get(`/teachers/${id}/students`),
    getSchedule: (id) => get(`/teachers/${id}/timetable`),
    getCalendar: (id) => get(`/teachers/${id}/calendar`),
    getWeakStudents: (id, classId) => get(`/teachers/${id}/insights/weak-students${qs({ classId })}`),
    getAnalytics: (id) => get(`/teachers/${id}/analytics`),
    list: () => get("/teachers"),
    create: (input) => post("/teachers", input),
    update: (id, p) => patch(`/teachers/${id}`, p),
    remove: (id) => del(`/teachers/${id}`),
  },
  attendance: {
    getSheet: (classId, date) => get(`/attendance/classes/${classId}${qs({ date })}`),
    saveSheet: (classId, date, entries) => put(`/attendance/classes/${classId}${qs({ date })}`, { entries }),
    getClassHistory: (classId, days) => get(`/attendance/classes/${classId}/history${qs({ days })}`),
    getSchoolOverview: () => get("/attendance/overview"),
    getStaffAttendance: (date) => get(`/attendance/staff${qs({ date })}`),
  },
  assignments: {
    listByTeacher: (id) => get(`/teachers/${id}/assignments`),
    listByClass: (classId) => get(`/classes/${classId}/assignments`),
    create: (input) => post("/assignments", input),
    update: (id, p) => patch(`/assignments/${id}`, p),
    remove: (id) => del(`/assignments/${id}`),
    getSubmissions: (id) => get(`/assignments/${id}/submissions`),
    grade: (submissionId, input) => post(`/submissions/${submissionId}/grade`, input),
  },
  exams: {
    list: (f) => get(`/exams${qs({ classId: f?.classId, classIds: f?.classIds })}`),
    create: (input) => post("/exams", input),
    update: (id, p) => patch(`/exams/${id}`, p),
    remove: (id) => del(`/exams/${id}`),
    getMarks: (id) => get(`/exams/${id}/marks`),
    saveMarks: (id, entries) => put(`/exams/${id}/marks`, { entries }),
    publish: (examIds) => post("/exams/publish", { examIds }),
    getQuestionBank: (subject) => get(`/question-bank${qs({ subject })}`),
    addQuestion: (q) => post("/question-bank", q),
    removeQuestion: (id) => del(`/question-bank/${id}`),
    generateMockTest: (config) => post("/mock-tests", config),
    submitMockTest: (studentId, test, answers, timeTakenSecs) => post(`/mock-tests/${test.id}/submit`, { studentId, answers, timeTakenSecs }),
    getMockHistory: (studentId) => get(`/students/${studentId}/mock-tests`),
    getMockQuestionsFor: () => [],
    getMockCatalog: () => get("/mock-tests/catalog"),
  },
  fees: {
    listInvoices: (f) => get(`/fees/invoices${qs({ studentId: f?.studentId })}`),
    listPayments: (f) => get(`/fees/payments${qs({ studentId: f?.studentId })}`),
    summary: () => get("/fees/summary"),
    recordPayment: (invoiceId, input) => post(`/fees/invoices/${invoiceId}/payments`, input),
    applyConcession: (invoiceId, input) => post(`/fees/invoices/${invoiceId}/concessions`, input),
    refund: (paymentId, input) => post(`/fees/payments/${paymentId}/refunds`, input),
    sendReminders: (invoiceIds) => post("/fees/reminders", { invoiceIds }),
    createInvoice: (input) => post("/fees/invoices", input),
    structures: httpCollection("/fees/structures"),
  },
  finance: {
    summary: () => get("/finance/summary"),
    transactions: httpCollection("/finance/transactions"),
    budgets: httpCollection("/finance/budgets"),
  },
  admin: {
    overview: () => get("/admin/overview"),
    getSchoolProfile: () => get("/school/profile"),
    updateSchoolProfile: (p) => patch("/school/profile", p),
    approveAdmission: (id, input) => post(`/admissions/${id}/approve`, input),
    rejectAdmission: (id, reason) => post(`/admissions/${id}/reject`, { reason }),
    getRolePermissions: () => get("/rbac/roles"),
    setRolePermissions: (role, permissions) => put(`/rbac/roles/${role}`, { permissions }),
    generateCredentials: (userId) => post(`/users/${userId}/credentials`),
    getTimetable: (classId) => get(`/classes/${classId}/timetable`),
    saveTimetableSlot: (slot) => put(`/timetable/slots/${slot.id}`, slot),
    findConflicts: (classId) => get(`/classes/${classId}/timetable/conflicts`),
    availableSubstitutes: (day, period) => get(`/timetable/substitutes${qs({ day, period })}`),
    collections: {
      teachers: httpCollection("/teachers"), staff: httpCollection("/staff"), admissions: httpCollection("/admissions"), classes: httpCollection("/classes"),
      subjects: httpCollection("/subjects"), events: httpCollection("/events"), leaves: httpCollection("/leave-requests"), vehicles: httpCollection("/transport/vehicles"),
      drivers: httpCollection("/transport/drivers"), routes: httpCollection("/transport/routes"), books: httpCollection("/library/books"), bookIssues: httpCollection("/library/issues"),
      inventory: httpCollection("/inventory"), users: httpCollection("/users"), auditLogs: httpCollection("/audit-logs"), academicYears: httpCollection("/academic-years"),
      gradeScale: httpCollection("/grade-scale"), templates: httpCollection("/communication/templates"),
    },
  },
  notifications: {
    list: () => get("/notifications"),
    markRead: (_u, ids) => post("/notifications/read", { ids }),
    markAllRead: () => post("/notifications/read-all"),
    remove: (_u, id) => del(`/notifications/${id}`),
    getPreferences: () => get("/notifications/preferences"),
    savePreferences: (_u, prefs) => put("/notifications/preferences", prefs),
    subscribe: (_u, cb) => {
      const base = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "/api/v1";
      const es = new EventSource(`${base}/notifications/stream`, { withCredentials: true });
      es.onmessage = (e) => cb(JSON.parse(e.data));
      return () => es.close();
    },
  },
  communication: {
    listConversations: () => get("/conversations"),
    getMessages: (id) => get(`/conversations/${id}/messages`),
    sendMessage: (_u, id, input) => post(`/conversations/${id}/messages`, input),
    markConversationRead: (_u, id) => post(`/conversations/${id}/read`),
    listContacts: () => get("/conversations/contacts"),
    startConversation: (_u, contactId) => post("/conversations", { contactId }),
    listNotices: (audience) => get(`/notices${qs({ audience })}`),
    createNotice: (input) => post("/notices", input),
    updateNotice: (id, p) => patch(`/notices/${id}`, p),
    deleteNotice: (id) => del(`/notices/${id}`),
    listMeetings: (f) => get(`/meetings${qs({ teacherId: f.teacherId, studentIds: f.studentIds })}`),
    requestMeeting: (input) => post("/meetings", input),
    updateMeeting: (id, p) => patch(`/meetings/${id}`, p),
    broadcast: (input) => post("/communication/broadcasts", input),
    listBroadcasts: () => get("/communication/broadcasts"),
  },
  ai: {
    chat: async (req, onToken, signal) => {
      const { user: _u, ...body } = req;
      void _u;
      const text = await streamText("/ai/chat", body, onToken, signal);
      return { conversationId: req.conversationId ?? "", message: { id: crypto.randomUUID(), role: "assistant", content: text, createdAt: new Date().toISOString() } };
    },
    listConversations: () => get("/ai/conversations"),
    deleteConversation: (_u, id) => del(`/ai/conversations/${id}`),
    sendFeedback: (messageId, feedback, comment) => post(`/ai/messages/${messageId}/feedback`, { feedback, comment }),
    suggestedPrompts: (portal) => PROMPTS[portal],
    generate: (tool, input, onToken) => streamText(`/ai/tools/${tool}`, input, onToken),
    insights: (portal) => get(`/ai/insights${qs({ portal })}`),
  },
  search: { search: (_u, query, types) => get(`/search${qs({ q: query, types })}`) },
  profile: { updateProfile: (_u, p) => patch("/me", p) },
  // Platform administration. The backend must authorise every call as Platform Super Admin.
  platform: {
    overview: () => get("/platform/overview"),
    listSchools: (q = {}) => get(`/platform/schools${qs({ q: q.q, status: q.status, planId: q.planId })}`),
    getSchool: (id) => get(`/platform/schools/${id}`),
    setSchoolStatus: (id, status, reason) => post(`/platform/schools/${id}/status`, { status, reason }),
    listRegistrations: () => get("/platform/registrations"),
    reviewRegistration: (id, decision, note) => post(`/platform/registrations/${id}/review`, { decision, note }),
    listPlans: () => get("/platform/plans"),
    listSubscriptionAlerts: () => get("/platform/subscriptions/alerts"),
    listPlatformUsers: () => get("/platform/users"),
    analytics: () => get("/platform/analytics"),
    listSupportTickets: () => get("/platform/support/tickets"),
    updateTicket: (id, p) => patch(`/platform/support/tickets/${id}`, p),
    listAuditLogs: () => get("/platform/audit-logs"),
    getSettings: () => get("/platform/settings"),
    updateSettings: (p) => patch("/platform/settings", p),
  },
  // Driver endpoints are scoped by the session: the server resolves the driver, bus and route.
  driver: {
    getDashboard: () => get("/driver/me/dashboard"),
    getProfile: () => get("/driver/me"),
    getTodayTrip: () => get("/driver/me/trips/today"),
    startTrip: () => post("/driver/me/trips/today/start"),
    pauseTrip: (reason) => post("/driver/me/trips/today/pause", { reason }),
    resumeTrip: () => post("/driver/me/trips/today/resume"),
    endTrip: () => post("/driver/me/trips/today/end"),
    arriveAtStop: () => post("/driver/me/trips/today/arrive"),
    markStudent: (studentId, status) => post(`/driver/me/trips/today/students/${studentId}`, { status }),
    getTripHistory: () => get("/driver/me/trips"),
    getChecklist: () => get("/driver/me/checklist/today"),
    submitChecklist: (input) => put("/driver/me/checklist/today", input),
    getVerification: () => get("/driver/me/verification"),
    // A real implementation must use a vetted liveness/face-match provider with explicit consent (Phase 3+).
    startFaceVerification: () => Promise.reject(new ServiceError("FORBIDDEN", "Face verification is not available yet. Use a one-time code.")),
    requestVerificationOtp: () => post("/driver/me/verification/otp"),
    verifyVerificationOtp: (otp) => post("/driver/me/verification/otp/verify", { otp }),
    requestManagerApproval: (reason) => post("/driver/me/verification/approval", { reason }),
    getAttendance: () => get("/driver/me/attendance"),
    checkIn: () => post("/driver/me/attendance/check-in"),
    checkOut: () => post("/driver/me/attendance/check-out"),
    getGpsTrack: () => get("/driver/me/gps"),
    getStudentEmergencyContact: (studentId) => get(`/driver/me/trips/today/students/${studentId}/emergency-contact`),
    raiseEmergency: (input) => post("/driver/me/emergencies", input),
  },
};
