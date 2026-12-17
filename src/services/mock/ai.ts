/**
 * MOCK AI SERVICE — DEVELOPMENT ONLY.
 * Produces role-aware, templated answers from the user's own sample data and streams them
 * token by token. Phase 2 replaces this with a backend endpoint that calls an LLM with
 * retrieval over school documents. API keys must stay on the server.
 *
 * Guardrails modelled here (and required server-side later):
 *  - Answers use only data the signed-in user is allowed to see (tenant + role + relationship scope).
 *  - Questions about other students are refused.
 *  - Predictions are labelled as estimates; no automated decisions about a child.
 *  - Teacher-facing generated content is a draft that requires human review.
 */
import { formatINR } from "@/lib/format";
import { uid } from "@/lib/utils";
import { portalForRole } from "@/constants/roles";
import type { AIConversation, AIMessage, AISource, Portal, SessionUser } from "@/types";
import type { AIInsight, AIService, AIToolKind } from "../contracts";
import { clone, delay } from "./helpers";
import { invoices, studentById, students, teachers } from "./data/db";
import { mockAttendanceService, mockStudentService, mockTeacherService } from "./academic";
import { mockAdminService, mockFeeService, mockFinanceService } from "./admin";

const store = new Map<string, AIConversation[]>();
const convsFor = (u: SessionUser) => {
  let list = store.get(u.id);
  if (!list) { list = []; store.set(u.id, list); }
  return list;
};

const PROMPTS: Record<Portal, string[]> = {
  student: ["Explain Pythagoras theorem with an example", "Make a 5-day revision plan for Unit Test 3", "Give me 5 practice questions on square roots", "Summarise the chapter 'Friction'", "What are my weakest topics?"],
  parent: ["How is Aarav doing this term?", "Explain Aarav's attendance this month", "What fees are pending and when are they due?", "What is on the school calendar next week?", "How can I help Aarav prepare for Unit Test 3?"],
  teacher: ["Create a 40-minute lesson plan on Linear Equations", "Generate 10 MCQs on Squares and Square Roots", "Which students in 9-A need remedial support?", "Draft a parent meeting summary for a student scoring below 50%", "Suggest a classroom activity for Mensuration"],
  admin: ["Summarise today's attendance", "What is our fee collection status?", "Show the revenue trend and forecast", "Which grades are underperforming?", "Give me an operational summary for this week"],
  platform: [],
  driver: [],
};

const SOURCES: Record<string, AISource> = {
  fees: { title: "Fee Policy 2026-27", type: "Policy", reference: "Section 4 – Due dates and late fees" },
  exams: { title: "Examination Circular – Unit Test 3", type: "School document", reference: "Circular EC/2026/14" },
  calendar: { title: "Academic Calendar 2026-27", type: "School document", reference: "December–January" },
  attendance: { title: "Attendance Records", type: "Record", reference: "Student attendance register" },
  syllabus: { title: "CBSE Syllabus – Grade 8 Mathematics", type: "Syllabus", reference: "NCERT Chapters 1–13" },
  textbook: { title: "NCERT Science – Grade 8", type: "Textbook", reference: "Chapter 12: Friction" },
  results: { title: "Assessment Records", type: "Record", reference: "Unit Tests and Mid-Term 2026-27" },
  finance: { title: "Finance Ledger", type: "Record", reference: "Income & expense ledger, last 12 months" },
};

function allowedStudentIds(u: SessionUser): string[] {
  const portal = portalForRole(u.role);
  if (portal === "student") return u.profileId ? [u.profileId] : [];
  if (portal === "parent") return u.childIds ?? [];
  if (portal === "teacher") {
    const t = teachers.find((x) => x.id === u.profileId);
    return students.filter((s) => t?.classIds.includes(s.classId)).map((s) => s.id);
  }
  return students.map((s) => s.id); // admin roles: school-wide (subject to RBAC on the server)
}

/** Detects a question about a named student the user is not allowed to see. */
function privacyViolation(u: SessionUser, message: string) {
  const lower = message.toLowerCase();
  const allowed = new Set(allowedStudentIds(u));
  const mentioned = students.find((s) => s.name.length > 6 && lower.includes(s.name.toLowerCase()));
  return mentioned && !allowed.has(mentioned.id) ? mentioned : null;
}

const has = (m: string, ...words: string[]) => words.some((w) => m.includes(w));

async function answer(u: SessionUser, message: string, context?: { subject?: string; grade?: string; childId?: string; mode?: string }): Promise<{ text: string; sources?: AISource[]; requiresReview?: boolean }> {
  const m = message.toLowerCase();
  const portal = portalForRole(u.role);
  const violation = privacyViolation(u, message);
  if (violation) {
    return { text: `I can't share information about **${violation.name}**. I can only discuss records you are authorised to see${portal === "parent" ? " — your linked children" : portal === "teacher" ? " — students in your classes" : ""}.\n\nIf you believe you need this access, please contact the school administration.` };
  }

  if (portal === "parent") {
    const childId = context?.childId ?? u.childIds?.[0];
    const child = childId ? studentById(childId) : undefined;
    if (!child) return { text: "I couldn't find a linked child on your account. Please contact the school office." };
    const first = child.name.split(" ")[0];
    if (has(m, "fee", "pay", "due", "invoice")) {
      const inv = invoices.filter((i) => i.studentId === child.id && i.status !== "Paid");
      const total = inv.reduce((a, i) => a + i.amount - i.discount - i.paid, 0);
      return { sources: [SOURCES.fees!], text: inv.length ? `**Fee summary for ${child.name}**\n\n${inv.map((i) => `- ${i.term}: **${formatINR(i.amount - i.discount - i.paid)}** outstanding (${i.status}), due ${new Date(i.dueDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`).join("\n")}\n\n**Total outstanding:** ${formatINR(total)}\n\nYou can pay securely from **Fees → Pay now**. A late fee of ₹50 per day applies 7 days after the due date, as per the Fee Policy.` : `All fees for ${child.name} are paid. 🎉 You can download receipts from the Fees page.` };
    }
    if (has(m, "attendance", "absent", "late", "present")) {
      const a = await mockStudentService.getAttendance(child.id);
      return { sources: [SOURCES.attendance!], text: `**${first}'s attendance**\n\n- Overall: **${a.summary.percentage}%** (school minimum is 75%)\n- Present: ${a.summary.present} days · Absent: ${a.summary.absent} · Late: ${a.summary.late} · Medical leave: ${a.summary.medicalLeave}\n- Recent months: ${a.summary.monthly.slice(-3).map((x) => `${x.month} ${x.percentage}%`).join(", ")}\n\n${a.summary.late > 3 ? `${first} has been late ${a.summary.late} times; most late arrivals are on Mondays. An earlier bus stop pickup may help.` : `${first}'s attendance is consistent. Keep it up!`}` };
    }
    if (has(m, "calendar", "event", "next week", "schedule", "holiday")) {
      const d = await mockStudentService.getDashboard(child.id);
      return { sources: [SOURCES.calendar!, SOURCES.exams!], text: `**Coming up for ${first}**\n\n${d.events.map((e) => `- **${e.title}** — ${new Date(e.date).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}${e.time ? `, ${e.time}` : ""}`).join("\n")}\n${d.upcomingExams.slice(0, 3).map((e) => `- **${e.name}: ${e.subject}** — ${new Date(e.date).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}`).join("\n")}` };
    }
    const p = await mockStudentService.getPerformance(child.id);
    const sorted = [...p.subjects].sort((a, b) => b.marks / b.maxMarks - a.marks / a.maxMarks);
    return { sources: [SOURCES.results!], text: `**${first}'s progress this term**\n\n- Overall average: **${p.overall}%** (class average ${p.classAverage}%) — rank ${p.rank} of ${p.classSize}\n- Strongest: ${sorted.slice(0, 2).map((s) => `${s.subject} (${s.grade})`).join(", ")}\n- Needs attention: ${sorted.slice(-2).map((s) => `${s.subject} (${s.grade})`).join(", ")}\n\n**Estimated next-test range:** ${p.prediction.expectedRange[0]}–${p.prediction.expectedRange[1]}% (confidence ${Math.round(p.prediction.confidence * 100)}%). This is an estimate based on recent trends, not a guaranteed outcome.\n\n**How you can help:** 20 minutes of daily practice in ${sorted[sorted.length - 1]?.subject}, and a quick review of the week's notes every Sunday.` };
  }

  if (portal === "student") {
    if (has(m, "weak", "improve", "weakest")) {
      const p = await mockStudentService.getPerformance(u.profileId!);
      const weak = [...p.subjects].sort((a, b) => a.marks / a.maxMarks - b.marks / b.maxMarks).slice(0, 2);
      return { sources: [SOURCES.results!], text: `Based on your Mid-Term and Unit Test scores, focus on:\n\n${weak.map((w, i) => `${i + 1}. **${w.subject}** — ${Math.round((w.marks / w.maxMarks) * 100)}% (class average ${Math.round(w.classAverage)}%)`).join("\n")}\n\nI suggest a 15-question **adaptive mock test** for each subject this week. Your teacher's remark: _"${weak[0]?.teacherRemark}"_` };
    }
    if (has(m, "revision plan", "study plan", "plan")) {
      return { sources: [SOURCES.exams!], text: `**5-day revision plan for Unit Test 3**\n\n| Day | Focus | Time |\n|---|---|---|\n| Day 1 | Mathematics – Squares & Square Roots (Ex 6.3, 6.4) | 45 min |\n| Day 2 | Science – Force and Pressure + Friction notes | 40 min |\n| Day 3 | Mathematics – Cubes & Comparing Quantities | 45 min |\n| Day 4 | English grammar – Reported Speech worksheet | 30 min |\n| Day 5 | Full mock tests (Maths + Science), review mistakes | 60 min |\n\n**Tips**\n- Use 25-minute focus blocks with 5-minute breaks.\n- Write down every mistake in an error log and revisit it on Day 5.\n- Sleep 8–9 hours the night before the test.` };
    }
    if (has(m, "practice question", "questions on", "practice")) {
      return { sources: [SOURCES.syllabus!], text: `**Practice: Square Roots**\n\n1. Find √2025 by prime factorisation.\n2. Find the smallest number by which 1008 must be multiplied to get a perfect square.\n3. Find √(0.0144).\n4. The area of a square field is 5184 m². Find its perimeter.\n5. Find the least number to subtract from 6412 to get a perfect square.\n\n_Try them first — ask me for hints or answers when you're ready._` };
    }
    if (has(m, "friction", "summar")) {
      return { sources: [SOURCES.textbook!], text: `**Summary: Friction (Science, Chapter 12)**\n\n- **Friction** opposes relative motion between two surfaces in contact.\n- It is caused by **interlocking irregularities** on surfaces.\n- **Types:** static > sliding > rolling friction. Friction exerted by fluids is called **drag**.\n- **Increasing friction:** treaded tyres, grip on shoes, chalk powder for gymnasts.\n- **Reducing friction:** lubricants, ball bearings, polishing, streamlined shapes.\n- Friction is a **necessary evil** — it lets us walk and write, but causes wear and heat.\n\n**Remember:** Rolling friction is the smallest, which is why wheels are so useful.` };
    }
    if (has(m, "pythagoras", "theorem")) {
      return { sources: [SOURCES.syllabus!], text: `**Pythagoras' theorem**\n\nIn a right-angled triangle, the square of the hypotenuse equals the sum of the squares of the other two sides:\n\n\`a² + b² = c²\`\n\n**Example:** A ladder leans against a wall. Its foot is 6 m from the wall and it reaches 8 m up the wall. How long is the ladder?\n\n- a = 6, b = 8\n- c² = 6² + 8² = 36 + 64 = 100\n- c = √100 = **10 m**\n\n**Quick check:** Pythagorean triplets like (3, 4, 5), (5, 12, 13) and (8, 15, 17) always form right triangles.\n\nWant 5 practice problems on this?` };
    }
    const subject = context?.subject && context.subject !== "Any" ? context.subject : "this topic";
    return { text: `Great question! Here's how I'd think about **${message.replace(/\?$/, "")}** in ${subject}:\n\n1. **Start with the definition** — write it in your own words.\n2. **Look at a solved example** from your NCERT textbook and note each step.\n3. **Try one similar problem** without looking, then compare.\n4. **Explain it to someone else** — teaching is the fastest way to learn.\n\nTell me which part feels confusing and I'll explain it step by step${context?.grade ? ` for ${context.grade}` : ""}.` };
  }

  if (portal === "teacher") {
    if (has(m, "weak", "remedial", "need support", "struggling")) {
      const weak = await mockTeacherService.getWeakStudents(u.profileId!);
      const byClass = new Map<string, typeof weak>();
      weak.forEach((w) => byClass.set(w.className, [...(byClass.get(w.className) ?? []), w]));
      return { requiresReview: true, sources: [SOURCES.results!], text: `**Students who may need support** (estimates from recent assessments)\n\n${[...byClass].map(([c, list]) => `**${c}** — ${list.length} student${list.length > 1 ? "s" : ""}\n${list.slice(0, 4).map((w) => `- ${w.student.name}: avg ${w.average}%, attendance ${w.attendancePct}% — ${w.reasons[0]}`).join("\n")}`).join("\n\n") || "No students are currently below the 55% threshold. 🎉"}\n\n**Suggested next steps**\n- A 30-minute remedial session on the weakest chapter\n- A short adaptive practice test assigned to this group\n- Parent meetings for students rated High risk\n\n_These are pre-written demo suggestions, not output from an AI model. Review them before taking action; no action has been taken automatically._` };
    }
    if (has(m, "lesson plan", "lesson")) return { requiresReview: true, sources: [SOURCES.syllabus!], text: await mockAiService.generate("lesson-plan", { topic: "Linear Equations in One Variable", grade: "8", duration: 40 }) };
    if (has(m, "mcq", "question")) return { requiresReview: true, sources: [SOURCES.syllabus!], text: await mockAiService.generate("mcq", { topic: "Squares and Square Roots", count: 10 }) };
    if (has(m, "parent", "meeting")) return { requiresReview: true, text: await mockAiService.generate("parent-summary", { student: "the student", subject: "Mathematics" }) };
    return { requiresReview: true, text: `**Classroom activity idea: "Measure the Campus" (Mensuration)**\n\n- **Groups of 4** measure a real object (notice board, flower bed, water tank).\n- Each group calculates **perimeter, area, and (for tanks) volume**.\n- Groups present their method in 2 minutes; the class checks the calculations.\n\n**Learning outcome:** apply formulas to real objects and estimate with appropriate units.\n**Differentiation:** give the cylinder task to advanced learners; rectangles to those needing support.\n\n_Draft — please review and adapt before using in class._` };
  }

  // Admin
  if (has(m, "attendance")) {
    const a = await mockAttendanceService.getSchoolOverview();
    const low = [...a.byGrade].sort((x, y) => x.percentage - y.percentage).slice(0, 3);
    return { sources: [SOURCES.attendance!], text: `**Attendance today:** ${a.today.percentage}% (${a.today.present} present, ${a.today.late} late, ${a.today.absent} absent of ${a.today.total})\n\n- Weekly average: **${a.weeklyAverage}%**\n- Lowest grades this term: ${low.map((g) => `${g.grade} (${g.percentage}%)`).join(", ")}\n- Students below 80%: **${a.lowAttendance.length}** — consider counsellor follow-up.` };
  }
  if (has(m, "fee", "collection", "defaulter")) {
    const f = await mockFeeService.summary();
    return { sources: [SOURCES.fees!, SOURCES.finance!], text: `**Fee collection status**\n\n- Collected this year: **${formatINR(f.collected)}** (${f.collectionRate}% of billed)\n- Pending (not yet due): ${formatINR(f.pending)}\n- **Overdue: ${formatINR(f.overdue)}**\n- Top payment method: UPI (${Math.round((f.methods[0]!.amount / f.collected) * 100)}%)\n\n**Recommendation:** send automated reminders to overdue families and offer instalment plans to the top 20 overdue accounts. _Requires approval before sending._` };
  }
  if (has(m, "revenue", "forecast", "finance", "profit")) {
    const fin = await mockFinanceService.summary();
    return { sources: [SOURCES.finance!], text: `**12-month financial summary**\n\n- Revenue: **${formatINR(fin.revenue)}** · Expenses: **${formatINR(fin.expenses)}** · Net: **${formatINR(fin.net)}**\n- Last month revenue change: ${fin.revenueChange > 0 ? "+" : ""}${fin.revenueChange}%\n- Largest expense: ${fin.expenseBreakdown[0]?.category} (${formatINR(fin.expenseBreakdown[0]?.amount ?? 0)})\n\n**Forecast (estimate):** ${fin.forecast.map((f) => `${f.month}: ${formatINR(f.projected)}`).join(" · ")}\n\n_Forecasts are statistical estimates with a ±10% likely range, not guaranteed figures._` };
  }
  const o = await mockAdminService.overview();
  const weak = [...o.classPerformance].sort((a, b) => a.average - b.average).slice(0, 3);
  return { sources: [SOURCES.results!, SOURCES.finance!], text: `**Operational summary**\n\n- **${o.totals.students}** active students, **${o.totals.teachers}** teachers, **${o.totals.staff}** staff across ${o.totals.classes} sections\n- Attendance today: **${o.attendanceToday}%**\n- Fees collected this month: **${formatINR(o.fees.collectedThisMonth)}**; overdue: ${formatINR(o.fees.overdue)}\n- Lowest-performing grades: ${weak.map((w) => `${w.grade} (${w.average}%)`).join(", ")}\n\n**Insights**\n${o.insights.map((i) => `- ${i.title}${i.metric ? ` (${i.metric})` : ""}`).join("\n")}` };
}

async function stream(text: string, onToken?: (p: string) => void, signal?: AbortSignal) {
  if (!onToken) return text;
  const parts = text.split(/(\s+)/);
  let acc = "";
  for (const p of parts) {
    if (signal?.aborted) break;
    acc += p;
    onToken(acc);
    if (p.trim()) await new Promise((r) => setTimeout(r, 14 + Math.random() * 22));
  }
  return acc;
}

export const mockAiService: AIService = {
  async chat(req, onToken, signal) {
    await delay(500, 900);
    const { text, sources, requiresReview } = await answer(req.user, req.message, req.context);
    const finalText = await stream(text, onToken, signal);
    const list = convsFor(req.user);
    let conv = req.conversationId ? list.find((c) => c.id === req.conversationId) : undefined;
    const now = new Date().toISOString();
    if (!conv) {
      conv = { id: uid("aic"), title: req.message.slice(0, 60), updatedAt: now, messages: [] };
      list.unshift(conv);
    }
    const userMsg: AIMessage = { id: uid("aim"), role: "user", content: req.message, createdAt: now, attachments: req.attachments };
    const reply: AIMessage = { id: uid("aim"), role: "assistant", content: finalText, createdAt: new Date().toISOString(), sources, requiresReview };
    conv.messages.push(userMsg, reply);
    conv.updatedAt = reply.createdAt;
    return { conversationId: conv.id, message: clone(reply) };
  },
  async listConversations(user) {
    await delay(150, 300);
    return clone(convsFor(user));
  },
  async deleteConversation(user, id) {
    await delay(150, 300);
    const list = convsFor(user);
    const idx = list.findIndex((c) => c.id === id);
    if (idx >= 0) list.splice(idx, 1);
  },
  async sendFeedback() {
    await delay(150, 300);
  },
  suggestedPrompts(portal) {
    return PROMPTS[portal];
  },
  async generate(tool: AIToolKind, input, onToken) {
    await delay(700, 1200);
    const topic = String(input.topic ?? "the topic");
    const grade = String(input.grade ?? "8");
    const count = Number(input.count ?? 10);
    let text = "";
    switch (tool) {
      case "lesson-plan":
        text = `# Lesson plan: ${topic}\n**Grade ${grade} · ${input.duration ?? 40} minutes**\n\n## Learning objectives\n- Define and identify key ideas in ${topic}\n- Solve standard textbook problems step by step\n- Apply the concept to a real-life situation\n\n## Materials\nWhiteboard, NCERT textbook, worksheet (auto-generated), mini whiteboards\n\n## Lesson flow\n| Time | Activity | Method |\n|---|---|---|\n| 0–5 min | Warm-up: 3 quick recall questions | Think–pair–share |\n| 5–15 min | Concept introduction with 2 worked examples | Direct instruction |\n| 15–28 min | Guided practice in pairs (Ex. 2.2, Q1–Q6) | Collaborative |\n| 28–36 min | Real-life application task | Group work |\n| 36–40 min | Exit ticket: 2 questions | Individual |\n\n## Differentiation\n- **Support:** step-by-step scaffolded worksheet\n- **Stretch:** word problems with two unknowns\n\n## Assessment\nExit ticket + observation checklist. Students scoring below 50% join Thursday's remedial group.\n\n## Homework\nExercise 2.2 Q7–Q12`;
        break;
      case "mcq":
      case "question-paper":
        text = `# ${tool === "mcq" ? `${count} MCQs` : "Question paper"}: ${topic}\n\n${Array.from({ length: Math.min(count, 12) }, (_, i) => `**Q${i + 1}.** ${[`Which of the following is a perfect square?`, `The square root of 1296 is:`, `How many digits will the square root of 7056 have?`, `The smallest number to multiply 1008 by to get a perfect square is:`, `Which number ends in 6 when squared?`, `√0.0049 equals:`, `The number of non-square numbers between 12² and 13² is:`, `Which is a Pythagorean triplet?`, `If x² = 625, then x is:`, `The unit digit of 1369's square root is:`, `Find the square of 99 using identities:`, `Which of these cannot be a perfect square?`][i % 12]}\n   (a) ${["1057", "36", "1", "7", "14", "0.7", "24", "(3, 4, 6)", "25", "3", "9801", "1057"][i % 12]}  (b) ${["2304", "34", "2", "2", "19", "0.07", "25", "(6, 8, 10)", "±25", "7", "9881", "1024"][i % 12]}  (c) ${["7928", "38", "3", "3", "24", "0.007", "26", "(5, 6, 7)", "-25", "3 or 7", "9701", "1296"][i % 12]}  (d) ${["8058", "46", "4", "6", "33", "7", "12", "(2, 3, 4)", "None", "9", "9901", "2025"][i % 12]}\n   ✅ Answer: (${["b", "a", "b", "a", "a", "b", "a", "b", "b", "c", "a", "a"][i % 12]})`).join("\n\n")}\n\n_AI draft. Review each question and answer before adding it to the question bank or publishing._`;
        break;
      case "worksheet":
        text = `# Worksheet: ${topic} (Grade ${grade})\n\n**Section A – Warm-up (1 mark each)**\n1. Define the key term in your own words.\n2. Give one real-life example.\n3. Fill in the blank: ________.\n\n**Section B – Practice (2 marks each)**\n4. Solve the textbook-style problem.\n5. Find the missing value and show your steps.\n6. Error spotting: find and correct the mistake.\n\n**Section C – Challenge (4 marks)**\n7. A word problem combining two ideas from the chapter.\n\n_Draft for teacher review._`;
        break;
      case "weak-summary":
      case "remedial":
        text = `# Remedial plan: ${topic}\n\n**Who:** students averaging below 55% in the last 3 assessments\n\n**Week 1:** diagnose gaps with a 10-question check; regroup by error type\n**Week 2:** two 30-minute small-group sessions with worked examples\n**Week 3:** adaptive practice test; compare with baseline\n\n**Success measure (estimate):** +8 to +12 points on the next unit test for regular participants.\n\n_Suggestions only. The teacher decides which students join; nothing is assigned automatically._`;
        break;
      case "parent-summary":
        text = `# Parent meeting summary – draft\n\n**Student:** ${input.student ?? "[student]"} · **Subject:** ${input.subject ?? "[subject]"}\n\n**Strengths**\n- Participates actively and asks good questions\n- Homework is submitted on time\n\n**Areas to improve**\n- Accuracy in multi-step problems (recent scores below class average)\n- Revising regularly between tests\n\n**Agreed plan**\n1. 20 minutes of practice at home, 5 days a week\n2. Join Thursday remedial sessions for 3 weeks\n3. Follow-up check-in after Unit Test 3\n\n_Draft generated from assessment records. Please edit before sharing with the parent._`;
        break;
    }
    return stream(text, onToken);
  },
  async insights(portal) {
    await delay();
    const base: Record<Portal, AIInsight[]> = {
      student: [
        { id: "si1", severity: "positive", title: "Mathematics is trending up", detail: "Your last three scores improved by 6 points on average.", metric: "+6" },
        { id: "si2", severity: "warning", title: "Science: Force and Pressure", detail: "You got 3 of 5 questions wrong in this topic in your last mock test.", action: { label: "Practise now", to: "/student/mock-tests" } },
      ],
      parent: [{ id: "pi1", severity: "info", title: "Weekly summary ready", detail: "Aarav attended 5 of 6 days, submitted 2 assignments and scored 80% in a Mathematics mock test." }],
      teacher: [{ id: "ti1", severity: "warning", title: "6 students in 9-A below 50%", detail: "Linear Equations is the most common weak chapter.", action: { label: "View students", to: "/teacher/performance" } }],
      admin: (await mockAdminService.overview()).insights,
      // The AI assistant is not offered in the platform and driver portals in Phase 2.
      platform: [],
      driver: [],
    };
    return base[portal];
  },
};

