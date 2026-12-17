/**
 * Service contracts — the seam between the UI and the backend.
 * UI code depends only on these interfaces (via `@/services`). Phase 1 ships mock
 * implementations (services/mock); Phase 2 implements the same interfaces over HTTP
 * (services/api). Swapping is controlled by VITE_USE_MOCK_API.
 */
import type {
  Achievement, AdmissionApplication, AIConversation, AIMessage, AppNotification, Assignment, AttendanceRecord,
  AttendanceSheetEntry, AttendanceStatus, Attachment, AuditLog, Book, BookIssue, Budget, CalendarEvent, ChatMessage,
  ClassSection, Conversation, Driver, Exam, FeeInvoice, FeeStructure, HealthRecord, ID, InventoryItem, LeaveRequest,
  MarkEntry, MeetingRequest, MockQuestion, MockTest, MockTestConfig, MockTestResult, Notice, NotificationCategory, Payment,
  Portal, Role, SchoolProfile, SessionUser, Staff, Student, StudentAssignment, StudyMaterial, Subject, SubjectProgress,
  SubjectResult, Submission, Teacher, TermResult, TimetableSlot, Transaction, TransportRoute, UserAccount, Vehicle,
  ActivityItem, NoticeCategory, Paginated,
  BoardingStatus, DriverAttendanceRecord, DriverProfile, DriverTrip, DriverVerification, GpsPing, PlanId, PlatformActivity,
  PlatformSettings, PlatformUser, School, SchoolBoard, SchoolRegistration, SchoolStatus, StudentEmergencyContact, SubscriptionAlert,
  SubscriptionPlan, SubscriptionStatus, SupportTicket, TripHistoryItem, VehicleChecklist,
} from "@/types";
import type { PageQueryInput } from "@/shared/schemas/pagination";

// ---------------- Errors ----------------
export type ServiceErrorCode =
  | "INVALID_CREDENTIALS" | "ACCOUNT_LOCKED" | "ROLE_MISMATCH" | "INVALID_OTP" | "OTP_EXPIRED" | "SESSION_EXPIRED"
  | "FORBIDDEN" | "NOT_FOUND" | "VALIDATION" | "CONFLICT" | "NETWORK" | "UNKNOWN"
  // Phase 2 (additive): the account exists but has been deactivated by an administrator.
  | "ACCOUNT_DISABLED"
  // Phase 3 (additive): too many attempts in a short time (HTTP 429); details.retryAfterSecs when known.
  | "RATE_LIMITED";

export class ServiceError extends Error {
  constructor(public code: ServiceErrorCode, message: string, public details?: Record<string, unknown>) {
    super(message);
    this.name = "ServiceError";
  }
}

// ---------------- Generic collection ----------------
/**
 * Server-side pagination contract (see src/shared/schemas/pagination.ts for the wire format).
 * `list()` is kept unchanged for existing screens; new and migrated screens should use
 * `listPage()` so large, multi-school datasets are never loaded in full.
 */
export type { PageQuery, PageQueryInput } from "@/shared/schemas/pagination";

export interface CollectionService<T extends { id: ID }> {
  list(): Promise<T[]>;
  /** One page of results: search, exact-match filters and sort are applied by the implementation. */
  listPage(query: PageQueryInput): Promise<Paginated<T>>;
  get(id: ID): Promise<T>;
  create(input: Omit<T, "id">): Promise<T>;
  update(id: ID, patch: Partial<T>): Promise<T>;
  remove(id: ID): Promise<void>;
}

// ---------------- Auth ----------------
export interface LoginInput {
  identifier: string; // email or E.164 phone (+919876543210)
  password: string;
  role: Role;
  remember: boolean;
}
export interface LoginResult {
  user: SessionUser;
  /** Opaque id for the mock session. Real sessions use HttpOnly cookies the frontend never reads. */
  sessionId: string;
  expiresAt: string;
  mustChangePassword?: boolean;
  /**
   * Phase 3: the account can use more than one school with this role. Nothing is granted until
   * one is chosen with `auth.selectSchool`; the server re-validates the membership every time.
   */
  requiresSchoolSelection?: boolean;
  schools?: SchoolChoice[];
  /**
   * Phase 3: Platform team sign-in is not complete until a second factor is given. While this is
   * set, `user` is only a placeholder: do not store the session; call `verifySecondFactor` or
   * `completeTotpEnrollment` (first sign-in) and use their result instead.
   */
  secondFactor?: SecondFactorChallenge;
}
export interface SchoolChoice {
  id: string;
  name: string;
  current?: boolean;
}
export type SecondFactorChallenge =
  | { step: "totp" }
  /** First sign-in: show the otpauth URL / secret once so an authenticator app can be set up. */
  | { step: "enroll"; otpauthUrl: string; secret: string };
export interface DemoAccount {
  role: Role;
  name: string;
  identifier: string;
  password: string;
}
export interface AuthService {
  login(input: LoginInput): Promise<LoginResult>;
  logout(): Promise<void>;
  requestPasswordReset(identifier: string): Promise<{ maskedDestination: string; channel: "SMS" | "Email"; resendAfterSecs: number }>;
  verifyOtp(identifier: string, otp: string): Promise<{ resetToken: string }>;
  resetPassword(resetToken: string, newPassword: string): Promise<void>;
  changePassword(currentPassword: string, newPassword: string): Promise<void>;
  /** Phase 3: choose or switch school. Only a choice: the server re-validates membership and rotates the session. */
  selectSchool(schoolId: string): Promise<LoginResult>;
  /** Phase 3: platform second factor (authenticator code or one recovery code). */
  verifySecondFactor(input: { code: string } | { recoveryCode: string }): Promise<LoginResult & { recoveryCodesRemaining?: number }>;
  /** Phase 3: first platform sign-in. Returns 10 one-time recovery codes, shown once. */
  completeTotpEnrollment(code: string): Promise<LoginResult & { recoveryCodes: string[] }>;
  /** Development-only demo accounts. The API implementation returns []. */
  getDemoAccounts(): DemoAccount[];
}

// ---------------- Students & parents ----------------
export interface AttendanceSummary {
  percentage: number;
  present: number;
  absent: number;
  late: number;
  halfDay: number;
  medicalLeave: number;
  totalDays: number;
  week: { day: string; date: string; status: AttendanceStatus }[];
  monthly: { month: string; percentage: number }[];
}
export interface AIRecommendation {
  id: ID;
  title: string;
  description: string;
  type: "practice" | "revision" | "resource" | "habit" | "alert";
  subject?: string;
  confidence: number; // 0..1 — shown as an estimate, never as certainty
}
export interface StudentPerformance {
  overall: number;
  classAverage: number;
  rank: number;
  classSize: number;
  subjects: SubjectResult[];
  terms: TermResult[];
  trend: { test: string; score: number; classAverage: number }[];
  prediction: { expectedRange: [number, number]; confidence: number; drivers: string[] };
}
export interface StudentDashboard {
  student: Student;
  attendance: AttendanceSummary;
  pendingAssignments: StudentAssignment[];
  upcomingExams: Exam[];
  notices: Notice[];
  todaySchedule: TimetableSlot[];
  subjectPerformance: { subject: string; score: number; classAverage: number }[];
  achievements: Achievement[];
  events: CalendarEvent[];
  recommendations: AIRecommendation[];
}
export interface ParentDashboard extends StudentDashboard {
  fees: { total: number; paid: number; pending: number; nextDue?: FeeInvoice };
  meetings: MeetingRequest[];
  health: HealthRecord | null;
  performance: StudentPerformance;
}
export interface StudentService {
  getDashboard(studentId: ID): Promise<StudentDashboard>;
  getParentDashboard(studentId: ID): Promise<ParentDashboard>;
  getChildren(user: SessionUser): Promise<Student[]>;
  get(studentId: ID): Promise<Student>;
  list(): Promise<Student[]>;
  create(input: Omit<Student, "id" | "rollNo" | "attendancePct" | "gpa">): Promise<Student>;
  update(studentId: ID, patch: Partial<Student>): Promise<Student>;
  remove(studentId: ID): Promise<void>;
  promote(studentIds: ID[], toClassId: ID): Promise<number>;
  transfer(studentId: ID, reason: string): Promise<Student>;
  getTimetable(classId: ID): Promise<TimetableSlot[]>;
  getAssignments(studentId: ID): Promise<StudentAssignment[]>;
  submitAssignment(studentId: ID, assignmentId: ID, input: { files: Attachment[]; comment?: string }): Promise<Submission>;
  getSubjects(studentId: ID): Promise<SubjectProgress[]>;
  getMaterials(studentId: ID): Promise<StudyMaterial[]>;
  getAchievements(studentId: ID): Promise<Achievement[]>;
  getPerformance(studentId: ID): Promise<StudentPerformance>;
  getAttendance(studentId: ID): Promise<{ records: AttendanceRecord[]; summary: AttendanceSummary }>;
  getExams(studentId: ID): Promise<Exam[]>;
  getHealth(studentId: ID): Promise<HealthRecord | null>;
}

// ---------------- Teachers ----------------
export interface TeacherClass extends ClassSection {
  subject: string;
  isClassTeacher: boolean;
  averageAttendance: number;
  averageScore: number;
  syllabusProgress: number;
  nextPeriod?: TimetableSlot;
}
export interface WeakStudent {
  student: Student;
  className: string;
  subject: string;
  recentScores: number[];
  average: number;
  attendancePct: number;
  risk: "High" | "Medium";
  predictedScore: [number, number];
  reasons: string[];
}
export interface TeacherDashboard {
  teacher: Teacher;
  totals: { students: number; classes: number; averageAttendance: number; averagePerformance: number; pendingEvaluations: number };
  todaySchedule: TimetableSlot[];
  classPerformance: { className: string; average: number; attendance: number }[];
  pendingEvaluations: Assignment[];
  weakStudents: WeakStudent[];
  activities: ActivityItem[];
  meetings: MeetingRequest[];
}
export interface TeacherService {
  getDashboard(teacherId: ID): Promise<TeacherDashboard>;
  getClasses(teacherId: ID): Promise<TeacherClass[]>;
  getClassRoster(classId: ID): Promise<Student[]>;
  getStudents(teacherId: ID): Promise<(Student & { className: string })[]>;
  getSchedule(teacherId: ID): Promise<TimetableSlot[]>;
  getCalendar(teacherId: ID): Promise<CalendarEvent[]>;
  getWeakStudents(teacherId: ID, classId?: ID): Promise<WeakStudent[]>;
  getAnalytics(teacherId: ID): Promise<{
    overallAverage: number; improvement: number; totalStudents: number; topPerformers: { name: string; className: string; score: number }[];
    monthly: Record<string, number | string>[]; subjectWise: { className: string; average: number; highest: number; lowest: number; passRate: number }[];
    distribution: { band: string; count: number }[];
  }>;
  list(): Promise<Teacher[]>;
  create(input: Omit<Teacher, "id">): Promise<Teacher>;
  update(id: ID, patch: Partial<Teacher>): Promise<Teacher>;
  remove(id: ID): Promise<void>;
}

// ---------------- Attendance ----------------
export interface AttendanceService {
  getSheet(classId: ID, date: string): Promise<{ entries: AttendanceSheetEntry[]; submitted: boolean; lastEditedBy?: string }>;
  saveSheet(classId: ID, date: string, entries: AttendanceSheetEntry[], editor: string): Promise<void>;
  getClassHistory(classId: ID, days?: number): Promise<{ date: string; present: number; absent: number; late: number; total: number }[]>;
  getSchoolOverview(): Promise<{
    today: { percentage: number; present: number; absent: number; late: number; total: number };
    weeklyAverage: number;
    byGrade: { grade: string; percentage: number }[];
    weekly: { day: string; students: number; teachers: number }[];
    monthly: { month: string; percentage: number }[];
    lowAttendance: { student: Student; className: string; percentage: number }[];
    lateArrivals: { student: Student; className: string; count: number }[];
  }>;
  getStaffAttendance(date: string): Promise<{ id: ID; name: string; role: string; status: AttendanceStatus; checkIn?: string }[]>;
}

// ---------------- Assignments ----------------
export interface AssignmentService {
  listByTeacher(teacherId: ID): Promise<Assignment[]>;
  listByClass(classId: ID): Promise<Assignment[]>;
  create(input: Omit<Assignment, "id" | "submissionsCount" | "totalStudents" | "className" | "teacherName">): Promise<Assignment>;
  update(id: ID, patch: Partial<Assignment>): Promise<Assignment>;
  remove(id: ID): Promise<void>;
  getSubmissions(assignmentId: ID): Promise<Submission[]>;
  grade(submissionId: ID, input: { marks: number; feedback: string }): Promise<Submission>;
}

// ---------------- Exams ----------------
export interface QuestionBankItem {
  id: ID;
  subject: string;
  chapter: string;
  type: "MCQ" | "Short Answer" | "Long Answer" | "Numerical";
  difficulty: "Easy" | "Medium" | "Hard";
  marks: number;
  text: string;
  options?: string[];
  answer?: string;
  source: "Teacher" | "Assistant draft (reviewed)";
}
export interface ExamService {
  list(filter?: { classIds?: ID[]; classId?: ID }): Promise<Exam[]>;
  create(input: Omit<Exam, "id">): Promise<Exam>;
  update(id: ID, patch: Partial<Exam>): Promise<Exam>;
  remove(id: ID): Promise<void>;
  getMarks(examId: ID): Promise<MarkEntry[]>;
  saveMarks(examId: ID, entries: MarkEntry[]): Promise<void>;
  publish(examIds: ID[]): Promise<number>;
  getQuestionBank(subject?: string): Promise<QuestionBankItem[]>;
  addQuestion(q: Omit<QuestionBankItem, "id">): Promise<QuestionBankItem>;
  removeQuestion(id: ID): Promise<void>;
  generateMockTest(config: MockTestConfig): Promise<MockTest>;
  submitMockTest(studentId: ID, test: MockTest, answers: (number | null)[], timeTakenSecs: number): Promise<MockTestResult>;
  getMockHistory(studentId: ID): Promise<MockTestResult[]>;
  getMockQuestionsFor(subject: string): MockQuestion[];
  /** Subjects and topics available for self-practice mock tests. */
  getMockCatalog(): Promise<{ subject: string; topics: string[] }[]>;
}

// ---------------- Fees & finance ----------------
export interface FeeSummary {
  collected: number;
  pending: number;
  overdue: number;
  invoiceCount: number;
  collectionRate: number;
  byGrade: { grade: string; collected: number; pending: number }[];
  monthly: { month: string; collected: number }[];
  methods: { method: string; amount: number }[];
}
export interface FeeService {
  listInvoices(filter?: { studentId?: ID }): Promise<FeeInvoice[]>;
  listPayments(filter?: { studentId?: ID }): Promise<Payment[]>;
  summary(): Promise<FeeSummary>;
  recordPayment(invoiceId: ID, input: { amount: number; method: Payment["method"]; reference?: string }): Promise<Payment>;
  applyConcession(invoiceId: ID, input: { amount: number; type: "Scholarship" | "Discount" | "Waiver"; reason: string }): Promise<FeeInvoice>;
  refund(paymentId: ID, input: { amount: number; reason: string }): Promise<Payment>;
  sendReminders(invoiceIds: ID[]): Promise<number>;
  createInvoice(input: { studentId: ID; term: string; dueDate: string; items: { category: string; amount: number }[] }): Promise<FeeInvoice>;
  structures: CollectionService<FeeStructure>;
}
export interface FinanceService {
  summary(): Promise<{
    revenue: number; expenses: number; net: number; budgetRemaining: number; revenueChange: number; expenseChange: number;
    monthly: { month: string; income: number; expenses: number; profit: number }[];
    expenseBreakdown: { category: string; amount: number }[];
    forecast: { month: string; projected: number; low: number; high: number }[];
    outstanding: number;
  }>;
  transactions: CollectionService<Transaction>;
  budgets: CollectionService<Budget>;
}

// ---------------- Admin / analytics ----------------
export interface AIInsight {
  id: ID;
  title: string;
  detail: string;
  severity: "info" | "warning" | "critical" | "positive";
  metric?: string;
  action?: { label: string; to: string };
}
export interface AdminOverview {
  totals: { students: number; teachers: number; staff: number; classes: number; newAdmissions: number };
  attendanceToday: number;
  fees: { collectedThisMonth: number; pending: number; overdue: number };
  revenue: { month: string; revenue: number; expenses: number }[];
  monthlyRevenue: number;
  monthlyExpenses: number;
  classPerformance: { grade: string; average: number }[];
  expenseBreakdown: { category: string; amount: number }[];
  activities: ActivityItem[];
  insights: AIInsight[];
  genderSplit: { label: string; value: number }[];
}
export interface AdminService {
  overview(): Promise<AdminOverview>;
  getSchoolProfile(): Promise<SchoolProfile>;
  updateSchoolProfile(patch: Partial<SchoolProfile>): Promise<SchoolProfile>;
  approveAdmission(id: ID, input: { classId: ID }): Promise<AdmissionApplication>;
  rejectAdmission(id: ID, reason: string): Promise<AdmissionApplication>;
  getRolePermissions(): Promise<Record<Role, string[]>>;
  setRolePermissions(role: Role, permissions: string[]): Promise<void>;
  generateCredentials(userId: ID): Promise<{ username: string; temporaryPassword: string; expiresAt: string }>;
  getTimetable(classId: ID): Promise<TimetableSlot[]>;
  saveTimetableSlot(slot: TimetableSlot): Promise<{ slot: TimetableSlot; conflicts: TimetableSlot[] }>;
  findConflicts(classId: ID): Promise<{ slotId: ID; with: TimetableSlot }[]>;
  availableSubstitutes(day: string, period: number): Promise<Teacher[]>;
  collections: {
    teachers: CollectionService<Teacher>;
    staff: CollectionService<Staff>;
    admissions: CollectionService<AdmissionApplication>;
    classes: CollectionService<ClassSection>;
    subjects: CollectionService<Subject>;
    events: CollectionService<CalendarEvent>;
    leaves: CollectionService<LeaveRequest>;
    vehicles: CollectionService<Vehicle>;
    drivers: CollectionService<Driver>;
    routes: CollectionService<TransportRoute>;
    books: CollectionService<Book>;
    bookIssues: CollectionService<BookIssue>;
    inventory: CollectionService<InventoryItem>;
    users: CollectionService<UserAccount>;
    auditLogs: CollectionService<AuditLog>;
    academicYears: CollectionService<{ id: ID; name: string; start: string; end: string; status: "Active" | "Upcoming" | "Closed" }>;
    gradeScale: CollectionService<{ id: ID; grade: string; min: number; max: number; points: number; remark: string }>;
    templates: CollectionService<{ id: ID; name: string; channel: string; body: string }>;
  };
}

// ---------------- Notifications ----------------
export interface NotificationPreferences {
  channels: { inApp: boolean; email: boolean; sms: boolean; push: boolean };
  categories: Record<NotificationCategory, boolean>;
  quietHours: { enabled: boolean; from: string; to: string };
}
export interface NotificationService {
  list(user: SessionUser): Promise<AppNotification[]>;
  markRead(user: SessionUser, ids: ID[]): Promise<void>;
  markAllRead(user: SessionUser): Promise<void>;
  remove(user: SessionUser, id: ID): Promise<void>;
  getPreferences(user: SessionUser): Promise<NotificationPreferences>;
  savePreferences(user: SessionUser, prefs: NotificationPreferences): Promise<void>;
  /** Live updates. Mock: emits a sample notification shortly after sign-in. Real: WebSocket/SSE. */
  subscribe(user: SessionUser, cb: (n: AppNotification) => void): () => void;
}

// ---------------- Communication ----------------
export interface CommunicationService {
  listConversations(user: SessionUser): Promise<Conversation[]>;
  getMessages(conversationId: ID): Promise<ChatMessage[]>;
  sendMessage(user: SessionUser, conversationId: ID, input: { body: string; attachments?: Attachment[] }): Promise<ChatMessage>;
  markConversationRead(user: SessionUser, conversationId: ID): Promise<void>;
  listContacts(user: SessionUser): Promise<{ id: ID; name: string; role: string; subtitle: string }[]>;
  startConversation(user: SessionUser, contactId: ID): Promise<Conversation>;
  listNotices(audience?: Portal): Promise<Notice[]>;
  createNotice(input: Omit<Notice, "id" | "postedAt">): Promise<Notice>;
  updateNotice(id: ID, patch: Partial<Notice>): Promise<Notice>;
  deleteNotice(id: ID): Promise<void>;
  listMeetings(filter: { teacherId?: ID; studentIds?: ID[] }): Promise<MeetingRequest[]>;
  requestMeeting(input: Omit<MeetingRequest, "id" | "createdAt" | "status">): Promise<MeetingRequest>;
  updateMeeting(id: ID, patch: Partial<MeetingRequest>): Promise<MeetingRequest>;
  broadcast(input: { title: string; body: string; audience: string[]; channels: ("App" | "SMS" | "Email")[]; category: NoticeCategory; emergency?: boolean; /** Limit to these classes (students + their parents). */ classIds?: ID[]; postedBy?: string }): Promise<{ recipients: number }>;
  listBroadcasts(): Promise<{ id: ID; title: string; audience: string[]; channels: string[]; sentAt: string; recipients: number; emergency: boolean; delivered: number }[]>;
}

// ---------------- AI ----------------
export interface AIChatRequest {
  user: SessionUser;
  conversationId?: ID;
  message: string;
  attachments?: Attachment[];
  context?: { subject?: string; grade?: string; childId?: ID; mode?: string };
}
export interface AIService {
  chat(req: AIChatRequest, onToken?: (partial: string) => void, signal?: AbortSignal): Promise<{ conversationId: ID; message: AIMessage }>;
  listConversations(user: SessionUser): Promise<AIConversation[]>;
  deleteConversation(user: SessionUser, id: ID): Promise<void>;
  sendFeedback(messageId: ID, feedback: "up" | "down", comment?: string): Promise<void>;
  suggestedPrompts(portal: Portal): string[];
  /** Teacher/admin generation tools. Output is a DRAFT that a human must review. */
  generate(tool: AIToolKind, input: Record<string, string | number>, onToken?: (partial: string) => void): Promise<string>;
  insights(portal: Portal, subjectId?: ID): Promise<AIInsight[]>;
}
export type AIToolKind = "lesson-plan" | "question-paper" | "mcq" | "worksheet" | "weak-summary" | "remedial" | "parent-summary";

// ---------------- Search ----------------
export type SearchResultType = "Student" | "Teacher" | "Class" | "Subject" | "Assignment" | "Exam" | "Notice" | "Message" | "Page";
export interface SearchResult {
  id: ID;
  type: SearchResultType;
  title: string;
  subtitle: string;
  to: string;
}
export interface SearchService {
  search(user: SessionUser, query: string, types?: SearchResultType[]): Promise<SearchResult[]>;
}

// ---------------- Profile ----------------
export interface ProfileService {
  updateProfile(user: SessionUser, patch: { name?: string; email?: string; phone?: string; avatarUrl?: string; address?: string }): Promise<SessionUser>;
}

// ---------------- Platform administration (Platform Super Admin) ----------------
/**
 * Cross-school SaaS administration. Returns school-level aggregates only: no method here
 * returns individual student, parent or staff records of a school.
 */
export interface PlatformOverview {
  schools: { total: number; active: number; inactive: number; trial: number };
  subscriptions: Record<SubscriptionStatus, number>;
  platformUsers: { total: number; active: number };
  /** Sum of school-reported counts (aggregate, not records). */
  schoolUsers: { students: number; teachers: number; staff: number; parents: number };
  /** Sample revenue figures, INR. Not connected to any billing system. */
  revenue: { monthly: number; annual: number; trend: { month: string; revenue: number }[] };
  recentRegistrations: SchoolRegistration[];
  recentActivity: PlatformActivity[];
  alerts: SubscriptionAlert[];
}
export interface PlatformAnalytics {
  growth: { month: string; schools: number; newSchools: number }[];
  planMix: { planId: PlanId; name: string; schools: number }[];
  byBoard: { board: SchoolBoard; schools: number }[];
  byState: { state: string; schools: number }[];
  usage: { month: string; activeUsers: number; aiQueries: number }[];
  churnRatePct: number;
  avgStudentsPerSchool: number;
}
export interface SchoolListQuery {
  q?: string;
  status?: SchoolStatus | "All";
  planId?: PlanId | "All";
}
export type RegistrationDecision = "Approved" | "Rejected" | "Needs information";
export interface PlatformService {
  overview(): Promise<PlatformOverview>;
  listSchools(query?: SchoolListQuery): Promise<School[]>;
  getSchool(id: ID): Promise<School>;
  /** Activate or deactivate a school workspace. A reason is required and audit-logged. */
  setSchoolStatus(id: ID, status: "Active" | "Inactive", reason: string): Promise<School>;
  listRegistrations(): Promise<SchoolRegistration[]>;
  reviewRegistration(id: ID, decision: RegistrationDecision, note: string): Promise<SchoolRegistration>;
  listPlans(): Promise<SubscriptionPlan[]>;
  listSubscriptionAlerts(): Promise<SubscriptionAlert[]>;
  listPlatformUsers(): Promise<PlatformUser[]>;
  analytics(): Promise<PlatformAnalytics>;
  listSupportTickets(): Promise<SupportTicket[]>;
  updateTicket(id: ID, patch: Partial<Pick<SupportTicket, "status" | "priority" | "assignee">>): Promise<SupportTicket>;
  listAuditLogs(): Promise<AuditLog[]>;
  getSettings(): Promise<PlatformSettings>;
  updateSettings(patch: Partial<PlatformSettings>): Promise<PlatformSettings>;
}

// ---------------- Bus driver ----------------
/**
 * Scoped to the signed-in driver: the server resolves the driver, bus and route from the
 * session, so a driver can never request another bus or route. Student data is minimised.
 */
export interface DriverDashboard {
  profile: DriverProfile;
  trip: DriverTrip;
  verification: DriverVerification;
  checklistToday: VehicleChecklist | null;
  attendanceToday: DriverAttendanceRecord | null;
  recentTrips: TripHistoryItem[];
}
export type ChecklistInput = Pick<VehicleChecklist, "items" | "fuelLevel" | "odometerKm">;
export type EmergencyKind = "Breakdown" | "Accident" | "Medical" | "Traffic delay" | "Other";
export interface DriverService {
  getDashboard(): Promise<DriverDashboard>;
  getProfile(): Promise<DriverProfile>;
  getTodayTrip(): Promise<DriverTrip>;
  /** Requires identity verification and today's vehicle checklist. */
  startTrip(): Promise<DriverTrip>;
  pauseTrip(reason?: string): Promise<DriverTrip>;
  resumeTrip(): Promise<DriverTrip>;
  endTrip(): Promise<DriverTrip>;
  /** Record arrival at the next stop. */
  arriveAtStop(): Promise<DriverTrip>;
  markStudent(studentId: ID, status: BoardingStatus): Promise<DriverTrip>;
  getTripHistory(): Promise<TripHistoryItem[]>;
  getChecklist(): Promise<VehicleChecklist | null>;
  submitChecklist(input: ChecklistInput): Promise<VehicleChecklist>;
  getVerification(): Promise<DriverVerification>;
  /** Simulated in development: no camera frames are captured, sent or stored. */
  startFaceVerification(options?: { simulateFailure?: boolean }): Promise<DriverVerification>;
  requestVerificationOtp(): Promise<{ maskedDestination: string; resendAfterSecs: number }>;
  verifyVerificationOtp(otp: string): Promise<DriverVerification>;
  requestManagerApproval(reason: string): Promise<DriverVerification>;
  getAttendance(): Promise<DriverAttendanceRecord[]>;
  checkIn(): Promise<DriverAttendanceRecord>;
  checkOut(): Promise<DriverAttendanceRecord>;
  getGpsTrack(): Promise<{ simulated: boolean; pings: GpsPing[]; lastUpdated: string }>;
  /** Only while a trip is running, only for a student on this route. Each access is logged. */
  getStudentEmergencyContact(studentId: ID): Promise<StudentEmergencyContact>;
  raiseEmergency(input: { kind: EmergencyKind; note?: string }): Promise<{ reference: string; at: string }>;
}

export interface Services {
  auth: AuthService;
  students: StudentService;
  teachers: TeacherService;
  attendance: AttendanceService;
  assignments: AssignmentService;
  exams: ExamService;
  fees: FeeService;
  finance: FinanceService;
  admin: AdminService;
  notifications: NotificationService;
  communication: CommunicationService;
  ai: AIService;
  search: SearchService;
  profile: ProfileService;
  platform: PlatformService;
  driver: DriverService;
}
