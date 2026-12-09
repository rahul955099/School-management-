import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { BookOpen, Bus, CalendarCheck, ClipboardList, FileDown, FileSpreadsheet, FileText, GraduationCap, IndianRupee, Landmark, ReceiptText, Search, UserRoundCheck, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/common/page-header";
import { BarCompare, LineTrend } from "@/components/charts";
import { useCan } from "@/hooks";
import { services } from "@/services";
import { exportToCsv, exportToExcel, exportToPdf, type ExportColumn } from "@/lib/export";
import { formatDate, formatDateTime, formatINRCompact } from "@/lib/format";
import { differenceInCalendarDays } from "date-fns";

type Row = (string | number)[];
type Built = { headers: string[]; rows: Row[]; subtitle?: string };
type Format = "csv" | "xlsx" | "pdf";
interface ReportDef {
  id: string;
  name: string;
  description: string;
  group: "Students" | "Academics" | "Finance" | "Operations";
  icon: LucideIcon;
  perm: string;
  byGrade?: boolean;
  build: (grade: number | null) => Promise<Built>;
}

const gradeOk = (g: number, sel: number | null) => sel === null || g === sel;
const pct = (n: number) => `${n.toFixed(1)}%`;

const REPORTS: ReportDef[] = [
  { id: "students", name: "Student master list", description: "All active students with class, roll number, guardian and contact.", group: "Students", icon: Users, perm: "students.view", byGrade: true,
    build: async (g) => { const s = (await services.students.list()).filter((x) => x.status === "Active" && gradeOk(x.grade, g)).sort((a, b) => a.grade - b.grade || a.section.localeCompare(b.section) || a.rollNo - b.rollNo);
      return { headers: ["Admission no", "Name", "Class", "Roll", "Gender", "DOB", "Guardian", "Guardian mobile", "House"], rows: s.map((x) => [x.admissionNo, x.name, `${x.grade}-${x.section}`, x.rollNo, x.gender, formatDate(x.dob), x.guardians[0]?.name ?? "", x.guardians[0]?.phone ?? "", x.house]) }; } },
  { id: "low-attendance", name: "Low attendance (below 75%)", description: "Students below the minimum attendance requirement — for follow-up with parents.", group: "Students", icon: CalendarCheck, perm: "attendance.view", byGrade: true,
    build: async (g) => { const s = (await services.students.list()).filter((x) => x.status === "Active" && x.attendancePct < 75 && gradeOk(x.grade, g)).sort((a, b) => a.attendancePct - b.attendancePct);
      return { headers: ["Admission no", "Name", "Class", "Attendance", "Guardian mobile"], rows: s.map((x) => [x.admissionNo, x.name, `${x.grade}-${x.section}`, pct(x.attendancePct), x.guardians[0]?.phone ?? ""]), subtitle: "Threshold 75%" }; } },
  { id: "performance", name: "Academic performance", description: "Student GPA and attendance, ranked within class.", group: "Academics", icon: GraduationCap, perm: "students.view", byGrade: true,
    build: async (g) => { const s = (await services.students.list()).filter((x) => x.status === "Active" && gradeOk(x.grade, g)).sort((a, b) => a.grade - b.grade || a.section.localeCompare(b.section) || b.gpa - a.gpa);
      return { headers: ["Class", "Name", "Admission no", "GPA", "Attendance"], rows: s.map((x) => [`${x.grade}-${x.section}`, x.name, x.admissionNo, Number(x.gpa.toFixed(2)), pct(x.attendancePct)]) }; } },
  { id: "exams", name: "Examination schedule & status", description: "Every exam with class, date, marks and publication status.", group: "Academics", icon: ClipboardList, perm: "exams.manage", byGrade: true,
    build: async (g) => { const e = (await services.exams.list()).filter((x) => gradeOk(Number(x.className.split("-")[0]), g)).sort((a, b) => a.date.localeCompare(b.date));
      return { headers: ["Exam", "Type", "Subject", "Class", "Date", "Time", "Max marks", "Pass marks", "Room", "Status"], rows: e.map((x) => [x.name, x.type, x.subject, x.className, formatDate(x.date), x.startTime, x.maxMarks, x.passingMarks, x.room, x.status]) }; } },
  { id: "defaulters", name: "Fee defaulters", description: "Overdue invoices with outstanding balance and days overdue.", group: "Finance", icon: ReceiptText, perm: "fees.view", byGrade: true,
    build: async (g) => { const inv = (await services.fees.listInvoices()).filter((i) => i.status === "Overdue" && gradeOk(Number(i.className.split("-")[0]), g)).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
      return { headers: ["Invoice", "Student", "Class", "Term", "Due date", "Days overdue", "Balance (₹)"], rows: inv.map((i) => [i.invoiceNo, i.studentName, i.className, i.term, formatDate(i.dueDate), differenceInCalendarDays(new Date(), new Date(i.dueDate)), i.amount - i.discount - i.paid]) }; } },
  { id: "collection", name: "Fee collection by grade", description: "Collected vs pending fees for each grade.", group: "Finance", icon: IndianRupee, perm: "fees.view",
    build: async () => { const s = await services.fees.summary();
      return { headers: ["Grade", "Collected (₹)", "Pending (₹)", "Collection rate"], rows: s.byGrade.map((r) => [r.grade, r.collected, r.pending, pct((r.collected / Math.max(1, r.collected + r.pending)) * 100)]), subtitle: `Overall collection rate ${s.collectionRate}%` }; } },
  { id: "ledger", name: "Income & expense statement", description: "Monthly income, expenses and surplus for the last 12 months.", group: "Finance", icon: Landmark, perm: "finance.view",
    build: async () => { const s = await services.finance.summary();
      return { headers: ["Month", "Income (₹)", "Expenses (₹)", "Surplus (₹)"], rows: [...s.monthly.map((m) => [m.month, m.income, m.expenses, m.profit] as Row), ["Total", s.revenue, s.expenses, s.net]] }; } },
  { id: "staff", name: "Teaching staff directory", description: "Teachers with department, subjects, qualification and experience.", group: "Operations", icon: UserRoundCheck, perm: "staff.view",
    build: async () => { const t = (await services.teachers.list()).sort((a, b) => a.department.localeCompare(b.department) || a.name.localeCompare(b.name));
      return { headers: ["Employee ID", "Name", "Designation", "Department", "Subjects", "Qualification", "Experience (yrs)", "Joined", "Status"], rows: t.map((x) => [x.employeeId, x.name, x.designation, x.department, x.subjects.join(", "), x.qualification, x.experienceYears, formatDate(x.joiningDate), x.status]) }; } },
  { id: "leave", name: "Staff leave register", description: "All leave applications with type, dates and decision.", group: "Operations", icon: CalendarCheck, perm: "staff.view",
    build: async () => { const l = (await services.admin.collections.leaves.list()).sort((a, b) => b.from.localeCompare(a.from));
      return { headers: ["Staff", "Type", "From", "To", "Days", "Reason", "Status", "Applied"], rows: l.map((x) => [x.staffName, x.type, formatDate(x.from), formatDate(x.to), x.days, x.reason, x.status, formatDate(x.appliedOn)]) }; } },
  { id: "library", name: "Library overdue books", description: "Books not returned after the due date, with accrued fines (₹2/day).", group: "Operations", icon: BookOpen, perm: "library.manage",
    build: async () => { const i = (await services.admin.collections.bookIssues.list()).filter((x) => !x.returnedOn && x.status !== "Reserved" && x.dueOn < new Date().toISOString().slice(0, 10));
      return { headers: ["Book", "Member", "Type", "Issued", "Due", "Days late", "Fine (₹)"], rows: i.map((x) => { const d = differenceInCalendarDays(new Date(), new Date(x.dueOn)); return [x.bookTitle, x.memberName, x.memberType, formatDate(x.issuedOn), formatDate(x.dueOn), d, d * 2]; }) }; } },
  { id: "transport", name: "Transport route occupancy", description: "Students per route against vehicle capacity.", group: "Operations", icon: Bus, perm: "transport.manage",
    build: async () => { const [r, v] = await Promise.all([services.admin.collections.routes.list(), services.admin.collections.vehicles.list()]);
      return { headers: ["Code", "Route", "Vehicle", "Capacity", "Students", "Occupancy", "Stops", "Monthly fee (₹)"], rows: r.map((x) => { const veh = v.find((y) => y.id === x.vehicleId); return [x.code, x.name, veh?.regNo ?? "Unassigned", veh?.capacity ?? 0, x.studentsCount, veh ? pct((x.studentsCount / veh.capacity) * 100) : "—", x.stops.length, x.monthlyFee]; }) }; } },
];

interface RunLog { id: string; name: string; format: Format; rows: number; at: string }

function ReportCard({ r, onDone }: { r: ReportDef; onDone: (l: RunLog) => void }) {
  const [grade, setGrade] = React.useState("all");
  const [busy, setBusy] = React.useState<Format | null>(null);
  const run = async (fmt: Format) => {
    setBusy(fmt);
    try {
      const g = grade === "all" ? null : Number(grade);
      const b = await r.build(g);
      if (!b.rows.length) { toast.info("Nothing to export", { description: `${r.name}${g ? ` for Grade ${g}` : ""} has no rows right now.` }); return; }
      const cols: ExportColumn<Row>[] = b.headers.map((h, i) => ({ header: h, value: (row) => row[i] }));
      const title = `${r.name}${g ? ` — Grade ${g}` : ""}`;
      const file = `${r.id}${g ? `-grade-${g}` : ""}-${new Date().toISOString().slice(0, 10)}`;
      if (fmt === "csv") exportToCsv(file, b.rows, cols);
      else if (fmt === "xlsx") exportToExcel(file, b.rows, cols, r.name);
      else if (exportToPdf(title, b.rows, cols, b.subtitle ?? `${b.rows.length} rows`) === false) { toast.error("Pop-up blocked", { description: "Allow pop-ups for this site to open the printable PDF." }); return; }
      onDone({ id: `${Date.now()}`, name: title, format: fmt, rows: b.rows.length, at: new Date().toISOString() });
      toast.success("Report ready", { description: `${title} · ${b.rows.length} rows` });
    } catch (e) {
      toast.error("Couldn't generate report", { description: (e as Error).message });
    } finally { setBusy(null); }
  };
  const Icon = r.icon;
  return (
    <Card className="flex flex-col">
      <CardContent className="flex flex-1 flex-col gap-3 pt-5">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><Icon className="size-5" /></span>
          <div className="min-w-0"><h3 className="font-semibold leading-tight">{r.name}</h3><p className="mt-1 text-sm text-muted-foreground">{r.description}</p></div>
        </div>
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-2">
          {r.byGrade && <Select aria-label={`Grade for ${r.name}`} className="w-32" value={grade} onValueChange={setGrade} options={[{ value: "all", label: "All grades" }, ...Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: `Grade ${i + 1}` }))]} />}
          <div className="ml-auto flex gap-1.5">
            <Button size="sm" variant="outline" loading={busy === "csv"} disabled={!!busy} onClick={() => run("csv")} aria-label={`Download ${r.name} as CSV`}><FileText /> CSV</Button>
            <Button size="sm" variant="outline" loading={busy === "xlsx"} disabled={!!busy} onClick={() => run("xlsx")} aria-label={`Download ${r.name} as Excel`}><FileSpreadsheet /> Excel</Button>
            <Button size="sm" loading={busy === "pdf"} disabled={!!busy} onClick={() => run("pdf")} aria-label={`Open ${r.name} as printable PDF`}><FileDown /> PDF</Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default function ReportsPage() {
  const can = useCan();
  const [q, setQ] = React.useState("");
  const [log, setLog] = React.useState<RunLog[]>([]);
  const overview = useQuery({ queryKey: ["admin-overview"], queryFn: () => services.admin.overview(), enabled: can("admin.dashboard") });
  const attendance = useQuery({ queryKey: ["attendance-overview"], queryFn: () => services.attendance.getSchoolOverview(), enabled: can("attendance.view") });
  const available = REPORTS.filter((r) => can(r.perm as never) && `${r.name} ${r.description} ${r.group}`.toLowerCase().includes(q.trim().toLowerCase()));
  const groups = ["Students", "Academics", "Finance", "Operations"] as const;
  return (
    <>
      <PageHeader title="Reports & analytics" description="School-wide trends and downloadable reports. Only reports your role can access are shown." />
      <Tabs defaultValue="reports">
        <TabsList className="mb-4"><TabsTrigger value="reports">Report library</TabsTrigger><TabsTrigger value="analytics">Analytics</TabsTrigger></TabsList>
        <TabsContent value="reports">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-xs"><Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" /><Input type="search" aria-label="Search reports" placeholder="Search reports…" className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <p className="text-xs text-muted-foreground">PDF opens a print-ready page — choose “Save as PDF” in the print dialog.</p>
          </div>
          {available.length === 0 ? <Card className="p-10 text-center text-sm text-muted-foreground">No reports match “{q}”.</Card> : groups.map((g) => {
            const list = available.filter((r) => r.group === g);
            return list.length ? <section key={g} className="mb-6"><h2 className="mb-3 text-sm font-semibold tracking-wide text-muted-foreground uppercase">{g}</h2><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{list.map((r) => <ReportCard key={r.id} r={r} onDone={(l) => setLog((x) => [l, ...x].slice(0, 10))} />)}</div></section> : null;
          })}
          {log.length > 0 && (
            <Card><CardHeaderRow title="Generated this session" /><CardContent><ul className="divide-y text-sm">{log.map((l) => <li key={l.id} className="flex items-center justify-between gap-2 py-2"><span className="truncate">{l.name}</span><span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground"><Badge variant="muted">{l.format.toUpperCase()}</Badge>{l.rows} rows · {formatDateTime(l.at)}</span></li>)}</ul></CardContent></Card>
          )}
        </TabsContent>
        <TabsContent value="analytics">
          <div className="grid gap-6 xl:grid-cols-2">
            {overview.data && <Card><CardHeaderRow title="Average score by grade" /><CardContent><BarCompare data={overview.data.classPerformance} xKey="grade" series={[{ key: "average", label: "Average %" }]} yDomain={[0, 100]} formatter={(v) => `${v}%`} height={260} label="Average score by grade" /></CardContent></Card>}
            {attendance.data && <Card><CardHeaderRow title="Monthly attendance" /><CardContent><LineTrend data={attendance.data.monthly} xKey="month" series={[{ key: "percentage", label: "Attendance %" }]} yDomain={[70, 100]} formatter={(v) => `${v}%`} height={260} label="Monthly attendance percentage" /></CardContent></Card>}
            {overview.data && can("finance.view") && <Card><CardHeaderRow title="Revenue vs expenses" /><CardContent><BarCompare data={overview.data.revenue} xKey="month" series={[{ key: "revenue", label: "Revenue" }, { key: "expenses", label: "Expenses", color: "var(--chart-4)" }]} formatter={formatINRCompact} height={260} label="Revenue versus expenses" /></CardContent></Card>}
            {attendance.data && <Card><CardHeaderRow title="Attendance by grade (this week)" /><CardContent><BarCompare data={attendance.data.byGrade} xKey="grade" series={[{ key: "percentage", label: "Attendance %" }]} yDomain={[0, 100]} formatter={(v) => `${v}%`} height={260} label="Attendance by grade" /></CardContent></Card>}
            {!overview.data && !attendance.data && <Card className="p-10 text-center text-sm text-muted-foreground xl:col-span-2">{overview.isPending || attendance.isPending ? "Loading analytics…" : "Your role has no analytics dashboards. Use the report library instead."}</Card>}
          </div>
        </TabsContent>
      </Tabs>
    </>
  );
}
