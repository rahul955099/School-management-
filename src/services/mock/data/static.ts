/** DEVELOPMENT-ONLY hand-written sample content. Fictional people and events. */
import { createRng } from "@/lib/utils";
import { SCHOOL_NAME } from "@/constants";
import type {
  Achievement, ActivityItem, AppNotification, AuditLog, Book, BookIssue, CalendarEvent, ChatMessage, Conversation,
  Driver, HealthRecord, InventoryItem, MeetingRequest, Notice, Portal, SchoolProfile, StudyMaterial, TransportRoute,
  UserAccount, Vehicle,
} from "@/types";
import { DEMO_IDS, atTime, daysFromToday, staff, students, teachers, teacherForClassSubject } from "./db";
import { subjectsForGrade, chaptersFor } from "./curriculum";

const rng = createRng(4242);
const T = (cls: string, subj: string) => teacherForClassSubject(cls, subj)!;

// ---------------- School ----------------
export const schoolProfile: SchoolProfile = {
  name: SCHOOL_NAME, code: "SPS-HYD-01", affiliation: "CBSE (Sample)", affiliationNo: "SAMPLE-0000000", established: 2009,
  principal: "Dr. Meenakshi Raghavan", email: "info@springdale.example", phone: "4023456789", website: "https://springdale.example",
  address: "Plot 42, Knowledge City Road, Gachibowli", city: "Hyderabad", state: "Telangana", pincode: "500032", academicYear: "2026-27",
  timings: { start: "08:30", end: "15:30", saturday: "08:30 – 12:00" },
  branches: [
    { id: "br_1", name: "Gachibowli (Main Campus)", city: "Hyderabad", students: 0, head: "Dr. Meenakshi Raghavan" },
    { id: "br_2", name: "Kompally Campus", city: "Hyderabad", students: 612, head: "Mr. Arvind Kulkarni" },
    { id: "br_3", name: "Vijayawada Campus", city: "Vijayawada", students: 438, head: "Mrs. Padma Naidu" },
  ],
};
schoolProfile.branches[0]!.students = students.length;

// ---------------- Notices ----------------
export const notices: Notice[] = [
  { id: "ntc_01", title: "Unit Test 3 schedule released", category: "Examination", postedBy: "Examination Cell", postedAt: atTime(-1, "10:15"), audience: ["Students", "Parents", "Teachers"], pinned: true, body: "Unit Test 3 for Grades 6–12 begins next week. Each test is 60 minutes and covers the first three chapters taught after Unit Test 2. The detailed timetable and syllabus are in the Exams section. Students must carry their ID cards and report by 8:50 AM." },
  { id: "ntc_02", title: "Annual Sports Day – registrations open", category: "Sports", postedBy: "Physical Education Department", postedAt: atTime(-2, "09:00"), audience: ["All"], body: "Annual Sports Day will be held on the main ground. Students can register for up to three track events and one team event through their PE teacher by Friday. Parents are welcome to attend; seating opens at 8:00 AM." },
  { id: "ntc_03", title: "Inter-house cultural fest 'Utsav 2026'", category: "Cultural", postedBy: "Cultural Committee", postedAt: atTime(-3, "14:30"), audience: ["Students", "Parents"], body: "Utsav 2026 features classical dance, Western music, debate, a Telugu and Hindi poetry recital and a science-themed street play. House captains will share audition slots. Rehearsals happen after school, 3:30–4:30 PM." },
  { id: "ntc_04", title: "Winter uniform from 15 December", category: "General", postedBy: "Administration Office", postedAt: atTime(-4, "11:00"), audience: ["Students", "Parents"], body: "Students should wear the winter uniform (navy blazer or school sweater) from 15 December. Uniforms are available at the school store, Monday to Saturday, 9 AM–1 PM." },
  { id: "ntc_05", title: "Science Exhibition – project submissions", category: "Academic", postedBy: "Science Department", postedAt: atTime(-5, "12:20"), audience: ["Students", "Teachers"], body: "Teams of up to three students can submit a one-page abstract for the Science Exhibition. The theme is 'Sustainable Cities'. Shortlisted teams will get lab time and mentoring from the Science faculty." },
  { id: "ntc_06", title: "Parent–Teacher Meeting (Grades 6–10)", category: "Academic", postedBy: "Principal's Office", postedAt: atTime(-6, "16:00"), audience: ["Parents", "Teachers"], pinned: true, body: "The term PTM for Grades 6–10 is on Saturday from 9:00 AM to 12:30 PM. Book a 10-minute slot with each subject teacher from the Parent Portal. Unit Test 2 report cards will be shared during the meeting." },
  { id: "ntc_07", title: "Library: new arrivals and reading challenge", category: "General", postedBy: "Library", postedAt: atTime(-8, "10:00"), audience: ["Students"], body: "Over 120 new titles have been added, including Indian authors and STEM picture books. Join the December Reading Challenge: read five books and submit short reviews to earn a certificate." },
  { id: "ntc_08", title: "Inter-school chess tournament – selections", category: "Sports", postedBy: "Sports Committee", postedAt: atTime(-9, "13:00"), audience: ["Students"], body: "Selection rounds for the inter-school chess tournament are on Thursday in the Activity Hall. Open to Grades 5–12. Please bring your own chess clock if you have one." },
  { id: "ntc_09", title: "Fee payment reminder – Term 3", category: "General", postedBy: "Accounts Office", postedAt: atTime(-8, "09:30"), audience: ["Parents"], body: "Term 3 fee invoices have been issued. Please pay before the due date to avoid a late fee. Payments can be made from the Parent Portal; receipts are issued instantly." },
  { id: "ntc_10", title: "Diwali Mela organised by Grade 9", category: "Cultural", postedBy: "Grade 9 Coordinators", postedAt: atTime(-38, "11:00"), audience: ["All"], body: "Thank you to every family who visited the Diwali Mela. Proceeds of ₹1.8L were donated to a local orphanage." },
  { id: "ntc_11", title: "CBSE registration data verification (Grades 9 & 11)", category: "Academic", postedBy: "Examination Cell", postedAt: atTime(-12, "15:00"), audience: ["Parents", "Students"], body: "Parents of Grades 9 and 11 must verify the spelling of names, date of birth and subject choices on the registration printout and return it signed by next Monday." },
  { id: "ntc_12", title: "Rain advisory: transport timings", category: "Emergency", postedBy: "Transport Office", postedAt: atTime(-15, "06:45"), audience: ["All"], body: "Because of heavy rain, buses on routes R2, R5 and R7 may run up to 20 minutes late this evening. Parents will get live updates by SMS." },
];

// ---------------- Notifications ----------------
const n = (id: string, title: string, body: string, category: AppNotification["category"], createdAt: string, read: boolean, link?: string, priority?: "high"): AppNotification => ({ id, title, body, category, createdAt, read, link, priority });
export const notificationsByPortal: Record<Portal, AppNotification[]> = {
  student: [
    n("nt_s1", "New assignment in Mathematics", "Priya Venkatesh posted 'Problem set on Squares and Square Roots', due in 3 days.", "Assignments", atTime(0, "08:05"), false, "/student/assignments"),
    n("nt_s2", "Unit Test 3 timetable published", "Your first paper is Mathematics. Check the syllabus in Notices.", "Examinations", atTime(-1, "10:16"), false, "/student/notices"),
    n("nt_s3", "Assignment graded: Lab record", "You scored 18/20 in Science. Feedback: 'Neat diagrams, good observations.'", "Academic", atTime(-1, "17:40"), false, "/student/assignments"),
    n("nt_s4", "New message from Kavitha Iyer", "Please bring your English notebook for corrections tomorrow.", "Messages", atTime(-2, "15:10"), true, "/student/messages"),
    n("nt_s5", "Sports Day registrations open", "Register for up to three track events by Friday.", "Announcements", atTime(-2, "09:01"), true, "/student/notices"),
    n("nt_s6", "Attendance marked: Late", "You were marked late on Monday (arrived 8:46 AM).", "Attendance", atTime(-3, "09:00"), true),
    n("nt_s7", "Bus R3 running 10 minutes late", "Evening drop on route R3 is delayed because of traffic at Mehdipatnam.", "Transport", atTime(-4, "15:35"), true),
    n("nt_s8", "Study plan ready", "Your weekly revision plan for Mathematics and Science is ready.", "Academic", atTime(-5, "07:30"), true, "/student/ai-assistant"),
  ],
  parent: [
    n("nt_p1", "Term 3 fee invoice issued", "Invoice for Aarav Sharma (Grade 8-A) is due in 12 days.", "Fees", atTime(-8, "09:30"), false, "/parent/fees", "high"),
    n("nt_p2", "Meeting confirmed with Priya Venkatesh", "Your PTM slot is confirmed for Saturday, 10:20 AM.", "Messages", atTime(-1, "18:05"), false, "/parent/messages"),
    n("nt_p3", "Aarav was marked late", "Aarav arrived at 8:46 AM on Monday.", "Attendance", atTime(-3, "09:00"), false, "/parent/attendance"),
    n("nt_p4", "Unit Test 3 schedule published", "Aarav's tests start next week. Syllabus is available.", "Examinations", atTime(-1, "10:16"), true, "/parent/exams-events"),
    n("nt_p5", "Ananya scored 23/25 in EVS", "Unit Test 2 marks have been entered by the class teacher.", "Academic", atTime(-4, "16:20"), true, "/parent/performance"),
    n("nt_p6", "Rain advisory", "Buses on routes R2, R5 and R7 may be delayed this evening.", "Emergency", atTime(-15, "06:45"), true, undefined, "high"),
    n("nt_p7", "Pending assignment reminder", "Aarav has 2 assignments due this week.", "Assignments", atTime(0, "07:00"), false, "/parent/assignments"),
  ],
  teacher: [
    n("nt_t1", "14 new submissions to evaluate", "Grade 8-A · Problem set on Squares and Square Roots.", "Assignments", atTime(0, "08:30"), false, "/teacher/assignments"),
    n("nt_t2", "Alert: 6 students below 50% in 9-A", "The weak-student report suggests a remedial session on Linear Equations.", "Academic", atTime(-1, "07:10"), false, "/teacher/performance", "high"),
    n("nt_t3", "Meeting request from Rajesh Sharma", "Parent of Aarav Sharma (8-A) requested a meeting on Saturday.", "Messages", atTime(-1, "17:55"), false, "/teacher/calendar"),
    n("nt_t4", "Attendance pending for 10-A, Period 3", "You have not submitted attendance for today's Period 3.", "Attendance", atTime(0, "10:50"), true, "/teacher/attendance"),
    n("nt_t5", "Leave request under review", "Your casual leave request is with the Vice Principal.", "Announcements", atTime(-1, "12:00"), true, "/teacher/calendar"),
    n("nt_t6", "Question paper deadline", "Submit Unit Test 3 papers to the Examination Cell by Friday.", "Examinations", atTime(-2, "11:00"), true, "/teacher/exams"),
  ],
  admin: [
    n("nt_a1", "Revenue leakage alert", "₹4.6L in Term 2 dues has been overdue for more than 60 days across 38 students.", "Fees", atTime(0, "07:00"), false, "/admin/fees", "high"),
    n("nt_a2", "7 new admission applications", "Grade 1 (4), Grade 6 (2), Grade 11 (1) — awaiting review.", "Academic", atTime(0, "09:12"), false, "/admin/admissions"),
    n("nt_a3", "Attendance dip in Grade 9", "Grade 9 attendance fell to 86.4% this week (−4.1%).", "Attendance", atTime(-1, "16:00"), false, "/admin/attendance"),
    n("nt_a4", "Bus KA-01 insurance expires in 18 days", "Renew insurance for vehicle TS 09 EA 4521.", "Transport", atTime(-1, "10:00"), true, "/admin/transport"),
    n("nt_a5", "Results ready for publication", "Unit Test 2 marks are complete for 31 of 33 classes.", "Examinations", atTime(-2, "14:30"), true, "/admin/examinations"),
    n("nt_a6", "Low stock: chemistry reagents", "3 laboratory items are below minimum stock.", "Announcements", atTime(-3, "11:20"), true, "/admin/inventory"),
  ],
  platform: [
    n("nt_p1", "3 school registrations awaiting review", "Sri Chaitanya Vidyalaya, Greenwood High and Little Lotus have submitted applications.", "Announcements", atTime(0, "08:40"), false, "/platform/registrations", "high"),
    n("nt_p2", "Trial ending in 3 days", "Sunrise Public School's 30-day trial ends soon. No plan selected yet.", "Fees", atTime(0, "07:15"), false, "/platform/subscriptions"),
    n("nt_p3", "Urgent support ticket", "Delhi Modern School reports SMS delivery delays.", "Announcements", atTime(-1, "17:52"), false, "/platform/support"),
    n("nt_p4", "Monthly platform report ready", "November: 4 new schools, 2 upgrades, 99.96% uptime.", "Announcements", atTime(-3, "09:00"), true, "/platform/analytics"),
  ],
  driver: [
    n("nt_d1", "Complete today's vehicle checklist", "Submit the pre-trip checklist before starting the morning trip.", "Transport", atTime(0, "06:40"), false, "/driver/checklist", "high"),
    n("nt_d2", "Route update: Jubilee Hills Check Post", "Use the service lane near Jubilee Hills Check Post this week (road works).", "Transport", atTime(-1, "18:10"), false, "/driver/route"),
    n("nt_d3", "Insurance renewal due", "Your bus insurance expires in 18 days. The transport office will handle renewal.", "Transport", atTime(-2, "11:00"), true, "/driver/bus"),
  ],
};

// ---------------- Conversations ----------------
const aaravTeachers = subjectsForGrade(8).slice(0, 6).map((s) => ({ subject: s.name, t: T(DEMO_IDS.demoClass, s.name) }));
export const conversations: Record<string, Conversation[]> = {};
export const messages: ChatMessage[] = [];
const convo = (owner: string, c: Conversation, thread: [string, string, string][]) => {
  (conversations[owner] ||= []).push(c);
  thread.forEach(([from, body, at], i) => messages.push({ id: `${c.id}_m${i}`, conversationId: c.id, senderId: from, body, sentAt: at, status: "read" }));
};
const priya = teachers.find((t) => t.id === DEMO_IDS.teacher)!;
// Student threads
convo("usr_student", { id: "cv_s1", participantId: priya.id, participantName: priya.name, participantRole: "Teacher", subtitle: "Mathematics · Class Teacher", lastMessage: "Yes, practise Exercise 6.2 Q4–Q9 first.", lastMessageAt: atTime(0, "07:52"), unread: 1, online: true }, [
  ["usr_student", "Good morning ma'am. I couldn't follow the long division method for square roots. Should I start with the textbook examples?", atTime(-1, "19:30")],
  [priya.id, "Good morning Aarav. Yes, work through Examples 9 and 10 again and write each step.", atTime(0, "07:50")],
  [priya.id, "Yes, practise Exercise 6.2 Q4–Q9 first.", atTime(0, "07:52")],
]);
aaravTeachers.filter((x) => x.subject !== "Mathematics").slice(0, 4).forEach((x, i) => convo("usr_student", { id: `cv_s${i + 2}`, participantId: x.t.id, participantName: x.t.name, participantRole: "Teacher", subtitle: x.subject, lastMessage: ["Please bring your notebook for corrections tomorrow.", "Well done on the lab record!", "The map work deadline is extended to Monday.", "Practise the reported-speech worksheet."][i]!, lastMessageAt: atTime(-(i + 1), "15:10"), unread: 0, online: i === 0 }, [
  ["usr_student", `Hello, I had a doubt about the ${x.subject} homework.`, atTime(-(i + 1), "14:00")],
  [x.t.id, ["Please bring your notebook for corrections tomorrow.", "Well done on the lab record!", "The map work deadline is extended to Monday.", "Practise the reported-speech worksheet."][i]!, atTime(-(i + 1), "15:10")],
]));
// Parent threads
convo("usr_parent", { id: "cv_p1", participantId: priya.id, participantName: priya.name, participantRole: "Class Teacher · 8-A", subtitle: "Aarav Sharma · Mathematics", lastMessage: "Saturday 10:20 AM works. See you then.", lastMessageAt: atTime(-1, "18:04"), unread: 1, online: true }, [
  ["usr_parent", "Namaste ma'am, I'd like to discuss Aarav's progress in Algebra before the unit test.", atTime(-1, "17:30")],
  [priya.id, "Certainly, Mr. Sharma. Aarav is doing well overall; we can go through his last two worksheets.", atTime(-1, "17:58")],
  [priya.id, "Saturday 10:20 AM works. See you then.", atTime(-1, "18:04")],
]);
convo("usr_parent", { id: "cv_p2", participantId: T("cls_5_B", "English").id, participantName: T("cls_5_B", "English").name, participantRole: "Class Teacher · 5-B", subtitle: "Ananya Sharma · English", lastMessage: "Ananya's reading has improved a lot this term!", lastMessageAt: atTime(-3, "13:20"), unread: 0 }, [
  [T("cls_5_B", "English").id, "Ananya's reading has improved a lot this term!", atTime(-3, "13:20")],
]);
convo("usr_parent", { id: "cv_p3", participantId: "stf_004", participantName: "Accounts Office", participantRole: "Administration", subtitle: "Fee queries", lastMessage: "The receipt has been emailed to you.", lastMessageAt: atTime(-9, "11:00"), unread: 0 }, [
  ["usr_parent", "Could you share the receipt for the Term 2 payment?", atTime(-9, "10:40")],
  ["stf_004", "The receipt has been emailed to you.", atTime(-9, "11:00")],
]);
// Teacher threads
convo("usr_teacher", { id: "cv_t1", participantId: "usr_parent", participantName: "Rajesh Sharma", participantRole: "Parent", subtitle: "Father of Aarav Sharma · 8-A", lastMessage: "Saturday 10:20 AM works. See you then.", lastMessageAt: atTime(-1, "18:04"), unread: 0, online: false }, [
  ["usr_parent", "Namaste ma'am, I'd like to discuss Aarav's progress in Algebra before the unit test.", atTime(-1, "17:30")],
  [priya.id, "Certainly, Mr. Sharma. Aarav is doing well overall; we can go through his last two worksheets.", atTime(-1, "17:58")],
  [priya.id, "Saturday 10:20 AM works. See you then.", atTime(-1, "18:04")],
]);
convo("usr_teacher", { id: "cv_t2", participantId: "usr_student", participantName: "Aarav Sharma", participantRole: "Student", subtitle: "Grade 8-A · Roll 1", lastMessage: "Yes, practise Exercise 6.2 Q4–Q9 first.", lastMessageAt: atTime(0, "07:52"), unread: 1, online: true }, [
  ["usr_student", "Good morning ma'am. I couldn't follow the long division method for square roots. Should I start with the textbook examples?", atTime(-1, "19:30")],
  [priya.id, "Good morning Aarav. Yes, work through Examples 9 and 10 again and write each step.", atTime(0, "07:50")],
  [priya.id, "Yes, practise Exercise 6.2 Q4–Q9 first.", atTime(0, "07:52")],
]);
convo("usr_teacher", { id: "cv_t3", participantId: "stf_002", participantName: staff[1]!.name, participantRole: "Vice Principal", subtitle: "Academics", lastMessage: "Please share the Unit Test 3 paper by Friday.", lastMessageAt: atTime(-2, "11:05"), unread: 0 }, [
  ["stf_002", "Please share the Unit Test 3 paper by Friday.", atTime(-2, "11:05")],
]);
// Admin threads
convo("usr_admin", { id: "cv_a1", participantId: priya.id, participantName: priya.name, participantRole: "Teacher · HOD Mathematics", subtitle: "Mathematics Department", lastMessage: "The remedial plan for 9-A is attached for approval.", lastMessageAt: atTime(-1, "16:30"), unread: 1 }, [
  [priya.id, "The remedial plan for 9-A is attached for approval.", atTime(-1, "16:30")],
]);
convo("usr_admin", { id: "cv_a2", participantId: "stf_005", participantName: staff[4]!.name, participantRole: "Accountant", subtitle: "Accounts", lastMessage: "Term 3 reminders went out to 412 parents.", lastMessageAt: atTime(-2, "12:00"), unread: 0 }, [
  ["stf_005", "Term 3 reminders went out to 412 parents.", atTime(-2, "12:00")],
]);

// ---------------- Achievements ----------------
export const achievements: Achievement[] = [
  { id: "ach_1", studentId: DEMO_IDS.student, title: "Gold Medal – Regional Mathematics Olympiad", category: "Olympiad", level: "State", date: daysFromToday(-34), position: "1st", description: "Ranked first among 1,200 participants in the Telangana regional round; qualified for the national round.", hasCertificate: true },
  { id: "ach_2", studentId: DEMO_IDS.student, title: "Best Science Project – 'Smart Water Meter'", category: "Academic", level: "School", date: daysFromToday(-80), position: "1st", description: "Built an Arduino-based meter that tracks household water use and flags leaks.", hasCertificate: true },
  { id: "ach_3", studentId: DEMO_IDS.student, title: "Inter-school Chess Championship", category: "Sports", level: "District", date: daysFromToday(-120), position: "2nd", description: "Runner-up in the under-14 category with 6 wins from 7 rounds.", hasCertificate: true },
  { id: "ach_4", studentId: DEMO_IDS.student, title: "Class Representative, Grade 8-A", category: "Leadership", level: "School", date: daysFromToday(-180), description: "Elected class representative; coordinates class events and the peer study circle.", hasCertificate: false },
  { id: "ach_5", studentId: DEMO_IDS.student, title: "100m Sprint – Bronze", category: "Sports", level: "School", date: daysFromToday(-240), position: "3rd", description: "Annual Sports Day, under-14 boys.", hasCertificate: true },
  { id: "ach_6", studentId: DEMO_IDS.student, title: "Hindi Elocution – Merit Certificate", category: "Cultural", level: "School", date: daysFromToday(-200), description: "Recited 'Kadam Milakar Chalna Hoga'.", hasCertificate: true },
  { id: "ach_7", studentId: DEMO_IDS.sibling, title: "Spell Bee Champion – Grade 5", category: "Academic", level: "School", date: daysFromToday(-50), position: "1st", description: "Won the inter-section spelling bee.", hasCertificate: true },
  { id: "ach_8", studentId: DEMO_IDS.sibling, title: "Bharatanatyam – Utsav performance", category: "Cultural", level: "School", date: daysFromToday(-95), description: "Performed in the group recital at the annual cultural fest.", hasCertificate: true },
];

// ---------------- Calendar events ----------------
export const events: CalendarEvent[] = [
  { id: "ev_1", title: "Unit Test 3 begins", date: daysFromToday(9), category: "Exam", time: "09:00", description: "Grades 6–12. See the exam timetable.", location: "Respective classrooms" },
  { id: "ev_2", title: "Parent–Teacher Meeting (Grades 6–10)", date: daysFromToday(3), category: "PTM", time: "09:00 – 12:30", description: "Book slots from the Parent Portal.", location: "Classrooms" },
  { id: "ev_3", title: "Annual Sports Day", date: daysFromToday(17), category: "Sports", time: "08:00", description: "Track events, house relays and prize distribution.", location: "Main Ground" },
  { id: "ev_4", title: "Science Exhibition", date: daysFromToday(24), category: "Academic", time: "10:00 – 15:00", description: "Theme: Sustainable Cities.", location: "Multipurpose Hall" },
  { id: "ev_5", title: "Christmas celebration", date: daysFromToday(15), category: "Cultural", time: "11:00", location: "Auditorium" },
  { id: "ev_6", title: "Winter break begins", date: daysFromToday(16), endDate: daysFromToday(21), category: "Holiday", description: "School reopens after the break." },
  { id: "ev_7", title: "Utsav 2026 – Cultural Fest", date: daysFromToday(31), category: "Cultural", time: "17:00", location: "Auditorium" },
  { id: "ev_8", title: "Republic Day", date: daysFromToday(48), category: "Holiday", time: "08:00", description: "Flag hoisting at 8 AM; attendance optional." },
  { id: "ev_9", title: "Department meeting – Mathematics", date: daysFromToday(2), category: "Meeting", time: "15:45", location: "Staff Room 2" },
  { id: "ev_10", title: "CBSE practical exams (Grade 12)", date: daysFromToday(40), category: "Exam", description: "External examiners visit." },
  { id: "ev_11", title: "Pre-Final Examinations", date: daysFromToday(70), category: "Exam", description: "Grades 9–12." },
  { id: "ev_12", title: "Inter-school chess selections", date: daysFromToday(1), category: "Sports", time: "14:00", location: "Activity Hall" },
];

// ---------------- Health ----------------
export const healthRecords: HealthRecord[] = [
  { studentId: DEMO_IDS.student, heightCm: 158, weightKg: 46.5, bloodGroup: "B+", allergies: ["Dust mites (mild)"], conditions: [], lastCheckup: daysFromToday(-42), vision: "6/6 both eyes", emergencyContact: { name: "Sunita Sharma", relation: "Mother", phone: "9876501234" }, familyDoctor: { name: "Dr. K. Srinivas (Sample)", phone: "9000012345" }, growth: [{ month: "Jun", heightCm: 154, weightKg: 44.2 }, { month: "Jul", heightCm: 154.8, weightKg: 44.6 }, { month: "Aug", heightCm: 155.5, weightKg: 45 }, { month: "Sep", heightCm: 156.4, weightKg: 45.4 }, { month: "Oct", heightCm: 157.2, weightKg: 45.9 }, { month: "Nov", heightCm: 158, weightKg: 46.5 }] },
  { studentId: DEMO_IDS.sibling, heightCm: 136, weightKg: 30.2, bloodGroup: "O+", allergies: [], conditions: ["Mild asthma – inhaler with school nurse"], lastCheckup: daysFromToday(-42), vision: "6/9 left, 6/6 right – follow-up advised", emergencyContact: { name: "Rajesh Sharma", relation: "Father", phone: "9876543210" }, familyDoctor: { name: "Dr. K. Srinivas (Sample)", phone: "9000012345" }, growth: [{ month: "Jun", heightCm: 132.5, weightKg: 28.6 }, { month: "Jul", heightCm: 133.2, weightKg: 28.9 }, { month: "Aug", heightCm: 134, weightKg: 29.3 }, { month: "Sep", heightCm: 134.8, weightKg: 29.6 }, { month: "Oct", heightCm: 135.4, weightKg: 29.9 }, { month: "Nov", heightCm: 136, weightKg: 30.2 }] },
];

// ---------------- Meetings ----------------
export const meetingRequests: MeetingRequest[] = [
  { id: "mt_1", parentName: "Rajesh Sharma", studentId: DEMO_IDS.student, studentName: "Aarav Sharma", teacherId: DEMO_IDS.teacher, teacherName: "Priya Venkatesh", subject: "Mathematics", reason: "Discuss Algebra progress before Unit Test 3", preferredDate: daysFromToday(3), preferredSlot: "10:20 AM", mode: "In person", status: "Confirmed", createdAt: atTime(-1, "17:20"), initiatedBy: "Parent" },
  { id: "mt_2", parentName: "Rajesh Sharma", studentId: DEMO_IDS.sibling, studentName: "Ananya Sharma", teacherId: T("cls_5_B", "English").id, teacherName: T("cls_5_B", "English").name, subject: "English", reason: "Reading programme recommendations", preferredDate: daysFromToday(3), preferredSlot: "11:00 AM", mode: "In person", status: "Requested", createdAt: atTime(-2, "09:00"), initiatedBy: "Parent" },
];
students.filter((s) => s.classId === "cls_9_A").slice(0, 3).forEach((s, i) => meetingRequests.push({
  id: `mt_auto_${i}`, parentName: s.guardians[0]!.name, studentId: s.id, studentName: s.name, teacherId: DEMO_IDS.teacher, teacherName: "Priya Venkatesh", subject: "Mathematics",
  reason: "Suggested by performance analysis (demo): scores below 50% in the last two assessments", preferredDate: daysFromToday(3 + i), preferredSlot: ["9:00 AM", "9:20 AM", "9:40 AM"][i]!, mode: "In person", status: "Requested", createdAt: atTime(-1, "07:10"), initiatedBy: "System",
}));

// ---------------- Study materials ----------------
export const studyMaterials: StudyMaterial[] = subjectsForGrade(8).flatMap((s, si) =>
  chaptersFor(s.name).slice(0, 4).map((ch, ci) => ({
    id: `mat_${si}_${ci}`, subject: s.name, chapter: ch, title: ci % 3 === 2 ? `${ch} – Practice worksheet` : ci % 3 === 1 ? `${ch} – Class slides` : `${ch} – Chapter notes`,
    type: (ci % 3 === 2 ? "Worksheet" : ci % 3 === 1 ? "Slides" : "PDF") as StudyMaterial["type"], size: rng.int(200, 4800) * 1024, uploadedAt: daysFromToday(-rng.int(2, 80)),
  })),
);

// ---------------- Transport ----------------
const ROUTE_DEF: [string, string[]][] = [
  ["Kukatpally – Gachibowli", ["KPHB Colony", "JNTU", "Hitech City", "Kondapur", "School"]],
  ["Miyapur – Gachibowli", ["Miyapur X Roads", "Chandanagar", "Lingampally", "Nallagandla", "School"]],
  ["Banjara Hills – Gachibowli", ["Road No. 12", "Road No. 3", "Jubilee Hills Check Post", "Film Nagar", "School"]],
  ["Secunderabad – Gachibowli", ["Paradise", "Begumpet", "Ameerpet", "Madhapur", "School"]],
  ["Manikonda – Gachibowli", ["Puppalaguda", "Manikonda", "Khajaguda", "School"]],
  ["Tolichowki – Gachibowli", ["Mehdipatnam", "Tolichowki", "Shaikpet", "Raidurg", "School"]],
  ["Kondapur – Gachibowli", ["Botanical Garden", "Kothaguda", "Kondapur", "School"]],
  ["Narsingi – Gachibowli", ["Kokapet", "Narsingi", "Financial District", "School"]],
];
export const drivers: Driver[] = staff.filter((s) => s.role === "Driver").map((s, i) => ({ id: `drv_${i + 1}`, name: s.name, phone: s.phone, licenseNo: `TS${rng.int(10, 15)}${rng.int(2008, 2020)}000${rng.int(1000, 9999)}`, licenseExpiry: daysFromToday(rng.int(40, 1500)), experienceYears: rng.int(6, 25), status: i === 9 ? "On Leave" : "On Duty" }));
export const routes: TransportRoute[] = ROUTE_DEF.map(([name, stops], i) => ({
  id: `rt_${String(i + 1).padStart(2, "0")}`, name, code: `R${i + 1}`, distanceKm: rng.int(9, 24), vehicleId: `veh_${i + 1}`,
  stops: stops.map((s, j) => ({ name: s, time: `0${7 + Math.floor((10 + j * 12) / 60)}:${String((10 + j * 12) % 60).padStart(2, "0")}` })),
  studentsCount: students.filter((s) => s.transportRouteId === `rt_${String(i + 1).padStart(2, "0")}`).length, monthlyFee: 2800,
}));
export const vehicles: Vehicle[] = Array.from({ length: 10 }, (_, i) => ({
  id: `veh_${i + 1}`, regNo: `TS 09 ${["EA", "EB", "EC", "UA", "UB"][i % 5]} ${rng.int(1000, 9999)}`, type: i < 7 ? "Bus" : i < 9 ? "Mini Bus" : "Van",
  capacity: i < 7 ? 52 : i < 9 ? 32 : 14, driverId: drivers[i]?.id ?? "drv_1", routeId: i < 8 ? `rt_0${i + 1}` : "", status: i === 8 ? "Maintenance" : "Active",
  insuranceExpiry: daysFromToday(i === 0 ? 18 : rng.int(60, 360)), fitnessExpiry: daysFromToday(rng.int(30, 400)), gpsDeviceId: `GPS-${rng.int(100000, 999999)}`,
}));

// ---------------- Library ----------------
const BOOKS: [string, string, string][] = [
  ["Wings of Fire", "A. P. J. Abdul Kalam", "Biography"], ["The Discovery of India", "Jawaharlal Nehru", "History"], ["Malgudi Days", "R. K. Narayan", "Fiction"],
  ["Gitanjali", "Rabindranath Tagore", "Poetry"], ["The Story of My Experiments with Truth", "M. K. Gandhi", "Biography"], ["Train to Pakistan", "Khushwant Singh", "Fiction"],
  ["Panchatantra Tales", "Vishnu Sharma (retold)", "Children"], ["Ignited Minds", "A. P. J. Abdul Kalam", "Non-fiction"], ["The God of Small Things", "Arundhati Roy", "Fiction"],
  ["Concepts of Physics Vol. 1", "H. C. Verma", "Reference"], ["Mathematics for Class 8", "R. S. Aggarwal", "Textbook"], ["Objective Chemistry", "O. P. Tandon", "Reference"],
  ["A Brief History of Time", "Stephen Hawking", "Science"], ["Sapiens", "Yuval Noah Harari", "Non-fiction"], ["Harry Potter and the Philosopher's Stone", "J. K. Rowling", "Fiction"],
  ["The Jungle Book", "Rudyard Kipling", "Children"], ["Godaan", "Munshi Premchand", "Hindi Literature"], ["Kanyasulkam", "Gurajada Apparao", "Telugu Literature"],
  ["Python Crash Course", "Eric Matthes", "Computer Science"], ["The Alchemist", "Paulo Coelho", "Fiction"], ["Swami and Friends", "R. K. Narayan", "Fiction"],
  ["India After Gandhi", "Ramachandra Guha", "History"], ["Atlas of the World", "Oxford", "Reference"], ["Ruskin Bond Omnibus", "Ruskin Bond", "Fiction"],
  ["The Elements", "Theodore Gray", "Science"], ["Cosmos", "Carl Sagan", "Science"], ["Tinkle Digest 101", "Amar Chitra Katha", "Children"],
  ["Mahabharata for Children", "C. Rajagopalachari (retold)", "Children"], ["NCERT Biology Class 12", "NCERT", "Textbook"], ["The Secret Garden", "Frances Hodgson Burnett", "Fiction"],
];
export const books: Book[] = BOOKS.map(([title, author, category], i) => {
  const copies = rng.int(2, 12);
  return { id: `bk_${i + 1}`, isbn: `978-81-${rng.int(1000, 9999)}-${rng.int(100, 999)}-${rng.int(0, 9)}`, title, author, category, publisher: rng.pick(["Penguin Random House India", "Rupa Publications", "HarperCollins India", "S. Chand", "Bharati Bhawan", "NCERT", "Scholastic India"]), copies, available: Math.max(0, copies - rng.int(0, 4)), shelf: `${String.fromCharCode(65 + (i % 8))}-${rng.int(1, 12)}` };
});
export const bookIssues: BookIssue[] = Array.from({ length: 34 }, (_, i) => {
  const b = books[i % books.length]!;
  const s = students[(i * 37 + 11) % students.length]!;
  const issued = rng.int(3, 40);
  const dueIn = 14 - issued;
  const returned = i % 3 === 0;
  return { id: `iss_${i + 1}`, bookId: b.id, bookTitle: b.title, memberId: s.id, memberName: s.name, memberType: "Student", issuedOn: daysFromToday(-issued), dueOn: daysFromToday(dueIn), returnedOn: returned ? daysFromToday(-rng.int(0, Math.max(1, issued - 2))) : undefined, fine: !returned && dueIn < 0 ? -dueIn * 2 : 0, status: returned ? "Returned" : dueIn < 0 ? "Overdue" : i % 11 === 5 ? "Reserved" : "Issued" };
});
bookIssues.push({ id: "iss_demo", bookId: "bk_1", bookTitle: "Wings of Fire", memberId: DEMO_IDS.student, memberName: "Aarav Sharma", memberType: "Student", issuedOn: daysFromToday(-6), dueOn: daysFromToday(8), fine: 0, status: "Issued" });

// ---------------- Inventory ----------------
const INV: [string, InventoryItem["category"], string, number, number, number][] = [
  ["Smart board (86\")", "Classroom", "Block B", 34, 30, 145000], ["Student desk & chair set", "Furniture", "All blocks", 1180, 1100, 6800], ["Ceiling fan", "Classroom", "All blocks", 260, 240, 2900],
  ["Compound microscope", "Laboratory", "Biology Lab", 28, 25, 14500], ["Beaker set (borosilicate)", "Laboratory", "Chemistry Lab", 46, 60, 1200], ["Hydrochloric acid (500 ml)", "Laboratory", "Chemistry Lab", 8, 20, 380],
  ["Vernier calipers", "Laboratory", "Physics Lab", 32, 30, 950], ["Digital multimeter", "Laboratory", "Physics Lab", 18, 20, 1650], ["Bunsen burner", "Laboratory", "Chemistry Lab", 24, 20, 1100],
  ["Cricket kit", "Sports", "Sports Room", 6, 4, 18500], ["Football (size 5)", "Sports", "Sports Room", 22, 15, 1200], ["Basketball", "Sports", "Sports Room", 9, 12, 1800],
  ["Badminton racquet", "Sports", "Sports Room", 30, 24, 1400], ["Table tennis table", "Sports", "Activity Hall", 4, 3, 32000], ["Gym mats", "Sports", "Activity Hall", 40, 30, 2200],
  ["Desktop computer (i5)", "IT Equipment", "Computer Lab 1", 42, 40, 52000], ["Laptop (teacher)", "IT Equipment", "Staff Room", 58, 60, 61000], ["Projector", "IT Equipment", "Multipurpose Hall", 12, 10, 48000],
  ["Wi-Fi access point", "IT Equipment", "All blocks", 36, 32, 9800], ["Printer (laser)", "IT Equipment", "Admin Office", 6, 5, 22000], ["Whiteboard markers (box)", "Stationery", "Store", 45, 80, 450],
  ["A4 paper (ream)", "Stationery", "Store", 140, 100, 290], ["Chalk box", "Stationery", "Store", 210, 150, 60], ["Library rack", "Furniture", "Library", 48, 45, 14500],
];
export const inventory: InventoryItem[] = INV.map(([name, category, location, quantity, minStock, unitCost], i) => ({ id: `inv_${i + 1}`, name, category, location, quantity, minStock, unitCost, condition: i % 9 === 4 ? "Needs Repair" : i % 13 === 7 ? "Damaged" : "Good", lastMaintenance: daysFromToday(-rng.int(5, 200)) }));

// ---------------- Users & audit ----------------
const roleFromStaff: Record<string, UserAccount["role"]> = { Principal: "principal", "Vice Principal": "vice_principal", "School Administrator": "school_admin", Accountant: "accountant", "HR Manager": "hr_manager", Librarian: "librarian", "Transport Manager": "transport_manager", Receptionist: "receptionist" };
export const userAccounts: UserAccount[] = [
  ...staff.filter((s) => roleFromStaff[s.role]).map((s) => ({ id: `ua_${s.id}`, name: s.name, email: s.email, phone: s.phone, username: s.email.split("@")[0]!, role: roleFromStaff[s.role]!, status: "Active" as const, lastLogin: atTime(-rng.int(0, 5), "09:12"), createdAt: s.joiningDate, twoFactor: rng.chance(0.7) })),
  ...teachers.slice(0, 40).map((t) => ({ id: `ua_${t.id}`, name: t.name, email: t.email, phone: t.phone, username: t.email.split("@")[0]!, role: "teacher" as const, status: (t.status === "Active" ? "Active" : "Inactive") as UserAccount["status"], lastLogin: atTime(-rng.int(0, 10), "08:20"), createdAt: t.joiningDate, twoFactor: rng.chance(0.4) })),
  ...students.slice(0, 30).map((s) => ({ id: `ua_${s.id}`, name: s.name, email: s.email, phone: s.phone, username: s.admissionNo.replace(/\//g, "").toLowerCase(), role: "student" as const, status: "Active" as const, lastLogin: atTime(-rng.int(0, 14), "18:40"), createdAt: s.admissionDate, twoFactor: false })),
  ...students.slice(0, 20).map((s) => ({ id: `ua_p_${s.id}`, name: s.guardians[0]!.name, email: s.guardians[0]!.email, phone: s.guardians[0]!.phone, username: s.guardians[0]!.email.split("@")[0]!, role: "parent" as const, status: (rng.chance(0.15) ? "Invited" : "Active") as UserAccount["status"], lastLogin: atTime(-rng.int(0, 20), "21:05"), createdAt: s.admissionDate, twoFactor: false })),
];
if (userAccounts[3]) userAccounts[3].status = "Locked";
export const auditLogs: AuditLog[] = Array.from({ length: 60 }, (_, i) => {
  const acts: [string, string, string][] = [
    ["Login", "Session", "Successful sign-in"], ["Updated", "Student", "Changed guardian phone number"], ["Approved", "Admission", "Approved application APP-2027-0107"],
    ["Published", "Exam Results", "Published Mid-Term results for Grade 7"], ["Recorded", "Payment", "Recorded ₹28,400 payment (UPI)"], ["Edited", "Attendance", "Changed 3 entries for Grade 9-B"],
    ["Created", "User", "Created teacher account"], ["Changed", "Permissions", "Granted 'Publish results' to Vice Principal"], ["Exported", "Report", "Exported fee defaulters report"],
    ["Failed login", "Session", "Incorrect password (3rd attempt)"], ["Deleted", "Notice", "Removed outdated circular"], ["Refunded", "Payment", "Refund ₹4,500 – duplicate payment"],
  ];
  const [action, entity, details] = acts[i % acts.length]!;
  const actor = i % 4 === 0 ? staff[2]! : i % 4 === 1 ? staff[4]! : i % 4 === 2 ? staff[0]! : staff[1]!;
  return { id: `aud_${i + 1}`, at: atTime(-Math.floor(i / 4), `${String(8 + (i % 9)).padStart(2, "0")}:${String((i * 7) % 60).padStart(2, "0")}`), actor: actor.name, actorRole: actor.role, action, entity, details, ip: `10.0.${rng.int(1, 9)}.${rng.int(2, 250)}` };
});

export const activities: ActivityItem[] = [
  { id: "act_1", at: atTime(0, "09:12"), title: "7 admission applications received", description: "Grade 1 (4), Grade 6 (2), Grade 11 (1)", type: "admission" },
  { id: "act_2", at: atTime(0, "08:55"), title: "Attendance submitted for 29 classes", description: "Overall 93.1% present so far today", type: "attendance" },
  { id: "act_3", at: atTime(0, "08:30"), title: "₹3.42L collected via UPI", description: "46 Term 3 payments since midnight", type: "fee" },
  { id: "act_4", at: atTime(-1, "17:10"), title: "Invoices generated for Term 3", description: "2,690 invoices issued to all active students", type: "fee" },
  { id: "act_5", at: atTime(-1, "14:30"), title: "Unit Test 2 marks complete for 31 classes", description: "Ready for result publication", type: "exam" },
  { id: "act_6", at: atTime(-1, "11:00"), title: "Circular sent: Winter uniform", description: "Delivered to 1,820 parents by app and SMS", type: "notice" },
  { id: "act_7", at: atTime(-2, "10:20"), title: "System backup completed", description: "Nightly backup verified", type: "system" },
  { id: "act_8", at: atTime(-2, "09:45"), title: "3 teacher accounts created", description: "New joiners: Science and Computer Science", type: "user" },
];

export const messageTemplates = [
  { id: "tpl_1", name: "Fee reminder", channel: "SMS", body: "Dear Parent, the {term} fee of {amount} for {student} is due on {due_date}. Pay securely via the School Management System app. – AAIS" },
  { id: "tpl_2", name: "Absence alert", channel: "SMS", body: "Dear Parent, {student} ({class}) was marked absent today. Please contact the class teacher if this is unexpected. – AAIS" },
  { id: "tpl_3", name: "PTM invitation", channel: "Email", body: "Dear {parent},\n\nYou are invited to the Parent–Teacher Meeting on {date}. Please book a slot in the Parent Portal.\n\nRegards,\nPrincipal" },
  { id: "tpl_4", name: "Exam schedule", channel: "Email", body: "Dear {parent},\n\nThe {exam} schedule for {class} is now available in the portal. Please help {student} prepare.\n\nExamination Cell" },
  { id: "tpl_5", name: "Emergency closure", channel: "SMS", body: "URGENT: School will remain closed on {date} due to {reason}. Online classes will follow the regular timetable. – AAIS" },
];
