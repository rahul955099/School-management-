import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/misc";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/common/page-header";
import { subjectDot } from "@/components/common/misc";
import { CrudTable, type FieldConfig } from "@/components/data-display/crud";
import type { Column } from "@/components/data-display/data-table";
import { services } from "@/services";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { dateString, intInRange, requiredText } from "@/lib/validation";
import type { CalendarEvent, ClassSection, Subject, SubjectColor } from "@/types";

type Year = { id: string; name: string; start: string; end: string; status: "Active" | "Upcoming" | "Closed" };
type GradeBand = { id: string; grade: string; min: number; max: number; points: number; remark: string };

// ---- Academic years ----
const yearSchema = z.object({ name: z.string().regex(/^\d{4}-\d{2}$/, "Use the format 2026-27"), start: dateString("Start date"), end: dateString("End date"), status: z.enum(["Active", "Upcoming", "Closed"]) }).refine((v) => v.end > v.start, { path: ["end"], message: "End date must be after the start date" });
const yearFields: FieldConfig[] = [{ name: "name", label: "Academic year", required: true, placeholder: "2027-28" }, { name: "status", label: "Status", type: "select", options: ["Active", "Upcoming", "Closed"].map((s) => ({ value: s, label: s })) }, { name: "start", label: "Starts", type: "date", required: true }, { name: "end", label: "Ends", type: "date", required: true }];
const yearCols: Column<Year>[] = [
  { id: "name", header: "Year", sortValue: (y) => y.name, cell: (y) => <span className="font-medium">{y.name}</span> },
  { id: "start", header: "Starts", cell: (y) => formatDate(y.start) }, { id: "end", header: "Ends", cell: (y) => formatDate(y.end) },
  { id: "status", header: "Status", cell: (y) => <Badge variant={y.status === "Active" ? "success" : y.status === "Upcoming" ? "info" : "muted"}>{y.status}</Badge> },
];

// ---- Grade scale ----
const gradeSchema = z.object({ grade: requiredText("Grade", 4), min: intInRange("Minimum %", 0, 100), max: intInRange("Maximum %", 0, 100), points: z.number({ error: "Enter grade points" }).min(0).max(10), remark: requiredText("Remark", 40) }).refine((v) => v.max >= v.min, { path: ["max"], message: "Maximum must be at least the minimum" });
const gradeFields: FieldConfig[] = [{ name: "grade", label: "Grade", required: true, placeholder: "A1" }, { name: "remark", label: "Remark", required: true, placeholder: "Outstanding" }, { name: "min", label: "Minimum %", type: "number", min: 0, max: 100 }, { name: "max", label: "Maximum %", type: "number", min: 0, max: 100 }, { name: "points", label: "Grade points", type: "number", min: 0, max: 10, step: 0.1 }];
const gradeCols: Column<GradeBand>[] = [
  { id: "grade", header: "Grade", sortValue: (g) => -g.min, cell: (g) => <Badge variant="default" className="font-mono">{g.grade}</Badge> },
  { id: "range", header: "Marks range", sortValue: (g) => g.min, cell: (g) => `${g.min}% – ${g.max}%` },
  { id: "points", header: "Grade points", cell: (g) => g.points.toFixed(1) }, { id: "remark", header: "Remark", cell: (g) => g.remark },
];

// ---- Subjects ----
const COLORS: SubjectColor[] = ["indigo", "violet", "cyan", "emerald", "amber", "rose", "sky", "orange", "teal", "fuchsia"];
const subjectSchema = z.object({
  name: requiredText("Subject name", 40), code: z.string().trim().regex(/^[A-Z0-9]{2,8}$/, "Use 2–8 capital letters or digits"), type: z.enum(["Core", "Elective", "Co-curricular"]),
  color: z.enum(["indigo", "violet", "cyan", "emerald", "amber", "rose", "sky", "orange", "teal", "fuchsia"]), weeklyPeriods: intInRange("Weekly periods", 1, 12),
  grades: z.string().regex(/^\s*\d{1,2}(\s*-\s*\d{1,2})?(\s*,\s*\d{1,2}(\s*-\s*\d{1,2})?)*\s*$/, "Use numbers and ranges, e.g. 1-5, 8"),
});
const subjectFields: FieldConfig[] = [{ name: "name", label: "Subject name", required: true }, { name: "code", label: "Code", required: true, placeholder: "MATH" }, { name: "type", label: "Type", type: "select", options: ["Core", "Elective", "Co-curricular"].map((s) => ({ value: s, label: s })) }, { name: "color", label: "Colour", type: "select", options: COLORS.map((c) => ({ value: c, label: c[0]!.toUpperCase() + c.slice(1) })) }, { name: "weeklyPeriods", label: "Periods per week", type: "number", min: 1, max: 12 }, { name: "grades", label: "Grades taught", required: true, hint: "e.g. 1-5, 8, 9-10" }];
const parseGrades = (s: string) => [...new Set(s.split(",").flatMap((part) => { const [a, b] = part.split("-").map((x) => Number(x.trim())); return b ? Array.from({ length: Math.max(0, b - a! + 1) }, (_, i) => a! + i) : [a!]; }).filter((g) => g >= 1 && g <= 12))].sort((x, y) => x - y);
const formatGrades = (g: number[]) => { const out: string[] = []; let i = 0; while (i < g.length) { let j = i; while (j + 1 < g.length && g[j + 1] === g[j]! + 1) j++; out.push(i === j ? `${g[i]}` : `${g[i]}-${g[j]}`); i = j + 1; } return out.join(", "); };
const subjectCols: Column<Subject>[] = [
  { id: "name", header: "Subject", sortValue: (s) => s.name, cell: (s) => <span className="flex items-center gap-2"><span className={cn("size-2.5 rounded-full", subjectDot(s.name))} /><span className="font-medium">{s.name}</span><span className="font-mono text-xs text-muted-foreground">{s.code}</span></span> },
  { id: "type", header: "Type", sortValue: (s) => s.type, cell: (s) => <Badge variant={s.type === "Core" ? "default" : s.type === "Elective" ? "violet" : "cyan"}>{s.type}</Badge> },
  { id: "grades", header: "Grades", cell: (s) => formatGrades(s.grades), hideBelow: "md" },
  { id: "periods", header: "Periods / week", sortValue: (s) => s.weeklyPeriods, cell: (s) => s.weeklyPeriods, hideBelow: "sm" },
];

// ---- Events ----
const EVENT_CATS: CalendarEvent["category"][] = ["Exam", "Holiday", "Sports", "Cultural", "Meeting", "Academic", "PTM", "Class"];
const eventSchema = z.object({ title: requiredText("Title", 100), category: z.enum(["Exam", "Holiday", "Sports", "Cultural", "Meeting", "Academic", "PTM", "Class"]), date: dateString("Date"), endDate: z.string(), time: z.string(), location: z.string().max(80), description: z.string().max(300) }).refine((v) => !v.endDate || v.endDate >= v.date, { path: ["endDate"], message: "End date cannot be before the start date" });
const eventFields: FieldConfig[] = [{ name: "title", label: "Title", required: true, span: 2 }, { name: "category", label: "Category", type: "select", options: EVENT_CATS.map((c) => ({ value: c, label: c })) }, { name: "location", label: "Location" }, { name: "date", label: "Date", type: "date", required: true }, { name: "endDate", label: "End date", type: "date", hint: "For multi-day events" }, { name: "time", label: "Time", type: "time" }, { name: "description", label: "Description", type: "textarea", span: 2 }];
const eventCols: Column<CalendarEvent>[] = [
  { id: "date", header: "Date", sortValue: (e) => e.date, cell: (e) => <span className="whitespace-nowrap">{formatDate(e.date, "EEE, dd MMM yyyy")}{e.endDate && e.endDate !== e.date ? ` – ${formatDate(e.endDate, "dd MMM")}` : ""}</span> },
  { id: "title", header: "Event", sortValue: (e) => e.title, cell: (e) => <span className="font-medium">{e.title}</span> },
  { id: "cat", header: "Category", cell: (e) => <Badge variant="muted">{e.category}</Badge>, hideBelow: "sm" },
  { id: "loc", header: "Location", cell: (e) => e.location ?? "—", hideBelow: "lg" },
];

function ClassesTab() {
  const teachers = useQuery({ queryKey: ["admin-teachers"], queryFn: () => services.admin.collections.teachers.list() });
  const tName = (id: string) => teachers.data?.find((t) => t.id === id)?.name ?? "—";
  const schema = z.object({ grade: intInRange("Grade", 1, 12), section: z.string().regex(/^[A-Z]$/, "Use a single capital letter"), classTeacherId: z.string().min(1, "Select a class teacher"), room: requiredText("Room", 30), capacity: intInRange("Capacity", 10, 60) });
  const fields: FieldConfig[] = [{ name: "grade", label: "Grade", type: "number", min: 1, max: 12, required: true }, { name: "section", label: "Section", required: true, placeholder: "A" }, { name: "classTeacherId", label: "Class teacher", type: "select", required: true, options: (teachers.data ?? []).filter((t) => t.status === "Active").map((t) => ({ value: t.id, label: `${t.name} (${t.subjects[0]})` })) }, { name: "room", label: "Room", required: true }, { name: "capacity", label: "Capacity", type: "number", min: 10, max: 60 }];
  const cols: Column<ClassSection>[] = [
    { id: "name", header: "Class", sortValue: (c) => c.grade * 10 + c.section.charCodeAt(0), cell: (c) => <span className="font-medium">{c.name}</span> },
    { id: "teacher", header: "Class teacher", cell: (c) => tName(c.classTeacherId), hideBelow: "md" },
    { id: "room", header: "Room", cell: (c) => c.room, hideBelow: "sm" },
    { id: "strength", header: "Strength", sortValue: (c) => c.studentCount / c.capacity, cell: (c) => <span className="flex min-w-32 items-center gap-2"><Progress value={(c.studentCount / c.capacity) * 100} className="h-1.5" aria-label={`${c.name} strength`} /><span className="shrink-0 text-xs">{c.studentCount}/{c.capacity}</span></span> },
  ];
  return (
    <CrudTable<ClassSection, z.infer<typeof schema>>
      entityName="Class" queryKey={["classes"]} service={services.admin.collections.classes} columns={cols} fields={fields} schema={schema} titleOf={(c) => c.name} canCreate canEdit canDelete defaultSort={{ id: "name", dir: "asc" }} pageSize={15}
      searchText={(c) => `${c.name} ${tName(c.classTeacherId)} ${c.room}`}
      filters={[{ id: "grade", label: "Grade", options: Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: `Grade ${i + 1}` })), predicate: (c, v) => c.grade === Number(v) }]}
      exportColumns={[{ header: "Class", value: (c) => c.name }, { header: "Class teacher", value: (c) => tName(c.classTeacherId) }, { header: "Room", value: (c) => c.room }, { header: "Students", value: (c) => c.studentCount }, { header: "Capacity", value: (c) => c.capacity }]}
      deleteWarning={(c) => c.studentCount ? `${c.name} has ${c.studentCount} students. Move them to another section before deleting.` : `${c.name} will be removed.`}
      toForm={(c) => (c ? { grade: c.grade, section: c.section, classTeacherId: c.classTeacherId, room: c.room, capacity: c.capacity } : { grade: 1, section: "A", classTeacherId: "", room: "", capacity: 40 })}
      fromForm={(v, c) => ({ ...v, name: `Grade ${v.grade} - ${v.section}`, studentCount: c?.studentCount ?? 0 })}
    />
  );
}

export default function AcademicsPage() {
  return (
    <>
      <PageHeader title="Academics" description="Academic years, classes, subjects, grading and the school calendar." />
      <Tabs defaultValue="classes">
        <TabsList className="mb-4 flex-wrap"><TabsTrigger value="classes">Classes</TabsTrigger><TabsTrigger value="subjects">Subjects</TabsTrigger><TabsTrigger value="years">Academic years</TabsTrigger><TabsTrigger value="grades">Grade scale</TabsTrigger><TabsTrigger value="calendar">Calendar</TabsTrigger></TabsList>
        <TabsContent value="classes"><Card className="p-4"><ClassesTab /></Card></TabsContent>
        <TabsContent value="subjects">
          <Card className="p-4">
            <CrudTable<Subject, z.infer<typeof subjectSchema>>
              entityName="Subject" queryKey={["subjects"]} service={services.admin.collections.subjects} columns={subjectCols} fields={subjectFields} schema={subjectSchema} titleOf={(s) => s.name} canCreate canEdit canDelete
              searchText={(s) => `${s.name} ${s.code}`} filters={[{ id: "type", label: "Type", options: ["Core", "Elective", "Co-curricular"].map((t) => ({ value: t, label: t })), predicate: (s, v) => s.type === v }]}
              exportColumns={[{ header: "Subject", value: (s) => s.name }, { header: "Code", value: (s) => s.code }, { header: "Type", value: (s) => s.type }, { header: "Grades", value: (s) => formatGrades(s.grades) }, { header: "Periods/week", value: (s) => s.weeklyPeriods }]}
              toForm={(s) => (s ? { name: s.name, code: s.code, type: s.type, color: s.color, weeklyPeriods: s.weeklyPeriods, grades: formatGrades(s.grades) } : { name: "", code: "", type: "Core", color: "indigo", weeklyPeriods: 5, grades: "1-12" })}
              fromForm={(v) => ({ ...v, grades: parseGrades(v.grades) })}
            />
          </Card>
        </TabsContent>
        <TabsContent value="years">
          <Card className="p-4">
            <CrudTable<Year, z.infer<typeof yearSchema>> entityName="Academic year" queryKey={["academic-years"]} service={services.admin.collections.academicYears} columns={yearCols} fields={yearFields} schema={yearSchema} titleOf={(y) => y.name} canCreate canEdit canDelete defaultSort={{ id: "name", dir: "desc" }}
              deleteWarning={(y) => y.status === "Active" ? `${y.name} is the active year. Deleting it will break attendance, exams and fee records — close it instead.` : `${y.name} will be removed.`}
              toForm={(y) => (y ? { name: y.name, start: y.start.slice(0, 10), end: y.end.slice(0, 10), status: y.status } : { name: "", start: "", end: "", status: "Upcoming" })} fromForm={(v) => v} />
          </Card>
        </TabsContent>
        <TabsContent value="grades">
          <Card className="p-4">
            <CrudTable<GradeBand, z.infer<typeof gradeSchema>> entityName="Grade band" queryKey={["grade-scale"]} service={services.admin.collections.gradeScale} columns={gradeCols} fields={gradeFields} schema={gradeSchema} titleOf={(g) => g.grade} canCreate canEdit canDelete defaultSort={{ id: "grade", dir: "asc" }}
              toForm={(g) => (g ? { grade: g.grade, min: g.min, max: g.max, points: g.points, remark: g.remark } : { grade: "", min: 0, max: 0, points: 0, remark: "" })} fromForm={(v) => v} />
            <p className="mt-3 text-xs text-muted-foreground">CBSE-style nine-point scale. Changes apply to results published after saving.</p>
          </Card>
        </TabsContent>
        <TabsContent value="calendar">
          <Card className="p-4">
            <CrudTable<CalendarEvent, z.infer<typeof eventSchema>> entityName="Event" queryKey={["events"]} service={services.admin.collections.events} columns={eventCols} fields={eventFields} schema={eventSchema} titleOf={(e) => e.title} canCreate canEdit canDelete defaultSort={{ id: "date", dir: "asc" }}
              searchText={(e) => `${e.title} ${e.category} ${e.location ?? ""}`} filters={[{ id: "cat", label: "Category", options: EVENT_CATS.map((c) => ({ value: c, label: c })), predicate: (e, v) => e.category === v }]}
              exportColumns={[{ header: "Date", value: (e) => formatDate(e.date) }, { header: "End", value: (e) => (e.endDate ? formatDate(e.endDate) : "") }, { header: "Event", value: (e) => e.title }, { header: "Category", value: (e) => e.category }, { header: "Location", value: (e) => e.location ?? "" }]}
              toForm={(e) => (e ? { title: e.title, category: e.category, date: e.date.slice(0, 10), endDate: e.endDate?.slice(0, 10) ?? "", time: e.time ?? "", location: e.location ?? "", description: e.description ?? "" } : { title: "", category: "Academic", date: "", endDate: "", time: "", location: "", description: "" })}
              fromForm={(v) => ({ title: v.title, category: v.category, date: v.date, endDate: v.endDate || undefined, time: v.time || undefined, location: v.location || undefined, description: v.description || undefined })} />
          </Card>
        </TabsContent>
      </Tabs>
    </>
  );
}

