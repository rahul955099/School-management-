/**
 * Domain models for AI Acharya.
 * These mirror the expected backend DTOs; the API layer (Phase 2) should return these shapes.
 * All dates are ISO-8601 strings; all money is in whole rupees (INR).
 */

export type Role =
  | "super_admin"
  | "school_admin"
  | "principal"
  | "vice_principal"
  | "accountant"
  | "hr_manager"
  | "teacher"
  | "student"
  | "parent"
  | "librarian"
  | "transport_manager"
  | "receptionist";

export type Portal = "student" | "parent" | "teacher" | "admin";

export type ID = string;

export interface SessionUser {
  id: ID;
  name: string;
  email: string;
  phone: string;
  role: Role;
  avatarUrl?: string;
  /** Linked record: studentId for students, teacherId for teachers, staffId for staff. */
  profileId?: ID;
  /** Parents only: the children this account may see. */
  childIds?: ID[];
  schoolId: ID;
}

export type Gender = "Male" | "Female" | "Other";
export type StudentStatus = "Active" | "Inactive" | "Transferred" | "Alumni";

export interface Guardian {
  id: ID;
  name: string;
  relation: "Father" | "Mother" | "Guardian";
  phone: string;
  email: string;
  occupation?: string;
}

export interface Student {
  id: ID;
  admissionNo: string;
  rollNo: number;
  name: string;
  gender: Gender;
  dob: string;
  grade: number;
  section: string;
  classId: ID;
  email: string;
  phone: string;
  address: string;
  bloodGroup: string;
  guardians: Guardian[];
  status: StudentStatus;
  admissionDate: string;
  attendancePct: number;
  gpa: number;
  transportRouteId?: ID;
  house: string;
}

export interface Teacher {
  id: ID;
  employeeId: string;
  name: string;
  gender: Gender;
  email: string;
  phone: string;
  subjects: string[];
  classIds: ID[];
  qualification: string;
  experienceYears: number;
  joiningDate: string;
  designation: string;
  department: string;
  status: "Active" | "On Leave" | "Inactive";
  performance: number;
  attendancePct: number;
  salary: number;
}

export interface Staff {
  id: ID;
  employeeId: string;
  name: string;
  role: string;
  department: string;
  email: string;
  phone: string;
  joiningDate: string;
  status: "Active" | "On Leave" | "Inactive";
  salary: number;
}

export interface ClassSection {
  id: ID;
  grade: number;
  section: string;
  name: string; // "Grade 8 - A"
  classTeacherId: ID;
  room: string;
  studentCount: number;
  capacity: number;
}

export interface Subject {
  id: ID;
  name: string;
  code: string;
  color: SubjectColor;
  grades: number[];
  weeklyPeriods: number;
  type: "Core" | "Elective" | "Co-curricular";
}

export type SubjectColor = "indigo" | "violet" | "cyan" | "emerald" | "amber" | "rose" | "sky" | "orange" | "teal" | "fuchsia";

export interface TimetableSlot {
  id: ID;
  classId: ID;
  /** Display name of the class, e.g. "Grade 8 - A". */
  className?: string;
  day: Weekday;
  period: number;
  start: string; // "08:30"
  end: string;
  subject: string;
  teacherId: ID;
  teacherName: string;
  room: string;
}

export type Weekday = "Monday" | "Tuesday" | "Wednesday" | "Thursday" | "Friday" | "Saturday";

export interface Attachment {
  id: ID;
  name: string;
  size: number;
  type: string;
  url?: string;
}

export type AssignmentStatus = "Pending" | "Submitted" | "Graded" | "Overdue";

export interface Assignment {
  id: ID;
  title: string;
  subject: string;
  classId: ID;
  className: string;
  teacherId: ID;
  teacherName: string;
  description: string;
  instructions: string[];
  attachments: Attachment[];
  assignedDate: string;
  dueDate: string;
  maxMarks: number;
  totalStudents: number;
  submissionsCount: number;
}

export interface Submission {
  id: ID;
  assignmentId: ID;
  studentId: ID;
  studentName: string;
  rollNo: number;
  submittedAt?: string;
  status: AssignmentStatus;
  files: Attachment[];
  comment?: string;
  marks?: number;
  grade?: string;
  feedback?: string;
  history: { at: string; action: string }[];
}

/** Assignment as seen by one student (assignment + their submission). */
export interface StudentAssignment extends Assignment {
  submission: Submission;
}

export type ExamStatus = "Scheduled" | "Ongoing" | "Completed" | "Results Published" | "Draft";

export interface Exam {
  id: ID;
  name: string;
  type: "Unit Test" | "Mid-Term" | "Final" | "Practical" | "Mock";
  subject: string;
  classId: ID;
  className: string;
  date: string;
  startTime: string;
  durationMins: number;
  maxMarks: number;
  passingMarks: number;
  room: string;
  status: ExamStatus;
  syllabus: string[];
  createdBy: string;
}

export interface MarkEntry {
  studentId: ID;
  studentName: string;
  rollNo: number;
  marks: number | null;
  absent?: boolean;
}

export interface SubjectResult {
  subject: string;
  marks: number;
  maxMarks: number;
  grade: string;
  classAverage: number;
  teacherRemark?: string;
}

export interface TermResult {
  term: string;
  date: string;
  percentage: number;
  classAverage: number;
}

export type AttendanceStatus = "Present" | "Absent" | "Late" | "Half Day" | "Medical Leave" | "Holiday";

export interface AttendanceRecord {
  date: string;
  status: AttendanceStatus;
  remark?: string;
}

export interface AttendanceSheetEntry {
  studentId: ID;
  studentName: string;
  rollNo: number;
  status: AttendanceStatus | null;
  remark?: string;
}

export type NoticeCategory = "Academic" | "Sports" | "Cultural" | "General" | "Emergency" | "Examination";

export interface Notice {
  id: ID;
  title: string;
  body: string;
  category: NoticeCategory;
  postedBy: string;
  postedAt: string;
  audience: ("All" | "Students" | "Parents" | "Teachers" | "Staff")[];
  pinned?: boolean;
  attachments?: Attachment[];
}

export interface Conversation {
  id: ID;
  participantId: ID;
  participantName: string;
  participantRole: string;
  subtitle: string;
  lastMessage: string;
  lastMessageAt: string;
  unread: number;
  online?: boolean;
}

export interface ChatMessage {
  id: ID;
  conversationId: ID;
  senderId: ID;
  body: string;
  sentAt: string;
  attachments?: Attachment[];
  status: "sending" | "sent" | "delivered" | "read";
}

export interface Achievement {
  id: ID;
  studentId: ID;
  title: string;
  category: "Academic" | "Sports" | "Cultural" | "Leadership" | "Olympiad";
  level: "School" | "District" | "State" | "National" | "International";
  date: string;
  description: string;
  position?: string;
  hasCertificate: boolean;
}

export type InvoiceStatus = "Paid" | "Pending" | "Overdue" | "Partially Paid" | "Waived";

export interface FeeLineItem {
  category: string;
  amount: number;
}

export interface FeeInvoice {
  id: ID;
  invoiceNo: string;
  studentId: ID;
  studentName: string;
  className: string;
  term: string;
  issueDate: string;
  dueDate: string;
  items: FeeLineItem[];
  amount: number;
  discount: number;
  paid: number;
  status: InvoiceStatus;
}

export interface Payment {
  id: ID;
  receiptNo: string;
  invoiceId: ID;
  invoiceNo: string;
  studentId: ID;
  studentName: string;
  amount: number;
  method: "UPI" | "Card" | "Net Banking" | "Cash" | "Cheque";
  paidAt: string;
  reference: string;
}

export interface FeeStructure {
  id: ID;
  grade: number;
  category: string;
  amount: number;
  frequency: "Annual" | "Term" | "Monthly" | "One-time";
  dueDay: number;
}

export type NotificationCategory =
  | "Academic"
  | "Attendance"
  | "Assignments"
  | "Examinations"
  | "Fees"
  | "Transport"
  | "Messages"
  | "Announcements"
  | "Emergency";

export interface AppNotification {
  id: ID;
  title: string;
  body: string;
  category: NotificationCategory;
  createdAt: string;
  read: boolean;
  link?: string;
  priority?: "normal" | "high";
}

export type AdmissionStatus = "Submitted" | "Under Review" | "Documents Pending" | "Approved" | "Rejected" | "Enrolled";

export interface AdmissionApplication {
  id: ID;
  applicationNo: string;
  studentName: string;
  dob: string;
  gender: Gender;
  gradeApplied: number;
  previousSchool: string;
  parentName: string;
  parentPhone: string;
  parentEmail: string;
  address: string;
  appliedOn: string;
  status: AdmissionStatus;
  documents: { name: string; verified: boolean }[];
  admissionNo?: string;
  assignedClassId?: ID;
  notes?: string;
}

export interface CalendarEvent {
  id: ID;
  title: string;
  date: string;
  endDate?: string;
  time?: string;
  category: "Exam" | "Holiday" | "Sports" | "Cultural" | "Meeting" | "Academic" | "PTM" | "Class";
  description?: string;
  location?: string;
}

export interface HealthRecord {
  studentId: ID;
  heightCm: number;
  weightKg: number;
  bloodGroup: string;
  allergies: string[];
  conditions: string[];
  lastCheckup: string;
  vision: string;
  emergencyContact: { name: string; relation: string; phone: string };
  familyDoctor: { name: string; phone: string };
  growth: { month: string; heightCm: number; weightKg: number }[];
}

export interface MeetingRequest {
  id: ID;
  parentName: string;
  studentId: ID;
  studentName: string;
  teacherId: ID;
  teacherName: string;
  subject: string;
  reason: string;
  preferredDate: string;
  preferredSlot: string;
  mode: "In person" | "Video call" | "Phone";
  status: "Requested" | "Confirmed" | "Declined" | "Completed";
  createdAt: string;
  initiatedBy: "Parent" | "Teacher" | "System";
}

export interface Transaction {
  id: ID;
  date: string;
  type: "Income" | "Expense";
  category: string;
  description: string;
  amount: number;
  method: string;
  reference: string;
}

export interface Budget {
  id: ID;
  department: string;
  allocated: number;
  spent: number;
  year: string;
}

export interface Vehicle {
  id: ID;
  regNo: string;
  type: "Bus" | "Mini Bus" | "Van";
  capacity: number;
  driverId: ID;
  routeId: ID;
  status: "Active" | "Maintenance" | "Inactive";
  insuranceExpiry: string;
  fitnessExpiry: string;
  gpsDeviceId: string;
}

export interface Driver {
  id: ID;
  name: string;
  phone: string;
  licenseNo: string;
  licenseExpiry: string;
  experienceYears: number;
  status: "On Duty" | "Off Duty" | "On Leave";
}

export interface TransportRoute {
  id: ID;
  name: string;
  code: string;
  stops: { name: string; time: string }[];
  distanceKm: number;
  vehicleId: ID;
  studentsCount: number;
  monthlyFee: number;
}

export interface Book {
  id: ID;
  isbn: string;
  title: string;
  author: string;
  category: string;
  publisher: string;
  copies: number;
  available: number;
  shelf: string;
}

export interface BookIssue {
  id: ID;
  bookId: ID;
  bookTitle: string;
  memberId: ID;
  memberName: string;
  memberType: "Student" | "Teacher";
  issuedOn: string;
  dueOn: string;
  returnedOn?: string;
  fine: number;
  status: "Issued" | "Returned" | "Overdue" | "Reserved";
}

export interface InventoryItem {
  id: ID;
  name: string;
  category: "Classroom" | "Laboratory" | "Sports" | "IT Equipment" | "Furniture" | "Stationery";
  location: string;
  quantity: number;
  minStock: number;
  unitCost: number;
  condition: "Good" | "Needs Repair" | "Damaged";
  lastMaintenance?: string;
}

export interface UserAccount {
  id: ID;
  name: string;
  email: string;
  phone: string;
  username: string;
  role: Role;
  status: "Active" | "Inactive" | "Locked" | "Invited";
  lastLogin?: string;
  createdAt: string;
  twoFactor: boolean;
}

export interface AuditLog {
  id: ID;
  at: string;
  actor: string;
  actorRole: string;
  action: string;
  entity: string;
  details: string;
  ip: string;
}

export interface ActivityItem {
  id: ID;
  at: string;
  title: string;
  description: string;
  type: "fee" | "admission" | "exam" | "attendance" | "system" | "notice" | "assignment" | "user";
}

export interface LeaveRequest {
  id: ID;
  staffId: ID;
  staffName: string;
  type: "Casual" | "Sick" | "Earned" | "Maternity" | "On Duty";
  from: string;
  to: string;
  days: number;
  reason: string;
  status: "Pending" | "Approved" | "Rejected";
  appliedOn: string;
}

export interface StudyMaterial {
  id: ID;
  subject: string;
  title: string;
  type: "PDF" | "Video" | "Link" | "Worksheet" | "Slides";
  size?: number;
  uploadedAt: string;
  chapter: string;
}

export interface SubjectProgress {
  subject: string;
  teacherName: string;
  teacherId: ID;
  progress: number;
  currentTopic: string;
  chaptersCompleted: string[];
  chaptersRemaining: string[];
  classesAttended: number;
  classesTotal: number;
  color: SubjectColor;
  averageScore: number;
}

// ---- Mock tests ----
export interface MockTestConfig {
  subject: string;
  chapters: string[];
  difficulty: "Easy" | "Medium" | "Hard" | "Adaptive";
  durationMins: number;
  questionCount: number;
}

export interface MockQuestion {
  id: ID;
  text: string;
  options: string[];
  correctIndex: number;
  topic: string;
  difficulty: "Easy" | "Medium" | "Hard";
  explanation: string;
}

export interface MockTest {
  id: ID;
  config: MockTestConfig;
  questions: MockQuestion[];
  createdAt: string;
}

export interface MockTestResult {
  id: ID;
  testId: ID;
  subject: string;
  score: number;
  total: number;
  percentage: number;
  timeTakenSecs: number;
  answers: (number | null)[];
  topicBreakdown: { topic: string; correct: number; total: number }[];
  weakTopics: string[];
  completedAt: string;
}

// ---- AI ----
export interface AISource {
  title: string;
  type: "School document" | "Syllabus" | "Record" | "Policy" | "Textbook";
  reference: string;
}

export interface AIMessage {
  id: ID;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  sources?: AISource[];
  feedback?: "up" | "down";
  attachments?: Attachment[];
  /** Teacher tools: AI output saved as a draft that needs review before publishing. */
  requiresReview?: boolean;
}

export interface AIConversation {
  id: ID;
  title: string;
  updatedAt: string;
  messages: AIMessage[];
  context?: string;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface SchoolProfile {
  name: string;
  code: string;
  affiliation: string;
  affiliationNo: string;
  established: number;
  principal: string;
  email: string;
  phone: string;
  website: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  academicYear: string;
  timings: { start: string; end: string; saturday: string };
  branches: { id: ID; name: string; city: string; students: number; head: string }[];
  logoUrl?: string;
}
