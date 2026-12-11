import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { toast } from "sonner";
import { BookOpen, CalendarClock, CheckCheck, Download, FileCheck2, Send } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { EmptyState, TableSkeleton } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { useConfirm } from "@/components/common/confirm";
import { CrudTable, type FieldConfig } from "@/components/data-display/crud";
import { DataTable, type Column } from "@/components/data-display/data-table";
import { BarCompare } from "@/components/charts";
import { useCan } from "@/hooks";
import { useUser } from "@/store/auth-store";
import { services, type CollectionService } from "@/services";
import { formatDate } from "@/lib/format";
import { average } from "@/lib/utils";
import { dateString, intInRange, requiredText } from "@/lib/validation";
import type { Exam } from "@/types";
import { to12h } from "@/features/student/helpers";
import { printMarksheet } from "@/features/teacher/exams";
import { paginate } from "@/shared/schemas/pagination";

const examCollection: CollectionService<Exam> = {
  list: () => services.exams.list(),
  listPage: async (query) => paginate(await services.exams.list(), query),
  get: async (id) => { const e = (await services.exams.list()).find((x) => x.id === id); if (!e) throw new Error("Exam not found"); return e; },
  create: (input) => services.exams.create(input),
  update: (id, patch) => services.exams.update(id, patch),
  remove: (id) => services.exams.remove(id),
};

const schema = z.object({
  classId: z.string().min(1, "Select a class"), subject: requiredText("Subject", 40), name: requiredText("Exam name", 80),
  type: z.enum(["Unit Test", "Mid-Term", "Final", "Practical", "Mock"]), date: dateString("Date"), startTime: z.string().regex(/^\d{2}:\d{2}$/, "Enter a start time"),
  durationMins: intInRange("Duration", 15, 240), maxMarks: intInRange("Maximum marks", 10, 100), passingMarks: intInRange("Passing marks", 1, 100),
  room: requiredText("Room", 40), status: z.enum(["Draft", "Scheduled", "Ongoing", "Completed", "Results Published"]), syllabus: z.string().max(500),
}).refine((v) => v.passingMarks < v.maxMarks, { path: ["passingMarks"], message: "Passing marks must be less than maximum marks" });
type Values = z.infer<typeof schema>;

function PublishResults({ exams }: { exams: Exam[] }) {
  const can = useCan();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const ready = exams.filter((e) => e.status === "Completed");
  const [examId, setExamId] = React.useState<string | null>(null);
  const marks = useQuery({ queryKey: ["marks", examId], queryFn: () => services.exams.getMarks(examId!), enabled: !!examId });
  const exam = exams.find((e) => e.id === examId);
  const publish = useMutation({
    mutationFn: (ids: string[]) => services.exams.publish(ids),
    onSuccess: (n) => { qc.invalidateQueries({ queryKey: ["admin-exams"] }); toast.success(`${n} result${n === 1 ? "" : "s"} published`, { description: "Students and parents have been notified." }); },
    onError: (e) => toast.error("Couldn't publish", { description: (e as Error).message }),
  });
  const cols: Column<Exam>[] = [
    { id: "exam", header: "Exam", sortValue: (e) => e.name, cell: (e) => <span><span className="block font-medium">{e.className} · {e.subject}</span><span className="block text-xs text-muted-foreground">{e.name} · {formatDate(e.date)}</span></span> },
    { id: "by", header: "Entered by", cell: (e) => e.createdBy, hideBelow: "md" },
    { id: "preview", header: "", cell: (e) => <Button size="sm" variant={examId === e.id ? "secondary" : "ghost"} onClick={(ev) => { ev.stopPropagation(); setExamId(e.id); }}>Preview</Button> },
  ];
  const valid = (marks.data ?? []).filter((m) => !m.absent && m.marks !== null);
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <Card className="p-4">
        {ready.length === 0 ? <EmptyState icon={FileCheck2} title="No results awaiting publication" /> : (
          <DataTable data={ready} columns={cols} getRowId={(e) => e.id} caption="Results ready to publish" selectable={can("exams.publish")} searchText={(e) => `${e.className} ${e.subject} ${e.name}`}
            bulkActions={(rows, clear) => <Button size="sm" loading={publish.isPending} onClick={async () => { const { confirmed } = await confirm({ title: `Publish ${rows.length} result${rows.length > 1 ? "s" : ""}?`, description: "Marks become visible to students and parents immediately and are then locked.", confirmLabel: "Publish" }); if (confirmed) publish.mutate(rows.map((r) => r.id), { onSuccess: clear }); }}><Send /> Publish ({rows.length})</Button>} />
        )}
        {!can("exams.publish") && ready.length > 0 && <p className="mt-3 text-xs text-muted-foreground">Your role can review but not publish results.</p>}
      </Card>
      <Card>
        <CardHeaderRow title={exam ? `${exam.className} · ${exam.subject}` : "Result preview"} description={exam ? exam.name : "Select an exam to preview"} action={exam && marks.data ? <Button size="sm" variant="outline" onClick={() => printMarksheet(exam, marks.data!)}><Download /> Marksheet</Button> : undefined} />
        <CardContent>
          {!exam ? <EmptyState icon={BookOpen} title="Nothing selected" /> : marks.isPending ? <TableSkeleton rows={4} /> : (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-lg border p-3"><p className="font-display text-xl font-bold">{valid.length ? Math.round((average(valid.map((m) => m.marks!)) / exam.maxMarks) * 100) : 0}%</p><p className="text-xs text-muted-foreground">Average</p></div>
                <div className="rounded-lg border p-3"><p className="font-display text-xl font-bold">{valid.length ? Math.round((valid.filter((m) => m.marks! >= exam.passingMarks).length / valid.length) * 100) : 0}%</p><p className="text-xs text-muted-foreground">Pass rate</p></div>
                <div className="rounded-lg border p-3"><p className="font-display text-xl font-bold">{(marks.data?.length ?? 0) - valid.length}</p><p className="text-xs text-muted-foreground">Absent / missing</p></div>
              </div>
              <BarCompare data={[["0–32", 0, 33], ["33–49", 33, 50], ["50–69", 50, 70], ["70–84", 70, 85], ["85–100", 85, 101]].map(([band, lo, hi]) => ({ band: band as string, students: valid.filter((m) => { const p = (m.marks! / exam.maxMarks) * 100; return p >= (lo as number) && p < (hi as number); }).length }))} xKey="band" series={[{ key: "students", label: "Students" }]} height={200} label="Score distribution" />
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function AdminExaminations() {
  const can = useCan();
  const user = useUser()!;
  const qc = useQueryClient();
  const classesQ = useQuery({ queryKey: ["classes"], queryFn: () => services.admin.collections.classes.list() });
  const subjectsQ = useQuery({ queryKey: ["subjects"], queryFn: () => services.admin.collections.subjects.list() });
  const exams = useQuery({ queryKey: ["admin-exams"], queryFn: () => services.exams.list() });
  const classes = [...(classesQ.data ?? [])].sort((a, b) => a.grade - b.grade || a.section.localeCompare(b.section));
  const list = exams.data ?? [];
  const todayIso = new Date().toISOString().slice(0, 10);
  const setStatus = useMutation({
    mutationFn: ({ e, status }: { e: Exam; status: Exam["status"] }) => services.exams.update(e.id, { status }),
    onSuccess: (e) => { qc.invalidateQueries({ queryKey: ["admin-exams"] }); toast.success(`${e.name} marked ${e.status}`); },
  });
  const fields: FieldConfig[] = [
    { name: "classId", label: "Class", type: "select", required: true, options: classes.map((c) => ({ value: c.id, label: c.name })) },
    { name: "subject", label: "Subject", type: "select", required: true, options: (subjectsQ.data ?? []).map((s) => ({ value: s.name, label: s.name })) },
    { name: "name", label: "Exam name", required: true }, { name: "type", label: "Type", type: "select", options: ["Unit Test", "Mid-Term", "Final", "Practical", "Mock"].map((t) => ({ value: t, label: t })) },
    { name: "date", label: "Date", type: "date", required: true }, { name: "startTime", label: "Start time", type: "time", required: true },
    { name: "durationMins", label: "Duration (minutes)", type: "number", min: 15, max: 240 }, { name: "room", label: "Room / hall", required: true },
    { name: "maxMarks", label: "Maximum marks", type: "number", min: 10, max: 100 }, { name: "passingMarks", label: "Passing marks", type: "number", min: 1, max: 100 },
    { name: "status", label: "Status", type: "select", options: ["Draft", "Scheduled", "Ongoing", "Completed", "Results Published"].map((s) => ({ value: s, label: s })) },
    { name: "syllabus", label: "Syllabus", type: "textarea", span: 2, hint: "Comma-separated chapters" },
  ];
  const cols: Column<Exam>[] = [
    { id: "date", header: "Date", sortValue: (e) => e.date + e.startTime, cell: (e) => <span className="whitespace-nowrap">{formatDate(e.date, "dd MMM yyyy")}<span className="block text-xs text-muted-foreground">{to12h(e.startTime)} · {e.durationMins} min</span></span> },
    { id: "exam", header: "Exam", sortValue: (e) => e.name, cell: (e) => <span><span className="block font-medium">{e.subject}</span><span className="block text-xs text-muted-foreground">{e.name}</span></span> },
    { id: "class", header: "Class", sortValue: (e) => e.className, cell: (e) => e.className },
    { id: "marks", header: "Marks", cell: (e) => `${e.maxMarks} (pass ${e.passingMarks})`, hideBelow: "lg" },
    { id: "room", header: "Room", cell: (e) => e.room, hideBelow: "xl" },
    { id: "status", header: "Status", cell: (e) => <StatusBadge status={e.status} /> },
  ];
  return (
    <>
      <PageHeader title="Examinations" description="Exam schedules, result publication and analysis across the school." />
      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Upcoming exams" value={list.filter((e) => e.status === "Scheduled" && e.date.slice(0, 10) >= todayIso).length} icon={CalendarClock} tone="indigo" />
        <StatCard label="Awaiting publication" value={list.filter((e) => e.status === "Completed").length} icon={FileCheck2} tone="amber" />
        <StatCard label="Results published" value={list.filter((e) => e.status === "Results Published").length} icon={CheckCheck} tone="emerald" />
        <StatCard label="Drafts" value={list.filter((e) => e.status === "Draft").length} icon={BookOpen} tone="violet" />
      </div>
      <Tabs defaultValue="schedule">
        <TabsList className="mb-4"><TabsTrigger value="schedule">Exam schedule</TabsTrigger><TabsTrigger value="results">Results <Badge variant="warning" className="ml-1 px-1.5">{list.filter((e) => e.status === "Completed").length}</Badge></TabsTrigger></TabsList>
        <TabsContent value="schedule">
          <Card className="p-4">
            <CrudTable<Exam, Values>
              entityName="Exam" queryKey={["admin-exams"]} service={examCollection} columns={cols} fields={fields} schema={schema} titleOf={(e) => `${e.name} · ${e.className} ${e.subject}`}
              canCreate={can("exams.manage")} canEdit={can("exams.manage")} canDelete={can("exams.manage")} defaultSort={{ id: "date", dir: "desc" }} pageSize={15}
              searchText={(e) => `${e.name} ${e.subject} ${e.className} ${e.room}`}
              filters={[
                { id: "status", label: "Status", options: ["Draft", "Scheduled", "Ongoing", "Completed", "Results Published"].map((s) => ({ value: s, label: s })), predicate: (e, v) => e.status === v },
                { id: "grade", label: "Grade", options: Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: `Grade ${i + 1}` })), predicate: (e, v) => e.className.startsWith(`Grade ${v} `) },
                { id: "type", label: "Type", options: ["Unit Test", "Mid-Term", "Final", "Practical", "Mock"].map((t) => ({ value: t, label: t })), predicate: (e, v) => e.type === v },
              ]}
              exportColumns={[{ header: "Date", value: (e) => formatDate(e.date) }, { header: "Time", value: (e) => to12h(e.startTime) }, { header: "Class", value: (e) => e.className }, { header: "Subject", value: (e) => e.subject }, { header: "Exam", value: (e) => e.name }, { header: "Room", value: (e) => e.room }, { header: "Max marks", value: (e) => e.maxMarks }, { header: "Status", value: (e) => e.status }]}
              deleteWarning={(e) => e.status === "Results Published" ? "This exam's results are already published. Deleting it removes marks from report cards." : `${e.name} for ${e.className} will be removed and students notified.`}
              toForm={(e) => (e ? { classId: e.classId, subject: e.subject, name: e.name, type: e.type, date: e.date.slice(0, 10), startTime: e.startTime, durationMins: e.durationMins, maxMarks: e.maxMarks, passingMarks: e.passingMarks, room: e.room, status: e.status, syllabus: e.syllabus.join(", ") }
                : { classId: "", subject: "", name: "", type: "Unit Test", date: "", startTime: "09:00", durationMins: 60, maxMarks: 50, passingMarks: 17, room: "", status: "Scheduled", syllabus: "" })}
              fromForm={(v, e) => ({ ...v, className: classes.find((c) => c.id === v.classId)?.name ?? "", syllabus: v.syllabus.split(",").map((s) => s.trim()).filter(Boolean), createdBy: e?.createdBy ?? user.name })}
              extraActions={(e) => can("exams.manage") && e.status === "Draft" ? <DropdownMenuItem onSelect={() => setStatus.mutate({ e, status: "Scheduled" })}><CalendarClock /> Schedule (make visible)</DropdownMenuItem> : null}
            />
          </Card>
        </TabsContent>
        <TabsContent value="results">{exams.data ? <PublishResults exams={list} /> : <TableSkeleton />}</TabsContent>
      </Tabs>
    </>
  );
}

