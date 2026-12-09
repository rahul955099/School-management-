/**
 * DEVELOPMENT-ONLY sample database.
 * Generated deterministically from a fixed seed so every reload shows the same school.
 * Mutations made through mock services live in memory and reset when the page reloads.
 * No real personal data: every name, phone number and email is fictional.
 */
import { addDays, format, isSunday, startOfDay, subDays, subMonths } from "date-fns";
import { createRng } from "@/lib/utils";
import { SECTIONS } from "@/constants";
import type {
  AdmissionApplication, AttendanceRecord, AttendanceStatus, ClassSection, Exam, FeeInvoice, Guardian, Payment, Staff,
  Student, Subject, Teacher, TimetableSlot, Weekday, Assignment, Transaction, Budget, FeeStructure, LeaveRequest,
} from "@/types";
import { CITY_AREAS, FEMALE_ADULT, FEMALE_NAMES, HOUSES, MALE_ADULT, MALE_NAMES, OCCUPATIONS, SURNAMES } from "./names";
import { CURRICULUM, PERIODS, chaptersFor, subjectsForGrade } from "./curriculum";

const rng = createRng(20262027);
export const TODAY = startOfDay(new Date());
export const iso = (d: Date) => d.toISOString();
export const ymd = (d: Date) => format(d, "yyyy-MM-dd");
const pad = (n: number, w: number) => String(n).padStart(w, "0");
const phone = () => `${rng.pick(["98", "97", "96", "95", "94", "93", "91", "90", "88", "87", "86", "85", "79", "78", "77", "76", "70"])}${pad(rng.int(0, 99999999), 8)}`;
const emailOf = (name: string, domain: string) => `${name.toLowerCase().replace(/[^a-z]+/g, ".").replace(/^\.|\.$/g, "")}@${domain}`;

export const DEMO_IDS = {
  student: "stu_demo_aarav",
  sibling: "stu_demo_ananya",
  teacher: "tch_demo_priya",
  demoClass: "cls_8_A",
};

// ---------------- Subjects ----------------
export const subjects: Subject[] = [];
for (const band of CURRICULUM) {
  for (const s of band.subjects) {
    const existing = subjects.find((x) => x.name === s.name);
    if (existing) existing.grades.push(...band.grades);
    else subjects.push({ id: `sub_${s.code.toLowerCase()}`, name: s.name, code: s.code, color: s.color, grades: [...band.grades], weeklyPeriods: s.periods, type: s.type });
  }
}
export const subjectColor = (name: string) => subjects.find((s) => s.name === name)?.color ?? "indigo";

// ---------------- Classes ----------------
export const classes: ClassSection[] = [];
for (let g = 1; g <= 12; g++) {
  for (const sec of SECTIONS) {
    if (g >= 11 && sec === "C") continue;
    classes.push({ id: `cls_${g}_${sec}`, grade: g, section: sec, name: `Grade ${g} - ${sec}`, classTeacherId: "", room: `${g <= 5 ? "A" : g <= 10 ? "B" : "C"}-${pad(g, 2)}${sec}`, studentCount: 0, capacity: 35 });
  }
}
export const classById = (id: string) => classes.find((c) => c.id === id);

// ---------------- Teachers ----------------
export const teachers: Teacher[] = [];
const QUALS: Record<string, string> = {
  Mathematics: "M.Sc. Mathematics, B.Ed.", Science: "M.Sc. Physics, B.Ed.", English: "M.A. English, B.Ed.", "Social Studies": "M.A. History, B.Ed.",
  Hindi: "M.A. Hindi, B.Ed.", Telugu: "M.A. Telugu, B.Ed.", "Computer Science": "M.C.A., B.Ed.", "Physical Education": "M.P.Ed.", "Art & Craft": "B.F.A.",
  Physics: "M.Sc. Physics, B.Ed.", Chemistry: "M.Sc. Chemistry, B.Ed.", Biology: "M.Sc. Botany, B.Ed.", "Environmental Studies": "M.Sc. Environmental Science, B.Ed.",
};
const DEPT: Record<string, string> = { Mathematics: "Mathematics", Science: "Science", Physics: "Science", Chemistry: "Science", Biology: "Science", "Environmental Studies": "Science", English: "Languages", Hindi: "Languages", Telugu: "Languages", "Social Studies": "Humanities", "Computer Science": "Computer Science", "Physical Education": "Sports", "Art & Craft": "Arts" };

function makeTeacher(id: string, name: string, gender: "Male" | "Female", subject: string, n: number): Teacher {
  const exp = rng.int(3, 22);
  return {
    id, employeeId: `AAIS-T${pad(n, 3)}`, name, gender, email: emailOf(name, "aiacharya.edu.in"), phone: phone(), subjects: [subject], classIds: [],
    qualification: QUALS[subject] ?? "M.A., B.Ed.", experienceYears: exp, joiningDate: iso(subMonths(TODAY, rng.int(6, 12 * Math.min(exp, 12)))),
    designation: exp > 15 ? "Senior Teacher (HOD)" : exp > 8 ? "Senior Teacher" : "Teacher", department: DEPT[subject] ?? "General",
    status: rng.chance(0.05) ? "On Leave" : "Active", performance: rng.int(72, 97), attendancePct: rng.int(88, 99), salary: 38000 + exp * 2800 + rng.int(0, 6000),
  };
}

// Load balancing: each teacher takes classes for one subject until ~28 periods/week.
const subjectClassPairs = new Map<string, { classId: string; periods: number }[]>();
for (const c of classes) for (const s of subjectsForGrade(c.grade)) {
  const list = subjectClassPairs.get(s.name) ?? [];
  list.push({ classId: c.id, periods: s.periods });
  subjectClassPairs.set(s.name, list);
}
const teacherFor = new Map<string, string>(); // `${classId}|${subject}` -> teacherId
let tCounter = 1;
const usedNames = new Set<string>();
function freshName(gender: "Male" | "Female") {
  for (;;) {
    const n = `${rng.pick(gender === "Male" ? MALE_ADULT : FEMALE_ADULT)} ${rng.pick(SURNAMES)}`;
    if (!usedNames.has(n)) { usedNames.add(n); return n; }
  }
}
// Demo teacher: Priya Venkatesh, Mathematics, 8-A, 8-B, 9-A, 10-A.
usedNames.add("Priya Venkatesh");
const priya = makeTeacher(DEMO_IDS.teacher, "Priya Venkatesh", "Female", "Mathematics", tCounter++);
Object.assign(priya, { experienceYears: 12, designation: "Senior Teacher (HOD)", qualification: "M.Sc. Mathematics, B.Ed., NET", email: "priya.venkatesh@aiacharya.edu.in", phone: "9849012345", performance: 94, attendancePct: 98, status: "Active" });
teachers.push(priya);
for (const cid of ["cls_8_A", "cls_8_B", "cls_9_A", "cls_10_A"]) { teacherFor.set(`${cid}|Mathematics`, priya.id); priya.classIds.push(cid); }

for (const [subject, pairs] of subjectClassPairs) {
  let current: Teacher | null = null;
  let load = 0;
  for (const p of pairs) {
    if (teacherFor.has(`${p.classId}|${subject}`)) continue;
    if (!current || load + p.periods > 30) {
      const gender = rng.chance(0.6) ? "Female" : "Male";
      current = makeTeacher(`tch_${pad(tCounter, 3)}`, freshName(gender), gender, subject, tCounter++);
      teachers.push(current);
      load = 0;
    }
    teacherFor.set(`${p.classId}|${subject}`, current.id);
    current.classIds.push(p.classId);
    load += p.periods;
  }
}
export const teacherById = (id: string) => teachers.find((t) => t.id === id);
export const teacherForClassSubject = (classId: string, subject: string) => teacherById(teacherFor.get(`${classId}|${subject}`) ?? "");

// Class teachers: core-subject teacher of that class.
for (const c of classes) {
  const t = c.id === DEMO_IDS.demoClass ? priya : teacherForClassSubject(c.id, c.grade <= 5 ? "English" : c.grade <= 10 ? "Mathematics" : "Physics");
  c.classTeacherId = t?.id ?? teachers[0]!.id;
}

// ---------------- Timetable (greedy, conflict-free at seed time) ----------------
export const DAYS: Weekday[] = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const timetable: TimetableSlot[] = [];
const busy = new Set<string>(); // teacherId|day|period
for (const c of classes) {
  const tokens: string[] = [];
  for (const s of subjectsForGrade(c.grade)) for (let i = 0; i < s.periods; i++) tokens.push(s.name);
  // shuffle
  for (let i = tokens.length - 1; i > 0; i--) { const j = rng.int(0, i); [tokens[i], tokens[j]] = [tokens[j]!, tokens[i]!]; }
  for (const day of DAYS) {
    const periods = day === "Saturday" ? PERIODS.slice(0, 4) : PERIODS;
    const usedToday = new Map<string, number>();
    for (const p of periods) {
      let idx = tokens.findIndex((s) => {
        const t = teacherFor.get(`${c.id}|${s}`)!;
        return !busy.has(`${t}|${day}|${p.period}`) && (usedToday.get(s) ?? 0) < 2;
      });
      if (idx < 0) idx = 0;
      const subject = tokens.splice(idx, 1)[0] ?? "Library";
      const tid = teacherFor.get(`${c.id}|${subject}`) ?? teachers[0]!.id;
      busy.add(`${tid}|${day}|${p.period}`);
      usedToday.set(subject, (usedToday.get(subject) ?? 0) + 1);
      const isLab = ["Science", "Physics", "Chemistry", "Biology"].includes(subject) && rng.chance(0.25);
      timetable.push({
        id: `tt_${c.id}_${day}_${p.period}`, classId: c.id, className: c.name, day, period: p.period, start: p.start, end: p.end, subject,
        teacherId: tid, teacherName: teacherById(tid)?.name ?? "—",
        room: subject === "Computer Science" ? "Computer Lab 1" : subject === "Physical Education" ? "Sports Ground" : isLab ? "Science Lab" : c.room,
      });
    }
  }
}

// ---------------- Students & guardians ----------------
export const students: Student[] = [];
const studentAbility = new Map<string, number>();
let admissionSeq = 1001;
function makeGuardians(surname: string): Guardian[] {
  const father = `${rng.pick(MALE_ADULT)} ${surname}`;
  const mother = `${rng.pick(FEMALE_ADULT)} ${surname}`;
  return [
    { id: `gdn_${admissionSeq}_f`, name: father, relation: "Father", phone: phone(), email: emailOf(father, "example.com"), occupation: rng.pick(OCCUPATIONS) },
    { id: `gdn_${admissionSeq}_m`, name: mother, relation: "Mother", phone: phone(), email: emailOf(mother, "example.com"), occupation: rng.pick(OCCUPATIONS) },
  ];
}
const BLOOD = ["A+", "B+", "O+", "AB+", "A-", "B-", "O-"];

for (const c of classes) {
  const count = c.grade >= 11 ? rng.int(24, 30) : rng.int(26, 33);
  const roster: Student[] = [];
  for (let i = 0; i < count; i++) {
    const gender = rng.chance(0.5) ? "Male" : "Female";
    const surname = rng.pick(SURNAMES);
    const name = `${rng.pick(gender === "Male" ? MALE_NAMES : FEMALE_NAMES)} ${surname}`;
    const ability = Math.round(Math.min(98, Math.max(38, 72 + (rng.next() + rng.next() + rng.next() - 1.5) * 34)));
    const id = `stu_${c.id.slice(4)}_${pad(i + 1, 2)}`;
    studentAbility.set(id, ability);
    const age = c.grade + 5;
    roster.push({
      id, admissionNo: `AAIS/${2026 - Math.min(c.grade - 1, 9)}/${admissionSeq++}`, rollNo: 0, name, gender,
      dob: iso(subDays(subMonths(TODAY, age * 12), rng.int(0, 360))), grade: c.grade, section: c.section, classId: c.id,
      email: emailOf(name, "students.aiacharya.edu.in"), phone: phone(),
      address: `${rng.int(1, 40)}-${rng.int(1, 300)}, ${rng.pick(CITY_AREAS)}, Hyderabad, Telangana ${500000 + rng.int(1, 99)}`,
      bloodGroup: rng.pick(BLOOD), guardians: makeGuardians(surname), status: "Active",
      admissionDate: iso(subMonths(TODAY, rng.int(8, Math.max(9, (c.grade - 1) * 12)))),
      attendancePct: Math.round(Math.min(99.5, Math.max(72, 86 + (ability - 70) * 0.2 + (rng.next() - 0.5) * 14)) * 10) / 10,
      gpa: Math.round(Math.min(10, Math.max(4, ability / 10 + (rng.next() - 0.5))) * 10) / 10,
      house: rng.pick(HOUSES),
    });
  }
  // Demo student Aarav Sharma in 8-A; sibling Ananya Sharma in 5-B.
  if (c.id === DEMO_IDS.demoClass || c.id === "cls_5_B") {
    const isAarav = c.id === DEMO_IDS.demoClass;
    const g: Guardian[] = [
      { id: "gdn_demo_rajesh", name: "Rajesh Sharma", relation: "Father", phone: "9876543210", email: "rajesh.sharma@example.com", occupation: "Software Engineer" },
      { id: "gdn_demo_sunita", name: "Sunita Sharma", relation: "Mother", phone: "9876501234", email: "sunita.sharma@example.com", occupation: "Architect" },
    ];
    const demo: Student = {
      ...roster[0]!, id: isAarav ? DEMO_IDS.student : DEMO_IDS.sibling, name: isAarav ? "Aarav Sharma" : "Ananya Sharma",
      gender: isAarav ? "Male" : "Female", email: isAarav ? "aarav.sharma@students.aiacharya.edu.in" : "ananya.sharma@students.aiacharya.edu.in",
      dob: isAarav ? "2013-06-14T00:00:00.000Z" : "2016-02-03T00:00:00.000Z", guardians: g, bloodGroup: isAarav ? "B+" : "O+",
      address: "12-4-88, Road No. 3, Banjara Hills, Hyderabad, Telangana 500034", attendancePct: isAarav ? 94.2 : 96.8, gpa: isAarav ? 8.7 : 9.2,
      house: isAarav ? "Raman" : "Tagore", transportRouteId: "rt_03", phone: isAarav ? "9123456780" : "9123456781",
    };
    studentAbility.set(demo.id, isAarav ? 84 : 89);
    roster[0] = demo;
  }
  roster.sort((a, b) => a.name.localeCompare(b.name));
  roster.forEach((s, i) => (s.rollNo = i + 1));
  c.studentCount = roster.length;
  students.push(...roster);
}
// Transport allocation for ~40% of students
const ROUTE_IDS = ["rt_01", "rt_02", "rt_03", "rt_04", "rt_05", "rt_06", "rt_07", "rt_08"];
for (const s of students) if (!s.transportRouteId && rng.chance(0.4)) s.transportRouteId = rng.pick(ROUTE_IDS);
// A few inactive / transferred records for realism
students.filter((_, i) => i % 97 === 50).forEach((s) => (s.status = "Inactive"));

export const studentById = (id: string) => students.find((s) => s.id === id);
export const studentsInClass = (classId: string) => students.filter((s) => s.classId === classId && s.status === "Active");
export const abilityOf = (id: string) => studentAbility.get(id) ?? 70;

/** Deterministic score for a student in a subject/exam, 0–100. */
export function scoreFor(studentId: string, subject: string, salt: string) {
  const h = [...`${studentId}|${subject}|${salt}`].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const r = createRng(h);
  const subjOffset = ((h % 21) - 10) * 0.8;
  return Math.round(Math.min(100, Math.max(18, abilityOf(studentId) + subjOffset + (r.next() - 0.5) * 18)));
}

export function gradeFor(pct: number) {
  if (pct >= 91) return "A1";
  if (pct >= 81) return "A2";
  if (pct >= 71) return "B1";
  if (pct >= 61) return "B2";
  if (pct >= 51) return "C1";
  if (pct >= 41) return "C2";
  if (pct >= 33) return "D";
  return "E";
}

// ---------------- Attendance (derived, with overrides) ----------------
export const HOLIDAYS = new Set<string>([
  ymd(subDays(TODAY, 40)), ymd(subDays(TODAY, 41)), ymd(subDays(TODAY, 67)), ymd(subDays(TODAY, 90)),
]);
export const isSchoolDay = (d: Date) => !isSunday(d) && !HOLIDAYS.has(ymd(d));

export const attendanceOverrides = new Map<string, AttendanceStatus>(); // `${studentId}|${yyyy-MM-dd}`

export function attendanceStatusFor(studentId: string, date: Date): AttendanceStatus {
  const key = `${studentId}|${ymd(date)}`;
  const o = attendanceOverrides.get(key);
  if (o) return o;
  if (!isSchoolDay(date)) return "Holiday";
  const h = [...key].reduce((a, ch) => (a * 33 + ch.charCodeAt(0)) >>> 0, 11);
  const r = createRng(h).next();
  const pct = (studentById(studentId)?.attendancePct ?? 92) / 100;
  if (r < pct) return createRng(h + 3).next() < 0.04 ? "Late" : "Present";
  const r2 = createRng(h + 7).next();
  return r2 < 0.55 ? "Absent" : r2 < 0.75 ? "Medical Leave" : r2 < 0.9 ? "Half Day" : "Late";
}

export function attendanceHistory(studentId: string, days = 120): AttendanceRecord[] {
  const out: AttendanceRecord[] = [];
  for (let i = 0; i < days; i++) {
    const d = subDays(TODAY, i);
    const status = attendanceStatusFor(studentId, d);
    if (status === "Holiday" && isSunday(d)) continue;
    out.push({ date: iso(d), status, remark: status === "Medical Leave" ? "Medical certificate submitted" : status === "Late" ? "Arrived after 8:40 AM" : undefined });
  }
  return out;
}

// ---------------- Assignments ----------------
export const assignments: Assignment[] = [];
const ASSIGNMENT_TEMPLATES: Record<string, string[]> = {
  Mathematics: ["Worksheet: {c}", "Problem set on {c}", "Real-life project: {c}"],
  Science: ["Lab record: {c}", "Concept map on {c}", "Research activity: {c}"],
  English: ["Essay: Reflections on '{c}'", "Comprehension: {c}", "Creative writing inspired by '{c}'"],
  "Social Studies": ["Map work: {c}", "Case study: {c}", "Presentation on {c}"],
  "Computer Science": ["Coding exercise: {c}", "Mini project: {c}"],
  Hindi: ["रचनात्मक लेखन: {c}", "पाठ आधारित प्रश्न: {c}"],
  Telugu: ["Rachana: {c}", "Prashnalu: {c}"],
  Physics: ["Numericals: {c}", "Derivations: {c}"],
  Chemistry: ["Practice problems: {c}", "Reaction chart: {c}"],
  Biology: ["Diagram practice: {c}", "Case study: {c}"],
  "Environmental Studies": ["Activity sheet: {c}", "Draw and describe: {c}"],
};
let asgSeq = 1;
for (const c of classes) {
  for (const s of subjectsForGrade(c.grade)) {
    const templates = ASSIGNMENT_TEMPLATES[s.name];
    if (!templates) continue;
    const chapters = chaptersFor(s.name);
    const count = c.id === DEMO_IDS.demoClass || priya.classIds.includes(c.id) ? 4 : 2;
    for (let k = 0; k < count; k++) {
      const offsets = [-24, -9, 3, 8];
      const due = addDays(TODAY, offsets[k % offsets.length]! + rng.int(-1, 1));
      const chapter = chapters[(k + c.grade) % chapters.length]!;
      const t = teacherForClassSubject(c.id, s.name)!;
      const total = c.studentCount;
      const isPast = due < TODAY;
      assignments.push({
        id: `asg_${pad(asgSeq++, 4)}`, title: templates[k % templates.length]!.replace("{c}", chapter), subject: s.name,
        classId: c.id, className: c.name, teacherId: t.id, teacherName: t.name,
        description: `Complete the ${s.name.toLowerCase()} task on "${chapter}". Show your working clearly and cite any references you use.`,
        instructions: ["Write your name, class and roll number on the first page.", "Submit as a single PDF or clear photos of each page.", "Late submissions lose 10% of marks per day unless approved."],
        attachments: [{ id: `att_${asgSeq}`, name: `${s.code}_${chapter.slice(0, 18).replace(/\W+/g, "_")}_brief.pdf`, size: rng.int(80, 900) * 1024, type: "application/pdf" }],
        assignedDate: iso(subDays(due, rng.int(5, 10))), dueDate: iso(due), maxMarks: rng.pick([10, 20, 25, 50]),
        totalStudents: total, submissionsCount: isPast ? Math.round(total * (0.82 + rng.next() * 0.16)) : Math.round(total * rng.next() * 0.5),
      });
    }
  }
}

// ---------------- Exams ----------------
export const exams: Exam[] = [];
let examSeq = 1;
const EXAM_PLAN: { name: string; type: Exam["type"]; offset: number; status: Exam["status"]; max: number; dur: number }[] = [
  { name: "Unit Test 1", type: "Unit Test", offset: -150, status: "Results Published", max: 25, dur: 60 },
  { name: "Mid-Term Examination", type: "Mid-Term", offset: -60, status: "Results Published", max: 80, dur: 180 },
  { name: "Unit Test 2", type: "Unit Test", offset: -12, status: "Completed", max: 25, dur: 60 },
  { name: "Unit Test 3", type: "Unit Test", offset: 9, status: "Scheduled", max: 25, dur: 60 },
  { name: "Pre-Final Examination", type: "Final", offset: 70, status: "Draft", max: 80, dur: 180 },
];
for (const c of classes) {
  const subs = subjectsForGrade(c.grade).filter((s) => s.type !== "Co-curricular");
  for (const plan of EXAM_PLAN) {
    subs.forEach((s, i) => {
      const date = addDays(TODAY, plan.offset + i);
      const chapters = chaptersFor(s.name);
      exams.push({
        id: `exm_${pad(examSeq++, 5)}`, name: plan.name, type: plan.type, subject: s.name, classId: c.id, className: c.name,
        date: iso(isSunday(date) ? addDays(date, 1) : date), startTime: "09:00", durationMins: plan.dur, maxMarks: plan.max,
        passingMarks: Math.round(plan.max * 0.33), room: c.room, status: plan.status,
        syllabus: chapters.slice(0, Math.min(chapters.length, plan.type === "Unit Test" ? 3 : 6)),
        createdBy: teacherForClassSubject(c.id, s.name)?.name ?? "Examination Cell",
      });
    });
  }
}
export const markOverrides = new Map<string, number | null>(); // `${examId}|${studentId}`

// ---------------- Fees ----------------
export const feeStructures: FeeStructure[] = [];
const tuitionFor = (g: number) => (g <= 5 ? 72000 : g <= 8 ? 86000 : g <= 10 ? 98000 : 118000);
for (let g = 1; g <= 12; g++) {
  feeStructures.push(
    { id: `fs_${g}_tui`, grade: g, category: "Tuition Fee", amount: tuitionFor(g), frequency: "Annual", dueDay: 10 },
    { id: `fs_${g}_lab`, grade: g, category: g >= 6 ? "Laboratory Fee" : "Activity Fee", amount: g >= 6 ? 6000 : 4500, frequency: "Annual", dueDay: 10 },
    { id: `fs_${g}_lib`, grade: g, category: "Library & Digital Resources", amount: 3500, frequency: "Annual", dueDay: 10 },
    { id: `fs_${g}_exm`, grade: g, category: "Examination Fee", amount: g >= 9 ? 4500 : 3000, frequency: "Annual", dueDay: 10 },
    { id: `fs_${g}_sports`, grade: g, category: "Sports & Co-curricular", amount: 5000, frequency: "Annual", dueDay: 10 },
  );
}
export const invoices: FeeInvoice[] = [];
export const payments: Payment[] = [];
let invSeq = 1, rcptSeq = 1;
const TERMS = [
  { term: "Term 1 (Apr–Jul)", issue: subMonths(TODAY, 8), due: addDays(subMonths(TODAY, 8), 15) },
  { term: "Term 2 (Aug–Nov)", issue: subMonths(TODAY, 4), due: addDays(subMonths(TODAY, 4), 15) },
  { term: "Term 3 (Dec–Mar)", issue: subDays(TODAY, 8), due: addDays(TODAY, 12) },
];
for (const s of students) {
  const items = feeStructures.filter((f) => f.grade === s.grade).map((f) => ({ category: f.category, amount: Math.round(f.amount / 3) }));
  const transport = s.transportRouteId ? 2800 * 4 : 0;
  if (transport) items.push({ category: "Transport Fee", amount: transport });
  const amount = items.reduce((a, b) => a + b.amount, 0);
  const discount = rng.chance(0.08) ? Math.round(amount * 0.1) : 0;
  TERMS.forEach((t, ti) => {
    const roll = rng.next();
    let status: FeeInvoice["status"];
    let paid: number;
    if (ti === 0) { status = roll < 0.985 ? "Paid" : "Overdue"; }
    else if (ti === 1) { status = roll < 0.88 ? "Paid" : roll < 0.94 ? "Partially Paid" : "Overdue"; }
    else { status = roll < 0.42 ? "Paid" : roll < 0.5 ? "Partially Paid" : "Pending"; }
    if (s.id === DEMO_IDS.student) status = ti < 2 ? "Paid" : "Pending";
    if (s.id === DEMO_IDS.sibling) status = ti === 0 ? "Paid" : ti === 1 ? "Partially Paid" : "Pending";
    const net = amount - discount;
    paid = status === "Paid" ? net : status === "Partially Paid" ? Math.round(net * 0.5) : 0;
    const inv: FeeInvoice = {
      id: `inv_${pad(invSeq, 5)}`, invoiceNo: `INV-2026-${pad(invSeq++, 5)}`, studentId: s.id, studentName: s.name, className: `${s.grade}-${s.section}`,
      term: t.term, issueDate: iso(t.issue), dueDate: iso(t.due), items, amount, discount, paid, status,
    };
    invoices.push(inv);
    if (paid > 0) {
      payments.push({
        id: `pay_${pad(rcptSeq, 5)}`, receiptNo: `RCPT-${pad(rcptSeq++, 6)}`, invoiceId: inv.id, invoiceNo: inv.invoiceNo, studentId: s.id, studentName: s.name,
        amount: paid, method: rng.pick(["UPI", "UPI", "Net Banking", "Card", "Cash", "Cheque"] as const),
        paidAt: iso(addDays(t.issue, rng.int(1, ti === 2 ? 7 : 25))), reference: `TXN${rng.int(100000000, 999999999)}`,
      });
    }
  });
}

// ---------------- Staff (non-teaching) ----------------
export const staff: Staff[] = [];
const STAFF_ROLES: [string, string, number][] = [
  ["Principal", "Administration", 1], ["Vice Principal", "Administration", 2], ["School Administrator", "Administration", 2], ["Accountant", "Accounts", 3],
  ["HR Manager", "Human Resources", 1], ["Librarian", "Library", 2], ["Transport Manager", "Transport", 1], ["Receptionist", "Front Office", 2],
  ["Lab Assistant", "Science", 3], ["IT Administrator", "IT", 2], ["School Nurse", "Health", 2], ["Counsellor", "Student Welfare", 2],
  ["Driver", "Transport", 10], ["Security Guard", "Facilities", 6], ["Housekeeping", "Facilities", 8],
];
let staffSeq = 1;
for (const [role, dept, n] of STAFF_ROLES) for (let i = 0; i < n; i++) {
  const gender = rng.chance(0.5) ? "Male" : "Female";
  const name = freshName(gender);
  staff.push({ id: `stf_${pad(staffSeq, 3)}`, employeeId: `AAIS-S${pad(staffSeq++, 3)}`, name, role, department: dept, email: emailOf(name, "aiacharya.edu.in"), phone: phone(), joiningDate: iso(subMonths(TODAY, rng.int(6, 120))), status: rng.chance(0.05) ? "On Leave" : "Active", salary: role === "Principal" ? 185000 : role === "Vice Principal" ? 135000 : ["Driver", "Security Guard", "Housekeeping"].includes(role) ? rng.int(18000, 26000) : rng.int(32000, 78000) });
}
staff[0]!.name = "Dr. Meenakshi Raghavan";

export const leaveRequests: LeaveRequest[] = Array.from({ length: 14 }, (_, i) => {
  const t = teachers[(i * 7 + 3) % teachers.length]!;
  const from = addDays(TODAY, rng.int(-20, 15));
  const days = rng.int(1, 4);
  return { id: `lv_${pad(i + 1, 3)}`, staffId: t.id, staffName: t.name, type: rng.pick(["Casual", "Sick", "Earned", "On Duty"] as const), from: iso(from), to: iso(addDays(from, days - 1)), days, reason: rng.pick(["Family function", "Fever and cold", "Attending CBSE workshop", "Personal work", "Medical appointment", "Travel to hometown"]), status: from < TODAY ? rng.pick(["Approved", "Approved", "Rejected"] as const) : "Pending", appliedOn: iso(subDays(from, rng.int(2, 10))) };
});
leaveRequests.push({ id: "lv_demo", staffId: priya.id, staffName: priya.name, type: "Casual", from: iso(addDays(TODAY, 16)), to: iso(addDays(TODAY, 17)), days: 2, reason: "Sister's wedding in Vijayawada", status: "Pending", appliedOn: iso(subDays(TODAY, 1)) });

// ---------------- Admissions ----------------
export const admissions: AdmissionApplication[] = Array.from({ length: 28 }, (_, i) => {
  const gender = rng.chance(0.5) ? "Male" : "Female";
  const surname = rng.pick(SURNAMES);
  const grade = rng.pick([1, 1, 1, 2, 3, 5, 6, 6, 8, 9, 11, 11]);
  const parent = `${rng.pick(MALE_ADULT)} ${surname}`;
  const status = rng.pick(["Submitted", "Submitted", "Under Review", "Under Review", "Documents Pending", "Approved", "Rejected", "Enrolled"] as const);
  return {
    id: `adm_${pad(i + 1, 3)}`, applicationNo: `APP-2027-${pad(i + 101, 4)}`, studentName: `${rng.pick(gender === "Male" ? MALE_NAMES : FEMALE_NAMES)} ${surname}`,
    dob: iso(subMonths(TODAY, (grade + 5) * 12 + rng.int(0, 11))), gender, gradeApplied: grade,
    previousSchool: grade === 1 ? "Little Steps Pre-School" : rng.pick(["Delhi Public School", "Kendriya Vidyalaya", "St. Mary's High School", "Narayana School", "Oakridge International", "Sri Chaitanya School"]),
    parentName: parent, parentPhone: phone(), parentEmail: emailOf(parent, "example.com"),
    address: `${rng.int(1, 40)}-${rng.int(1, 300)}, ${rng.pick(CITY_AREAS)}, Hyderabad`, appliedOn: iso(subDays(TODAY, rng.int(1, 45))), status,
    documents: [
      { name: "Birth certificate", verified: status !== "Submitted" },
      { name: "Previous report card", verified: !["Submitted", "Documents Pending"].includes(status) },
      { name: "Transfer certificate", verified: ["Approved", "Enrolled"].includes(status) },
      { name: "Aadhaar (masked)", verified: status !== "Submitted" },
      { name: "Passport-size photograph", verified: true },
    ],
    admissionNo: status === "Enrolled" ? `AAIS/2027/${2001 + i}` : undefined,
  };
});

// ---------------- Finance ----------------
export const transactions: Transaction[] = [];
let txSeq = 1;
const EXPENSES: [string, number, number][] = [["Salaries", 4200000, 4500000], ["Utilities", 180000, 260000], ["Transport Fuel & Maintenance", 210000, 320000], ["Infrastructure & Repairs", 80000, 420000], ["Teaching Supplies", 60000, 140000], ["Technology & Software", 70000, 190000], ["Events & Activities", 30000, 220000], ["Housekeeping & Security", 160000, 190000]];
for (let m = 11; m >= 0; m--) {
  const monthStart = subMonths(TODAY, m);
  const feeMonth = [8, 4, 0].includes(m);
  const feeIncome = feeMonth ? rng.int(26000000, 31000000) : rng.int(2200000, 4800000);
  transactions.push({ id: `tx_${pad(txSeq++, 4)}`, date: iso(addDays(monthStart, -rng.int(0, 20))), type: "Income", category: "Tuition & Fees", description: "Fee collections (consolidated)", amount: feeIncome, method: "Bank", reference: `FEE-${format(monthStart, "MMyy")}` });
  transactions.push({ id: `tx_${pad(txSeq++, 4)}`, date: iso(addDays(monthStart, -rng.int(0, 20))), type: "Income", category: "Transport Fees", description: "Transport fee collections", amount: rng.int(900000, 1300000), method: "Bank", reference: `TRN-${format(monthStart, "MMyy")}` });
  if (rng.chance(0.5)) transactions.push({ id: `tx_${pad(txSeq++, 4)}`, date: iso(addDays(monthStart, -rng.int(0, 20))), type: "Income", category: "Grants & Donations", description: rng.pick(["CSR grant – STEM lab", "Alumni association donation", "Sports sponsorship"]), amount: rng.int(150000, 900000), method: "Bank", reference: `GRT-${rng.int(1000, 9999)}` });
  for (const [cat, lo, hi] of EXPENSES) transactions.push({ id: `tx_${pad(txSeq++, 4)}`, date: iso(addDays(monthStart, -rng.int(0, 25))), type: "Expense", category: cat, description: `${cat} – ${format(monthStart, "MMM yyyy")}`, amount: rng.int(lo, hi), method: rng.pick(["Bank", "Bank", "Cheque", "UPI"]), reference: `EXP-${rng.int(10000, 99999)}` });
}
transactions.sort((a, b) => b.date.localeCompare(a.date));
export const budgets: Budget[] = [
  ["Academics", 6800000, 0.62], ["Infrastructure", 5200000, 0.71], ["Technology", 2400000, 0.55], ["Sports & Activities", 1800000, 0.68],
  ["Transport", 3600000, 0.66], ["Library", 900000, 0.48], ["Events", 1200000, 0.74], ["Staff Development", 800000, 0.39],
].map(([d, a, p], i) => ({ id: `bud_${i + 1}`, department: d as string, allocated: a as number, spent: Math.round((a as number) * (p as number)), year: "2026-27" }));

// Seeded today helper strings for static content.
export const daysFromToday = (n: number) => iso(addDays(TODAY, n));
export const atTime = (n: number, hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  const d = addDays(TODAY, n);
  d.setHours(h!, m!, 0, 0);
  return iso(d);
};
