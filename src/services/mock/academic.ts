import { addDays, format, parseISO, startOfWeek, subDays, subMonths } from "date-fns";
import { average, createRng, uid } from "@/lib/utils";
import type {
  AttendanceSheetEntry, AttendanceStatus, Exam, MarkEntry, MockTestResult, Student, StudentAssignment, Submission,
  SubjectProgress, Teacher, Weekday,
} from "@/types";
import {
  ServiceError, type AIRecommendation, type AssignmentService, type AttendanceService, type AttendanceSummary,
  type ExamService, type QuestionBankItem, type StudentPerformance, type StudentService, type TeacherService, type WeakStudent,
} from "../contracts";
import { clone, delay, notFound } from "./helpers";
import {
  DEMO_IDS, TODAY, assignments, attendanceHistory, attendanceOverrides, attendanceStatusFor, classById, exams,
  gradeFor, invoices, iso, isSchoolDay, leaveRequests, markOverrides, scoreFor, staff, studentById, students, studentsInClass,
  teacherById, teacherForClassSubject, teachers, timetable, ymd,
} from "./data/db";
import { achievements, events, healthRecords, meetingRequests, notices, studyMaterials } from "./data/static";
import { chaptersFor, subjectsForGrade } from "./data/curriculum";
import { bankSubjects, bankTopics, questionsFor } from "./data/questions";

// ---------------- Helpers ----------------
const WEEKDAY_NAMES: Weekday[] = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const todayWeekday = (): Weekday | null => {
  const d = TODAY.getDay();
  return d === 0 ? null : WEEKDAY_NAMES[d - 1]!;
};

const submissionStore = new Map<string, Submission>();

function deriveSubmission(a: (typeof assignments)[number], s: Student): Submission {
  const key = `${a.id}|${s.id}`;
  const stored = submissionStore.get(key);
  if (stored) return stored;
  const r = createRng([...key].reduce((x, c) => (x * 31 + c.charCodeAt(0)) >>> 0, 3)).next();
  const due = parseISO(a.dueDate);
  const isPast = due < TODAY;
  const submitRate = a.totalStudents ? a.submissionsCount / a.totalStudents : 0.8;
  let status: Submission["status"];
  if (isPast) status = r < submitRate ? (r < submitRate * 0.8 ? "Graded" : "Submitted") : "Overdue";
  else status = r < submitRate ? "Submitted" : "Pending";
  if (s.id === DEMO_IDS.student) status = isPast ? (r < 0.85 ? "Graded" : "Submitted") : r < 0.3 ? "Submitted" : "Pending";
  const submittedAt = status === "Submitted" || status === "Graded" ? iso(subDays(isPast ? due : TODAY, Math.floor(r * 3))) : undefined;
  const marks = status === "Graded" ? Math.round((scoreFor(s.id, a.subject, a.id) / 100) * a.maxMarks) : undefined;
  return {
    id: `sbm_${a.id}_${s.id}`, assignmentId: a.id, studentId: s.id, studentName: s.name, rollNo: s.rollNo, status, submittedAt,
    files: submittedAt ? [{ id: uid("f"), name: `${s.name.split(" ")[0]}_${a.subject.replace(/\W/g, "")}_submission.pdf`, size: 380_000 + Math.round(r * 900_000), type: "application/pdf" }] : [],
    marks, grade: marks !== undefined ? gradeFor((marks / a.maxMarks) * 100) : undefined,
    feedback: marks !== undefined ? (marks / a.maxMarks > 0.85 ? "Excellent work — clear and well organised." : marks / a.maxMarks > 0.65 ? "Good effort. Review the steps in Q3 and Q5." : "Please revisit the chapter and meet me after class.") : undefined,
    history: submittedAt ? [{ at: submittedAt, action: "Submitted" }, ...(marks !== undefined ? [{ at: iso(addDays(parseISO(submittedAt), 2)), action: `Graded ${marks}/${a.maxMarks}` }] : [])] : [],
  };
}

export function markFor(exam: Exam, studentId: string): number | null {
  const o = markOverrides.get(`${exam.id}|${studentId}`);
  if (o !== undefined) return o;
  if (exam.status === "Scheduled" || exam.status === "Draft" || exam.status === "Ongoing") return null;
  return Math.round((scoreFor(studentId, exam.subject, exam.name) / 100) * exam.maxMarks);
}

function attendanceSummary(studentId: string): AttendanceSummary {
  const records = attendanceHistory(studentId, 150).filter((r) => r.status !== "Holiday");
  const count = (s: AttendanceStatus) => records.filter((r) => r.status === s).length;
  const present = count("Present"), late = count("Late"), half = count("Half Day");
  const total = records.length;
  const weekStart = startOfWeek(TODAY, { weekStartsOn: 1 });
  const week = WEEKDAY_NAMES.map((day, i) => {
    const d = addDays(weekStart, i);
    return { day: day.slice(0, 3), date: iso(d), status: d > TODAY ? ("Holiday" as AttendanceStatus) : attendanceStatusFor(studentId, d) };
  });
  const monthly = Array.from({ length: 6 }, (_, i) => {
    const m = subMonths(TODAY, 5 - i);
    const inMonth = records.filter((r) => format(parseISO(r.date), "yyyy-MM") === format(m, "yyyy-MM"));
    const ok = inMonth.filter((r) => ["Present", "Late"].includes(r.status)).length + inMonth.filter((r) => r.status === "Half Day").length * 0.5;
    return { month: format(m, "MMM"), percentage: inMonth.length ? Math.round((ok / inMonth.length) * 1000) / 10 : 0 };
  });
  return {
    percentage: total ? Math.round(((present + late + half * 0.5) / total) * 1000) / 10 : 0,
    present, absent: count("Absent"), late, halfDay: half, medicalLeave: count("Medical Leave"), totalDays: total, week, monthly,
  };
}

function classExams(classId: string) {
  return exams.filter((e) => e.classId === classId);
}

function performanceFor(student: Student): StudentPerformance {
  const ex = classExams(student.classId);
  const roster = studentsInClass(student.classId);
  const termNames = ["Unit Test 1", "Mid-Term Examination", "Unit Test 2"];
  const pctFor = (sid: string, examName: string) => {
    const list = ex.filter((e) => e.name === examName);
    const vals = list.map((e) => { const m = markFor(e, sid); return m === null ? null : (m / e.maxMarks) * 100; }).filter((v): v is number => v !== null);
    return vals.length ? average(vals) : 0;
  };
  const terms = termNames.map((t) => {
    const date = ex.find((e) => e.name === t)?.date ?? iso(TODAY);
    return { term: t, date, percentage: Math.round(pctFor(student.id, t) * 10) / 10, classAverage: Math.round(average(roster.map((s) => pctFor(s.id, t))) * 10) / 10 };
  });
  const mid = ex.filter((e) => e.name === "Mid-Term Examination");
  const subjects = mid.map((e) => {
    const m = markFor(e, student.id) ?? 0;
    const classAvg = average(roster.map((s) => ((markFor(e, s.id) ?? 0) / e.maxMarks) * 100));
    const pct = (m / e.maxMarks) * 100;
    return { subject: e.subject, marks: m, maxMarks: e.maxMarks, grade: gradeFor(pct), classAverage: Math.round(classAvg * 10) / 10, teacherRemark: pct >= 85 ? "Excellent understanding; keep challenging yourself." : pct >= 70 ? "Good progress. Practise more application questions." : pct >= 50 ? "Needs regular revision of fundamentals." : "Requires focused support — remedial classes recommended." };
  });
  const overallOf = (sid: string) => average(termNames.map((t) => pctFor(sid, t)));
  const overall = Math.round(overallOf(student.id) * 10) / 10;
  const ranks = roster.map((s) => ({ id: s.id, v: overallOf(s.id) })).sort((a, b) => b.v - a.v);
  const trend = [
    ...terms.map((t) => ({ test: t.term.replace(" Examination", ""), score: t.percentage, classAverage: t.classAverage })),
  ];
  const last = terms[terms.length - 1]!.percentage, first = terms[0]!.percentage;
  const slope = (last - first) / 2;
  const centre = Math.min(98, Math.max(30, last + slope * 0.6));
  return {
    overall, classAverage: Math.round(average(terms.map((t) => t.classAverage)) * 10) / 10,
    rank: ranks.findIndex((r) => r.id === student.id) + 1, classSize: roster.length, subjects, terms, trend,
    prediction: {
      expectedRange: [Math.round(Math.max(0, centre - 5)), Math.round(Math.min(100, centre + 5))], confidence: 0.72,
      drivers: [
        slope >= 0 ? `Scores rose by ${slope.toFixed(1)} points per test on average` : `Scores fell by ${Math.abs(slope).toFixed(1)} points per test on average`,
        `Attendance at ${student.attendancePct}%`,
        subjects.length ? `Lowest subject: ${[...subjects].sort((a, b) => a.marks / a.maxMarks - b.marks / b.maxMarks)[0]!.subject}` : "Not enough data yet",
      ],
    },
  };
}

function recommendationsFor(student: Student): AIRecommendation[] {
  const perf = performanceFor(student);
  const sorted = [...perf.subjects].sort((a, b) => a.marks / a.maxMarks - b.marks / b.maxMarks);
  const weakest = sorted[0], second = sorted[1], best = sorted[sorted.length - 1];
  const recs: AIRecommendation[] = [];
  if (weakest) recs.push({ id: "rec_1", type: "practice", subject: weakest.subject, title: `Practise ${chaptersFor(weakest.subject)[4] ?? "core concepts"}`, description: `Your ${weakest.subject} mid-term score (${Math.round((weakest.marks / weakest.maxMarks) * 100)}%) is your lowest. A 15-question adaptive mock test on this chapter is ready.`, confidence: 0.78 });
  if (second) recs.push({ id: "rec_2", type: "revision", subject: second.subject, title: `Revise ${second.subject} before Unit Test 3`, description: "Spend 25 minutes a day for the next 5 days. Revision notes and two worksheets have been added to Subjects.", confidence: 0.7 });
  if (best) recs.push({ id: "rec_3", type: "resource", subject: best.subject, title: `Stretch goal in ${best.subject}`, description: `You're ahead of the class average in ${best.subject}. Try the Olympiad-level problem set for a challenge.`, confidence: 0.64 });
  recs.push({ id: "rec_4", type: "habit", title: "Keep your morning streak", description: "You have been on time 9 of the last 10 school days. Being on time links strongly to better first-period scores.", confidence: 0.6 });
  return recs;
}

function studentAssignments(s: Student): StudentAssignment[] {
  return assignments
    .filter((a) => a.classId === s.classId)
    .map((a) => ({ ...a, submission: deriveSubmission(a, s) }))
    .sort((a, b) => b.dueDate.localeCompare(a.dueDate));
}

function subjectProgress(s: Student): SubjectProgress[] {
  return subjectsForGrade(s.grade).map((sub, i) => {
    const chapters = chaptersFor(sub.name);
    const progress = Math.min(100, 52 + ((i * 7 + s.grade * 3) % 30));
    const done = Math.round((chapters.length * progress) / 100);
    const t = teacherForClassSubject(s.classId, sub.name)!;
    const total = sub.periods * 16;
    return {
      subject: sub.name, teacherName: t.name, teacherId: t.id, progress, currentTopic: chapters[Math.min(done, chapters.length - 1)]!,
      chaptersCompleted: chapters.slice(0, done), chaptersRemaining: chapters.slice(done), classesTotal: total,
      classesAttended: Math.round(total * (s.attendancePct / 100)), color: sub.color,
      averageScore: Math.round(average(classExams(s.classId).filter((e) => e.subject === sub.name).map((e) => { const m = markFor(e, s.id); return m === null ? NaN : (m / e.maxMarks) * 100; }).filter((v) => !Number.isNaN(v)))) || 0,
    };
  });
}

function getStudentOrThrow(id: string) {
  const s = studentById(id);
  if (!s) notFound("Student");
  return s;
}

function upcomingExamsFor(classId: string) {
  return classExams(classId).filter((e) => parseISO(e.date) >= TODAY && e.status !== "Draft").sort((a, b) => a.date.localeCompare(b.date));
}

function studentDashboard(s: Student) {
  const day = todayWeekday();
  const asg = studentAssignments(s);
  const perf = performanceFor(s);
  return {
    student: clone(s),
    attendance: attendanceSummary(s.id),
    pendingAssignments: asg.filter((a) => a.submission.status === "Pending" || a.submission.status === "Overdue").sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    upcomingExams: upcomingExamsFor(s.classId).slice(0, 5),
    notices: clone(notices.slice(0, 4)),
    todaySchedule: day ? timetable.filter((t) => t.classId === s.classId && t.day === day).sort((a, b) => a.period - b.period) : [],
    subjectPerformance: perf.subjects.map((x) => ({ subject: x.subject, score: Math.round((x.marks / x.maxMarks) * 100), classAverage: Math.round(x.classAverage) })),
    achievements: clone(achievements.filter((a) => a.studentId === s.id).slice(0, 3)),
    events: clone(events.filter((e) => parseISO(e.date) >= TODAY).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4)),
    recommendations: recommendationsFor(s),
  };
}

// ---------------- Student service ----------------
export const mockStudentService: StudentService = {
  async getDashboard(studentId) {
    await delay();
    return studentDashboard(getStudentOrThrow(studentId));
  },
  async getParentDashboard(studentId) {
    await delay();
    const s = getStudentOrThrow(studentId);
    const inv = invoices.filter((i) => i.studentId === s.id);
    const total = inv.reduce((a, i) => a + i.amount - i.discount, 0);
    const paid = inv.reduce((a, i) => a + i.paid, 0);
    return {
      ...studentDashboard(s),
      fees: { total, paid, pending: total - paid, nextDue: clone(inv.filter((i) => i.status !== "Paid").sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0]) },
      meetings: clone(meetingRequests.filter((m) => m.studentId === s.id)),
      health: clone(healthRecords.find((h) => h.studentId === s.id) ?? null),
      performance: performanceFor(s),
    };
  },
  async getChildren(user) {
    await delay(150, 300);
    return clone((user.childIds ?? []).map((id) => studentById(id)).filter((s): s is Student => !!s));
  },
  async get(id) {
    await delay(150, 350);
    return clone(getStudentOrThrow(id));
  },
  async list() {
    await delay();
    return clone(students);
  },
  async create(input) {
    await delay(500, 900);
    const cls = classById(input.classId);
    if (!cls) throw new ServiceError("VALIDATION", "Select a valid class.");
    const s: Student = { ...input, id: uid("stu"), rollNo: studentsInClass(cls.id).length + 1, attendancePct: 100, gpa: 0 };
    students.push(s);
    cls.studentCount++;
    return clone(s);
  },
  async update(id, patch) {
    await delay(400, 700);
    const s = getStudentOrThrow(id);
    if (patch.classId && patch.classId !== s.classId) {
      const to = classById(patch.classId);
      if (!to) throw new ServiceError("VALIDATION", "Select a valid class.");
      classById(s.classId)!.studentCount--;
      to.studentCount++;
      patch = { ...patch, grade: to.grade, section: to.section };
    }
    Object.assign(s, patch, { id });
    return clone(s);
  },
  async remove(id) {
    await delay(400, 700);
    const idx = students.findIndex((s) => s.id === id);
    if (idx < 0) notFound("Student");
    const [s] = students.splice(idx, 1);
    const c = classById(s!.classId);
    if (c) c.studentCount--;
  },
  async promote(ids, toClassId) {
    await delay(600, 1000);
    const to = classById(toClassId);
    if (!to) throw new ServiceError("VALIDATION", "Select a valid class.");
    let n = 0;
    for (const id of ids) {
      const s = studentById(id);
      if (!s) continue;
      classById(s.classId)!.studentCount--;
      Object.assign(s, { classId: to.id, grade: to.grade, section: to.section });
      to.studentCount++;
      n++;
    }
    return n;
  },
  async transfer(id, reason) {
    await delay(500, 800);
    const s = getStudentOrThrow(id);
    s.status = "Transferred";
    void reason;
    return clone(s);
  },
  async getTimetable(classId) {
    await delay();
    return clone(timetable.filter((t) => t.classId === classId));
  },
  async getAssignments(studentId) {
    await delay();
    return clone(studentAssignments(getStudentOrThrow(studentId)));
  },
  async submitAssignment(studentId, assignmentId, { files, comment }) {
    await delay(800, 1400);
    const s = getStudentOrThrow(studentId);
    const a = assignments.find((x) => x.id === assignmentId);
    if (!a) notFound("Assignment");
    const prev = deriveSubmission(a, s);
    if (prev.status === "Graded") throw new ServiceError("CONFLICT", "This assignment has already been graded.");
    const now = new Date().toISOString();
    const sub: Submission = { ...prev, status: "Submitted", submittedAt: now, files, comment, history: [...prev.history, { at: now, action: prev.submittedAt ? "Resubmitted" : "Submitted" }] };
    if (!prev.submittedAt) a.submissionsCount++;
    submissionStore.set(`${a.id}|${s.id}`, sub);
    return clone(sub);
  },
  async getSubjects(studentId) {
    await delay();
    return subjectProgress(getStudentOrThrow(studentId));
  },
  async getMaterials() {
    await delay();
    return clone(studyMaterials);
  },
  async getAchievements(studentId) {
    await delay();
    return clone(achievements.filter((a) => a.studentId === studentId));
  },
  async getPerformance(studentId) {
    await delay();
    return performanceFor(getStudentOrThrow(studentId));
  },
  async getAttendance(studentId) {
    await delay();
    getStudentOrThrow(studentId);
    return { records: attendanceHistory(studentId, 150), summary: attendanceSummary(studentId) };
  },
  async getExams(studentId) {
    await delay();
    const s = getStudentOrThrow(studentId);
    return clone(classExams(s.classId).filter((e) => e.status !== "Draft").sort((a, b) => a.date.localeCompare(b.date)));
  },
  async getHealth(studentId) {
    await delay();
    return clone(healthRecords.find((h) => h.studentId === studentId) ?? null);
  },
};

// ---------------- Teacher service ----------------
function teacherSubjectFor(t: Teacher, classId: string) {
  return t.subjects.find((sub) => teacherForClassSubject(classId, sub)?.id === t.id) ?? t.subjects[0]!;
}

function weakStudentsFor(t: Teacher, classId?: string): WeakStudent[] {
  const out: WeakStudent[] = [];
  for (const cid of t.classIds) {
    if (classId && cid !== classId) continue;
    const subject = teacherSubjectFor(t, cid);
    const ex = classExams(cid).filter((e) => e.subject === subject && ["Unit Test 1", "Mid-Term Examination", "Unit Test 2"].includes(e.name));
    for (const s of studentsInClass(cid)) {
      const scores = ex.map((e) => { const m = markFor(e, s.id); return m === null ? null : Math.round((m / e.maxMarks) * 100); }).filter((v): v is number => v !== null);
      const avg = average(scores);
      if (scores.length && avg < 55) {
        const trendDown = scores.length > 1 && scores[scores.length - 1]! < scores[0]!;
        out.push({
          student: clone(s), className: classById(cid)!.name, subject, recentScores: scores, average: Math.round(avg), attendancePct: s.attendancePct,
          risk: avg < 45 ? "High" : "Medium", predictedScore: [Math.max(0, Math.round(avg - 6)), Math.round(avg + 6)],
          reasons: [trendDown ? "Scores declining across recent tests" : "Consistently below class average", s.attendancePct < 85 ? `Low attendance (${s.attendancePct}%)` : "Attendance is adequate — focus on concept gaps", `Weak area: ${chaptersFor(subject)[2] ?? "fundamentals"}`],
        });
      }
    }
  }
  return out.sort((a, b) => a.average - b.average);
}

function teacherOrThrow(id: string) {
  const t = teacherById(id);
  if (!t) notFound("Teacher");
  return t;
}

export const mockTeacherService: TeacherService = {
  async getDashboard(teacherId) {
    await delay();
    const t = teacherOrThrow(teacherId);
    const day = todayWeekday();
    const myClasses = t.classIds.map((id) => classById(id)!).filter(Boolean);
    const roster = myClasses.flatMap((c) => studentsInClass(c.id));
    const myAssignments = assignments.filter((a) => a.teacherId === t.id);
    const pending = myAssignments.filter((a) => parseISO(a.dueDate) < addDays(TODAY, 1) && a.submissionsCount > 0);
    const classPerformance = myClasses.map((c) => {
      const subject = teacherSubjectFor(t, c.id);
      const ex = classExams(c.id).filter((e) => e.subject === subject && e.name === "Mid-Term Examination")[0];
      const rs = studentsInClass(c.id);
      return { className: `${c.grade}-${c.section}`, average: ex ? Math.round(average(rs.map((s) => ((markFor(ex, s.id) ?? 0) / ex.maxMarks) * 100))) : 0, attendance: Math.round(average(rs.map((s) => s.attendancePct)) * 10) / 10 };
    });
    return {
      teacher: clone(t),
      totals: { students: roster.length, classes: myClasses.length, averageAttendance: Math.round(average(roster.map((s) => s.attendancePct)) * 10) / 10, averagePerformance: Math.round(average(classPerformance.map((c) => c.average))), pendingEvaluations: pending.reduce((a, x) => a + Math.round(x.submissionsCount * 0.35), 0) },
      todaySchedule: day ? clone(timetable.filter((s) => s.teacherId === t.id && s.day === day).sort((a, b) => a.period - b.period)) : [],
      classPerformance, pendingEvaluations: clone(pending.slice(0, 5)), weakStudents: weakStudentsFor(t).slice(0, 8),
      activities: [
        { id: "ta1", at: iso(subDays(new Date(), 0)), title: "14 submissions received", description: "Problem set · Grade 8-A", type: "assignment" },
        { id: "ta2", at: iso(subDays(new Date(), 1)), title: "Attendance submitted", description: "Grade 9-A · Period 2", type: "attendance" },
        { id: "ta3", at: iso(subDays(new Date(), 1)), title: "Unit Test 2 marks entered", description: "Grade 10-A · Mathematics", type: "exam" },
        { id: "ta4", at: iso(subDays(new Date(), 2)), title: "Announcement sent", description: "Grade 8-B · Bring geometry box", type: "notice" },
      ],
      meetings: clone(meetingRequests.filter((m) => m.teacherId === t.id)),
    };
  },
  async getClasses(teacherId) {
    await delay();
    const t = teacherOrThrow(teacherId);
    const day = todayWeekday();
    return t.classIds.map((cid) => {
      const c = classById(cid)!;
      const subject = teacherSubjectFor(t, cid);
      const rs = studentsInClass(cid);
      const mid = classExams(cid).find((e) => e.subject === subject && e.name === "Mid-Term Examination");
      return {
        ...clone(c), subject, isClassTeacher: c.classTeacherId === t.id, studentCount: rs.length,
        averageAttendance: Math.round(average(rs.map((s) => s.attendancePct)) * 10) / 10,
        averageScore: mid ? Math.round(average(rs.map((s) => ((markFor(mid, s.id) ?? 0) / mid.maxMarks) * 100))) : 0,
        syllabusProgress: 55 + ((c.grade * 7 + c.section.charCodeAt(0)) % 30),
        nextPeriod: day ? clone(timetable.find((s) => s.teacherId === t.id && s.classId === cid && s.day === day)) : undefined,
      };
    });
  },
  async getClassRoster(classId) {
    await delay();
    return clone(studentsInClass(classId));
  },
  async getStudents(teacherId) {
    await delay();
    const t = teacherOrThrow(teacherId);
    return clone(t.classIds.flatMap((cid) => studentsInClass(cid).map((s) => ({ ...s, className: classById(cid)!.name }))));
  },
  async getSchedule(teacherId) {
    await delay();
    return clone(timetable.filter((s) => s.teacherId === teacherId));
  },
  async getCalendar(teacherId) {
    await delay();
    const t = teacherOrThrow(teacherId);
    const examEvents = exams.filter((e) => t.classIds.includes(e.classId) && t.subjects.includes(e.subject) && parseISO(e.date) >= subDays(TODAY, 30) && e.status !== "Draft")
      .map((e) => ({ id: `cal_${e.id}`, title: `${e.name} · ${e.className}`, date: e.date, time: e.startTime, category: "Exam" as const, description: `${e.subject} · ${e.maxMarks} marks · ${e.durationMins} min`, location: e.room }));
    const meetingEvents = meetingRequests.filter((m) => m.teacherId === t.id).map((m) => ({ id: `cal_${m.id}`, title: `PTM: ${m.parentName} (${m.studentName})`, date: m.preferredDate, time: m.preferredSlot, category: "PTM" as const, description: `${m.reason} · ${m.status}`, location: m.mode }));
    const leaves = leaveRequests.filter((l) => l.staffId === t.id).map((l) => ({ id: `cal_${l.id}`, title: `${l.type} leave (${l.status})`, date: l.from, endDate: l.to, category: "Holiday" as const, description: l.reason }));
    return clone([...events, ...examEvents, ...meetingEvents, ...leaves]);
  },
  async getWeakStudents(teacherId, classId) {
    await delay();
    return weakStudentsFor(teacherOrThrow(teacherId), classId);
  },
  async getAnalytics(teacherId) {
    await delay();
    const t = teacherOrThrow(teacherId);
    const subjectWise = t.classIds.map((cid) => {
      const subject = teacherSubjectFor(t, cid);
      const ex = classExams(cid).filter((e) => e.subject === subject && e.status !== "Scheduled" && e.status !== "Draft");
      const rs = studentsInClass(cid);
      const scores = rs.map((s) => average(ex.map((e) => ((markFor(e, s.id) ?? 0) / e.maxMarks) * 100)));
      return { className: classById(cid)!.name, average: Math.round(average(scores)), highest: Math.round(Math.max(...scores)), lowest: Math.round(Math.min(...scores)), passRate: Math.round((scores.filter((x) => x >= 33).length / scores.length) * 100) };
    });
    const monthly = Array.from({ length: 6 }, (_, i) => {
      const row: Record<string, number | string> = { month: format(subMonths(TODAY, 5 - i), "MMM") };
      subjectWise.forEach((c, k) => (row[c.className.replace("Grade ", "")] = Math.round(c.average - 6 + i * 1.4 + ((k * 3 + i) % 4))));
      return row;
    });
    const all = t.classIds.flatMap((cid) => {
      const subject = teacherSubjectFor(t, cid);
      const mid = classExams(cid).find((e) => e.subject === subject && e.name === "Mid-Term Examination");
      return studentsInClass(cid).map((s) => ({ name: s.name, className: classById(cid)!.name, score: mid ? Math.round(((markFor(mid, s.id) ?? 0) / mid.maxMarks) * 100) : 0 }));
    });
    const bands = [["90–100", 90, 101], ["75–89", 75, 90], ["60–74", 60, 75], ["45–59", 45, 60], ["Below 45", 0, 45]] as const;
    return {
      overallAverage: Math.round(average(subjectWise.map((s) => s.average))), improvement: 3.8, totalStudents: all.length,
      topPerformers: [...all].sort((a, b) => b.score - a.score).slice(0, 5), monthly, subjectWise,
      distribution: bands.map(([band, lo, hi]) => ({ band, count: all.filter((x) => x.score >= lo && x.score < hi).length })),
    };
  },
  async list() {
    await delay();
    return clone(teachers);
  },
  async create(input) {
    await delay(500, 800);
    const t = { ...input, id: uid("tch") } as Teacher;
    teachers.unshift(t);
    return clone(t);
  },
  async update(id, patch) {
    await delay(400, 700);
    const t = teacherOrThrow(id);
    Object.assign(t, patch, { id });
    return clone(t);
  },
  async remove(id) {
    await delay(400, 700);
    const idx = teachers.findIndex((t) => t.id === id);
    if (idx < 0) notFound("Teacher");
    teachers.splice(idx, 1);
  },
};

// ---------------- Attendance service ----------------
const sheetMeta = new Map<string, { submitted: boolean; editor?: string }>();
export const mockAttendanceService: AttendanceService = {
  async getSheet(classId, date) {
    await delay();
    const d = parseISO(date);
    const roster = studentsInClass(classId);
    const key = `${classId}|${date}`;
    const meta = sheetMeta.get(key);
    const isPastDay = d < TODAY;
    const submitted = meta?.submitted ?? isPastDay;
    const entries: AttendanceSheetEntry[] = roster.map((s) => {
      const o = attendanceOverrides.get(`${s.id}|${ymd(d)}`);
      const derived = attendanceStatusFor(s.id, d);
      return { studentId: s.id, studentName: s.name, rollNo: s.rollNo, status: o ?? (submitted ? (derived === "Holiday" ? null : derived) : null) };
    });
    return { entries, submitted, lastEditedBy: meta?.editor };
  },
  async saveSheet(classId, date, entries, editor) {
    await delay(600, 1000);
    if (entries.some((e) => !e.status)) throw new ServiceError("VALIDATION", "Mark every student before saving.");
    const d = parseISO(date);
    for (const e of entries) attendanceOverrides.set(`${e.studentId}|${ymd(d)}`, e.status!);
    sheetMeta.set(`${classId}|${date}`, { submitted: true, editor });
  },
  async getClassHistory(classId, days = 30) {
    await delay();
    const roster = studentsInClass(classId);
    const out = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = subDays(TODAY, i);
      if (!isSchoolDay(d)) continue;
      const st = roster.map((s) => attendanceStatusFor(s.id, d));
      out.push({ date: iso(d), present: st.filter((x) => x === "Present").length, absent: st.filter((x) => x === "Absent" || x === "Medical Leave").length, late: st.filter((x) => x === "Late" || x === "Half Day").length, total: roster.length });
    }
    return out;
  },
  async getSchoolOverview() {
    await delay();
    const active = students.filter((s) => s.status === "Active");
    const today = isSchoolDay(TODAY) ? TODAY : subDays(TODAY, 1);
    const st = active.map((s) => attendanceStatusFor(s.id, today));
    const present = st.filter((x) => x === "Present").length, late = st.filter((x) => x === "Late").length;
    const absent = st.length - present - late;
    const byGrade = Array.from({ length: 12 }, (_, i) => {
      const g = active.filter((s) => s.grade === i + 1);
      return { grade: `G${i + 1}`, percentage: Math.round(average(g.map((s) => s.attendancePct)) * 10) / 10 };
    });
    const sample = active.filter((_, i) => i % 6 === 0);
    const weekly = Array.from({ length: 6 }, (_, i) => {
      const d = subDays(TODAY, 5 - i);
      const v = sample.map((s) => attendanceStatusFor(s.id, d)).filter((x) => x === "Present" || x === "Late").length;
      return { day: format(d, "EEE dd"), students: isSchoolDay(d) ? Math.round((v / sample.length) * 1000) / 10 : 0, teachers: isSchoolDay(d) ? 94 + ((i * 3) % 5) : 0 };
    }).filter((w) => w.students > 0);
    const monthly = Array.from({ length: 8 }, (_, i) => ({ month: format(subMonths(TODAY, 7 - i), "MMM"), percentage: [91.8, 93.2, 92.4, 90.1, 93.6, 94.1, 92.7, 93.4][i]! }));
    const lowAttendance = active.filter((s) => s.attendancePct < 80).sort((a, b) => a.attendancePct - b.attendancePct).slice(0, 25).map((s) => ({ student: clone(s), className: classById(s.classId)!.name, percentage: s.attendancePct }));
    const lateArrivals = active.map((s) => ({ s, count: attendanceHistory(s.id, 30).filter((r) => r.status === "Late").length })).filter((x) => x.count >= 2).sort((a, b) => b.count - a.count).slice(0, 25).map(({ s, count }) => ({ student: clone(s), className: classById(s.classId)!.name, count }));
    const pctToday = Math.round(((present + late) / st.length) * 1000) / 10;
    return { today: { percentage: pctToday, present, absent, late, total: st.length }, weeklyAverage: Math.round(average(weekly.map((w) => w.students)) * 10) / 10, byGrade, weekly, monthly, lowAttendance, lateArrivals };
  },
  async getStaffAttendance(date) {
    await delay();
    const d = parseISO(date);
    const people = [...teachers.map((t) => ({ id: t.id, name: t.name, role: `Teacher · ${t.subjects[0]}` })), ...staff.map((s) => ({ id: s.id, name: s.name, role: s.role }))];
    return people.map((p, i) => {
      const r = createRng([...`${p.id}${ymd(d)}`].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 5)).next();
      const status: AttendanceStatus = !isSchoolDay(d) ? "Holiday" : r < 0.9 ? "Present" : r < 0.95 ? "Late" : r < 0.98 ? "Medical Leave" : "Absent";
      return { ...p, status, checkIn: status === "Present" ? `08:${String(5 + (i % 20)).padStart(2, "0")}` : status === "Late" ? `08:${40 + (i % 15)}` : undefined };
    });
  },
};

// ---------------- Assignment service ----------------
export const mockAssignmentService: AssignmentService = {
  async listByTeacher(teacherId) {
    await delay();
    return clone(assignments.filter((a) => a.teacherId === teacherId).sort((a, b) => b.dueDate.localeCompare(a.dueDate)));
  },
  async listByClass(classId) {
    await delay();
    return clone(assignments.filter((a) => a.classId === classId));
  },
  async create(input) {
    await delay(600, 1000);
    const c = classById(input.classId);
    if (!c) throw new ServiceError("VALIDATION", "Select a valid class.");
    const t = teacherById(input.teacherId);
    const a = { ...input, id: uid("asg"), className: c.name, teacherName: t?.name ?? "", totalStudents: studentsInClass(c.id).length, submissionsCount: 0 };
    assignments.unshift(a);
    return clone(a);
  },
  async update(id, patch) {
    await delay(400, 700);
    const a = assignments.find((x) => x.id === id);
    if (!a) notFound("Assignment");
    Object.assign(a, patch, { id });
    return clone(a);
  },
  async remove(id) {
    await delay(400, 700);
    const idx = assignments.findIndex((x) => x.id === id);
    if (idx < 0) notFound("Assignment");
    assignments.splice(idx, 1);
  },
  async getSubmissions(assignmentId) {
    await delay();
    const a = assignments.find((x) => x.id === assignmentId);
    if (!a) notFound("Assignment");
    return clone(studentsInClass(a.classId).map((s) => deriveSubmission(a, s)).sort((x, y) => x.rollNo - y.rollNo));
  },
  async grade(submissionId, { marks, feedback }) {
    await delay(400, 700);
    // Submission ids are `sbm_<assignmentId>_<studentId>`.
    const a = assignments.find((x) => submissionId.startsWith(`sbm_${x.id}_`));
    if (!a) notFound("Assignment");
    const studentId = submissionId.slice(`sbm_${a.id}_`.length);
    const s = getStudentOrThrow(studentId);
    if (marks < 0 || marks > a.maxMarks) throw new ServiceError("VALIDATION", `Marks must be between 0 and ${a.maxMarks}.`);
    const prev = deriveSubmission(a, s);
    const now = new Date().toISOString();
    const sub: Submission = { ...prev, status: "Graded", marks, feedback, grade: gradeFor((marks / a.maxMarks) * 100), history: [...prev.history, { at: now, action: `Graded ${marks}/${a.maxMarks}` }] };
    submissionStore.set(`${a.id}|${s.id}`, sub);
    return clone(sub);
  },
};

// ---------------- Exam service ----------------
/** `${examId}|${studentId}` of students marked absent for an exam. */
const absentMarks = new Set<string>();
const questionBank: QuestionBankItem[] = [
  { id: "qb_1", subject: "Mathematics", chapter: "Squares and Square Roots", type: "Short Answer", difficulty: "Easy", marks: 2, text: "Find the square root of 1764 by prime factorisation.", answer: "42", source: "Teacher" },
  { id: "qb_2", subject: "Mathematics", chapter: "Squares and Square Roots", type: "Long Answer", difficulty: "Medium", marks: 4, text: "Find the least number that must be subtracted from 5607 to make it a perfect square. Also find the square root of the perfect square.", answer: "131; √5476 = 74", source: "Teacher" },
  { id: "qb_3", subject: "Mathematics", chapter: "Linear Equations in One Variable", type: "Numerical", difficulty: "Medium", marks: 3, text: "The sum of three consecutive multiples of 8 is 888. Find the multiples.", answer: "288, 296, 304", source: "Teacher" },
  { id: "qb_4", subject: "Mathematics", chapter: "Comparing Quantities", type: "MCQ", difficulty: "Easy", marks: 1, text: "A shirt marked ₹800 is sold at 15% discount. The selling price is:", options: ["₹680", "₹700", "₹720", "₹650"], answer: "₹680", source: "Assistant draft (reviewed)" },
  { id: "qb_5", subject: "Mathematics", chapter: "Cubes and Cube Roots", type: "Short Answer", difficulty: "Medium", marks: 2, text: "Is 392 a perfect cube? If not, find the smallest number by which it must be multiplied to make it a perfect cube.", answer: "No; multiply by 7", source: "Teacher" },
  { id: "qb_6", subject: "Mathematics", chapter: "Mensuration", type: "Long Answer", difficulty: "Hard", marks: 5, text: "A closed cylindrical tank of radius 7 m and height 3 m is made from a sheet of metal. How much metal is required?", answer: "440 m²", source: "Teacher" },
  { id: "qb_7", subject: "Mathematics", chapter: "Algebraic Expressions and Identities", type: "MCQ", difficulty: "Medium", marks: 1, text: "(a − b)² equals:", options: ["a² − b²", "a² − 2ab + b²", "a² + 2ab + b²", "a² + b²"], answer: "a² − 2ab + b²", source: "Assistant draft (reviewed)" },
  { id: "qb_8", subject: "Science", chapter: "Force and Pressure", type: "Short Answer", difficulty: "Easy", marks: 2, text: "Why are the straps of school bags made wide?", answer: "To increase area and reduce pressure on shoulders", source: "Teacher" },
];
const mockHistory = new Map<string, MockTestResult[]>([[DEMO_IDS.student, [
  { id: "mr_1", testId: "mt_old1", subject: "Mathematics", score: 16, total: 20, percentage: 80, timeTakenSecs: 1320, answers: [], topicBreakdown: [{ topic: "Squares and Square Roots", correct: 6, total: 7 }, { topic: "Comparing Quantities", correct: 5, total: 7 }, { topic: "Mensuration", correct: 5, total: 6 }], weakTopics: ["Comparing Quantities"], completedAt: iso(subDays(TODAY, 6)) },
  { id: "mr_2", testId: "mt_old2", subject: "Science", score: 7, total: 10, percentage: 70, timeTakenSecs: 690, answers: [], topicBreakdown: [{ topic: "Sound", correct: 2, total: 2 }, { topic: "Friction", correct: 2, total: 3 }, { topic: "Force and Pressure", correct: 3, total: 5 }], weakTopics: ["Force and Pressure"], completedAt: iso(subDays(TODAY, 12)) },
  { id: "mr_3", testId: "mt_old3", subject: "English", score: 9, total: 10, percentage: 90, timeTakenSecs: 540, answers: [], topicBreakdown: [{ topic: "Grammar: Reported Speech", correct: 3, total: 3 }, { topic: "Vocabulary", correct: 2, total: 2 }, { topic: "Grammar: Tenses", correct: 4, total: 5 }], weakTopics: [], completedAt: iso(subDays(TODAY, 20)) },
]]]);
const publishedOrCompleted = (e: Exam) => e.status === "Completed" || e.status === "Results Published";

export const mockExamService: ExamService = {
  async list(filter) {
    await delay();
    let list = exams;
    if (filter?.classId) list = list.filter((e) => e.classId === filter.classId);
    if (filter?.classIds) list = list.filter((e) => filter.classIds!.includes(e.classId));
    return clone(list);
  },
  async create(input) {
    await delay(500, 900);
    const e = { ...input, id: uid("exm") };
    exams.unshift(e);
    return clone(e);
  },
  async update(id, patch) {
    await delay(400, 700);
    const e = exams.find((x) => x.id === id);
    if (!e) notFound("Exam");
    Object.assign(e, patch, { id });
    return clone(e);
  },
  async remove(id) {
    await delay(400, 700);
    const idx = exams.findIndex((x) => x.id === id);
    if (idx < 0) notFound("Exam");
    exams.splice(idx, 1);
  },
  async getMarks(examId) {
    await delay();
    const e = exams.find((x) => x.id === examId);
    if (!e) notFound("Exam");
    return studentsInClass(e.classId).map<MarkEntry>((s) => {
      const absent = absentMarks.has(`${e.id}|${s.id}`);
      return { studentId: s.id, studentName: s.name, rollNo: s.rollNo, marks: absent ? null : markFor(e, s.id), absent };
    });
  },
  async saveMarks(examId, entries) {
    await delay(600, 1000);
    const e = exams.find((x) => x.id === examId);
    if (!e) notFound("Exam");
    for (const m of entries) {
      if (m.marks !== null && (m.marks < 0 || m.marks > e.maxMarks)) throw new ServiceError("VALIDATION", `${m.studentName}: marks must be between 0 and ${e.maxMarks}.`);
      const key = `${e.id}|${m.studentId}`;
      markOverrides.set(key, m.absent ? 0 : m.marks);
      if (m.absent) absentMarks.add(key);
      else absentMarks.delete(key);
    }
    if (e.status === "Scheduled" || e.status === "Ongoing") e.status = "Completed";
  },
  async publish(examIds) {
    await delay(700, 1100);
    let n = 0;
    for (const id of examIds) {
      const e = exams.find((x) => x.id === id);
      if (e && publishedOrCompleted(e)) { e.status = "Results Published"; n++; }
    }
    return n;
  },
  async getQuestionBank(subject) {
    await delay();
    return clone(subject ? questionBank.filter((q) => q.subject === subject) : questionBank);
  },
  async addQuestion(q) {
    await delay(300, 600);
    const item = { ...q, id: uid("qb") };
    questionBank.unshift(item);
    return clone(item);
  },
  async removeQuestion(id) {
    await delay(300, 500);
    const idx = questionBank.findIndex((q) => q.id === id);
    if (idx >= 0) questionBank.splice(idx, 1);
  },
  async generateMockTest(config) {
    await delay(1200, 2000);
    const questions = questionsFor(config.subject, config.questionCount, config.difficulty, config.chapters);
    if (!questions.length) throw new ServiceError("VALIDATION", "No questions are available for this selection yet.");
    return { id: uid("mt"), config, questions, createdAt: new Date().toISOString() };
  },
  async submitMockTest(studentId, test, answers, timeTakenSecs) {
    await delay(800, 1300);
    const topics = new Map<string, { correct: number; total: number }>();
    let score = 0;
    test.questions.forEach((q, i) => {
      const t = topics.get(q.topic) ?? { correct: 0, total: 0 };
      t.total++;
      if (answers[i] === q.correctIndex) { t.correct++; score++; }
      topics.set(q.topic, t);
    });
    const topicBreakdown = [...topics].map(([topic, v]) => ({ topic, ...v }));
    const result: MockTestResult = {
      id: uid("mr"), testId: test.id, subject: test.config.subject, score, total: test.questions.length,
      percentage: Math.round((score / test.questions.length) * 100), timeTakenSecs, answers, topicBreakdown,
      weakTopics: topicBreakdown.filter((t) => t.correct / t.total < 0.6).map((t) => t.topic), completedAt: new Date().toISOString(),
    };
    mockHistory.set(studentId, [result, ...(mockHistory.get(studentId) ?? [])]);
    return clone(result);
  },
  async getMockHistory(studentId) {
    await delay();
    return clone(mockHistory.get(studentId) ?? []);
  },
  getMockQuestionsFor(subject) {
    return questionsFor(subject, 5, "Medium", []);
  },
  async getMockCatalog() {
    await delay(150, 300);
    return bankSubjects.map((subject) => ({ subject, topics: bankTopics(subject) }));
  },
};
