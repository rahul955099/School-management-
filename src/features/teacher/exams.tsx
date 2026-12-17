import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { BookOpen, CheckCheck, Database, Download, FileCheck2, Pencil, Plus, Save, Send, Sparkles, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/misc";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState, QueryBoundary, TableSkeleton } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { SearchInput } from "@/components/common/misc";
import { useConfirm } from "@/components/common/confirm";
import { SelectField, TextAreaField, TextField } from "@/components/forms";
import { BarCompare } from "@/components/charts";
import { useUser } from "@/store/auth-store";
import { services, type QuestionBankItem } from "@/services";
import { exportToCsv, exportToPdf } from "@/lib/export";
import { formatDate } from "@/lib/format";
import { futureDate, intInRange, requiredText } from "@/lib/validation";
import { average } from "@/lib/utils";
import type { Exam, MarkEntry } from "@/types";
import { to12h } from "@/features/student/helpers";
import { useTeacherClasses } from "./helpers";

const gradeOf = (pct: number) => (pct >= 91 ? "A1" : pct >= 81 ? "A2" : pct >= 71 ? "B1" : pct >= 61 ? "B2" : pct >= 51 ? "C1" : pct >= 41 ? "C2" : pct >= 33 ? "D" : "E");

// ---------------- Create / edit exam ----------------
const examSchema = z
  .object({
    classKey: z.string().min(1, "Select a class"),
    name: requiredText("Exam name", 80),
    type: z.enum(["Unit Test", "Mid-Term", "Final", "Practical", "Mock"]),
    date: futureDate("Exam date"),
    startTime: z.string().regex(/^\d{2}:\d{2}$/, "Enter a start time"),
    durationMins: intInRange("Duration", 15, 240),
    maxMarks: intInRange("Maximum marks", 10, 100),
    passingMarks: intInRange("Passing marks", 1, 100),
    room: requiredText("Room", 40),
    syllabus: requiredText("Syllabus", 500),
  })
  .refine((v) => v.passingMarks < v.maxMarks, { path: ["passingMarks"], message: "Passing marks must be less than maximum marks" });
type ExamValues = z.infer<typeof examSchema>;

function ExamFormDialog({ open, editing, onClose }: { open: boolean; editing: Exam | null; onClose: () => void }) {
  const user = useUser()!;
  const qc = useQueryClient();
  const classes = useTeacherClasses();
  const opts = (classes.data ?? []).map((c) => ({ value: `${c.id}|${c.subject}|${c.name}`, label: `${c.name} · ${c.subject}` }));
  const form = useForm<ExamValues>({ resolver: zodResolver(examSchema) });
  React.useEffect(() => {
    if (!open) return;
    form.reset(editing
      ? { classKey: `${editing.classId}|${editing.subject}|${editing.className}`, name: editing.name, type: editing.type, date: editing.date.slice(0, 10), startTime: editing.startTime, durationMins: editing.durationMins, maxMarks: editing.maxMarks, passingMarks: editing.passingMarks, room: editing.room, syllabus: editing.syllabus.join(", ") }
      : { classKey: opts[0]?.value ?? "", name: "Unit Test 3", type: "Unit Test", date: "", startTime: "09:00", durationMins: 60, maxMarks: 25, passingMarks: 9, room: "", syllabus: "" });
  }, [open, editing]);
  const save = useMutation({
    mutationFn: (v: ExamValues) => {
      const [classId, subject, className] = v.classKey.split("|") as [string, string, string];
      const payload = { classId, subject, className, name: v.name, type: v.type, date: v.date, startTime: v.startTime, durationMins: v.durationMins, maxMarks: v.maxMarks, passingMarks: v.passingMarks, room: v.room, syllabus: v.syllabus.split(",").map((s) => s.trim()).filter(Boolean) };
      return editing ? services.exams.update(editing.id, payload) : services.exams.create({ ...payload, status: "Scheduled", createdBy: user.name });
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["teacher-exams"] }); toast.success(editing ? "Exam updated" : "Exam scheduled", { description: "Students and parents will see it in their exam calendar." }); onClose(); },
    onError: (e) => toast.error("Couldn't save the exam", { description: (e as Error).message }),
  });
  const { errors } = form.formState;
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="lg">
        <form onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
          <DialogHeader><DialogTitle>{editing ? "Edit exam" : "Schedule an exam"}</DialogTitle><DialogDescription>Exam details are shared with students and parents once saved.</DialogDescription></DialogHeader>
          <DialogBody className="grid gap-4 sm:grid-cols-2">
            <SelectField label="Class & subject" required options={opts} error={errors.classKey?.message} {...form.register("classKey")} />
            <TextField label="Exam name" required error={errors.name?.message} {...form.register("name")} />
            <SelectField label="Type" required options={["Unit Test", "Mid-Term", "Final", "Practical", "Mock"].map((t) => ({ value: t, label: t }))} {...form.register("type")} />
            <TextField label="Date" type="date" required min={new Date().toISOString().slice(0, 10)} error={errors.date?.message} {...form.register("date")} />
            <TextField label="Start time" type="time" required error={errors.startTime?.message} {...form.register("startTime")} />
            <TextField label="Duration (minutes)" type="number" required error={errors.durationMins?.message} {...form.register("durationMins", { valueAsNumber: true })} />
            <TextField label="Maximum marks" type="number" required error={errors.maxMarks?.message} {...form.register("maxMarks", { valueAsNumber: true })} />
            <TextField label="Passing marks" type="number" required error={errors.passingMarks?.message} {...form.register("passingMarks", { valueAsNumber: true })} />
            <TextField label="Room" required placeholder="e.g. Room 204" error={errors.room?.message} {...form.register("room")} />
            <TextAreaField label="Syllabus" required hint="Separate chapters with commas" className="sm:col-span-2" error={errors.syllabus?.message} {...form.register("syllabus")} />
          </DialogBody>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" loading={save.isPending}><Save /> {editing ? "Save changes" : "Schedule exam"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------- Marks entry ----------------
export function printMarksheet(exam: Exam, entries: MarkEntry[]) {
  const ok = exportToPdf(
    `Marksheet — ${exam.name} (${exam.subject})`,
    entries,
    [{ header: "Roll", value: (m) => m.rollNo }, { header: "Student", value: (m) => m.studentName }, { header: "Marks", value: (m) => (m.absent ? "AB" : m.marks ?? "—") }, { header: "Grade", value: (m) => (m.absent || m.marks === null ? "—" : gradeOf((m.marks / exam.maxMarks) * 100)) }, { header: "Result", value: (m) => (m.absent ? "Absent" : m.marks === null ? "—" : m.marks >= exam.passingMarks ? "Pass" : "Fail") }],
    `${exam.className} · ${formatDate(exam.date)} · Max ${exam.maxMarks} · Pass ${exam.passingMarks}`,
  );
  if (!ok) toast.error("Pop-up blocked", { description: "Allow pop-ups to download the marksheet." });
}

function MarksEntry({ exams }: { exams: Exam[] }) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const eligible = exams.filter((e) => e.status !== "Draft" && e.date.slice(0, 10) <= new Date().toISOString().slice(0, 10));
  const [examId, setExamId] = React.useState(eligible.find((e) => e.status === "Completed")?.id ?? eligible[0]?.id ?? "");
  const exam = eligible.find((e) => e.id === examId);
  const query = useQuery({ queryKey: ["marks", examId], queryFn: () => services.exams.getMarks(examId), enabled: !!examId });
  const [rows, setRows] = React.useState<MarkEntry[]>([]);
  const [raw, setRaw] = React.useState<Record<string, string>>({});
  React.useEffect(() => { if (query.data) { setRows(query.data); setRaw(Object.fromEntries(query.data.map((m) => [m.studentId, m.marks?.toString() ?? ""]))); } }, [query.data]);
  const locked = exam?.status === "Results Published";
  const errors = exam ? Object.fromEntries(rows.filter((r) => !r.absent).map((r) => { const v = raw[r.studentId] ?? ""; const n = Number(v); return [r.studentId, v === "" ? null : !Number.isFinite(n) || n < 0 || n > exam.maxMarks || !Number.isInteger(n * 2) ? `0–${exam.maxMarks}` : null]; }).filter(([, e]) => e)) : {};
  const save = useMutation({
    mutationFn: () => services.exams.saveMarks(examId, rows.map((r) => ({ ...r, marks: r.absent ? null : raw[r.studentId] === "" ? null : Number(raw[r.studentId]) }))),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["marks", examId] }); qc.invalidateQueries({ queryKey: ["teacher-exams"] }); toast.success("Marks saved", { description: "Results stay hidden until published." }); },
    onError: (e) => toast.error("Couldn't save marks", { description: (e as Error).message }),
  });
  if (!eligible.length) return <Card><EmptyState icon={BookOpen} title="No exams ready for marks entry" description="Marks can be entered once an exam date has passed." /></Card>;
  const entered = rows.filter((r) => r.absent || (raw[r.studentId] ?? "") !== "");
  const scores = rows.filter((r) => !r.absent && raw[r.studentId] && !errors[r.studentId]).map((r) => Number(raw[r.studentId]));
  return (
    <div className="space-y-4">
      <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
        <div className="space-y-1.5"><Label htmlFor="me-exam">Exam</Label><Select id="me-exam" value={examId} onValueChange={setExamId} options={eligible.map((e) => ({ value: e.id, label: `${e.className} · ${e.subject} · ${e.name}` }))} className="w-full sm:w-96" /></div>
        {exam && <div className="flex flex-wrap gap-2 text-sm"><StatusBadge status={exam.status} /><Badge variant="muted">Max {exam.maxMarks}</Badge><Badge variant="muted">Pass {exam.passingMarks}</Badge></div>}
        {exam && <Button variant="outline" className="sm:ml-auto" onClick={() => printMarksheet(exam, query.data ?? [])} disabled={!query.data}><Download /> Marksheet</Button>}
      </Card>
      {exam && (
        <div className="grid gap-4 sm:grid-cols-4">
          <Card className="p-4"><p className="text-xs text-muted-foreground">Entered</p><p className="font-display text-2xl font-bold">{entered.length}/{rows.length}</p></Card>
          <Card className="p-4"><p className="text-xs text-muted-foreground">Class average</p><p className="font-display text-2xl font-bold">{scores.length ? `${Math.round((average(scores) / exam.maxMarks) * 100)}%` : "—"}</p></Card>
          <Card className="p-4"><p className="text-xs text-muted-foreground">Highest</p><p className="font-display text-2xl font-bold">{scores.length ? Math.max(...scores) : "—"}</p></Card>
          <Card className="p-4"><p className="text-xs text-muted-foreground">Below pass mark</p><p className="font-display text-2xl font-bold text-destructive">{scores.filter((s) => s < exam.passingMarks).length}</p></Card>
        </div>
      )}
      <Card>
        {query.isPending ? <div className="p-4"><TableSkeleton /></div> : (
          <Table>
            <TableHeader><TableRow><TableHead className="w-16">Roll</TableHead><TableHead>Student</TableHead><TableHead className="w-24">Absent</TableHead><TableHead className="w-40">Marks</TableHead><TableHead className="w-20">Grade</TableHead></TableRow></TableHeader>
            <TableBody>
              {rows.map((r) => {
                const v = raw[r.studentId] ?? "";
                const err = errors[r.studentId];
                return (
                  <TableRow key={r.studentId}>
                    <TableCell className="tabular-nums text-muted-foreground">{r.rollNo}</TableCell>
                    <TableCell className="font-medium">{r.studentName}</TableCell>
                    <TableCell><Checkbox aria-label={`${r.studentName} absent`} disabled={locked} checked={!!r.absent} onCheckedChange={(c) => setRows((rs) => rs.map((x) => (x.studentId === r.studentId ? { ...x, absent: !!c } : x)))} /></TableCell>
                    <TableCell>
                      {r.absent ? <Badge variant="muted">AB</Badge> : (
                        <div className="flex items-center gap-1.5">
                          <Input aria-label={`Marks for ${r.studentName}`} aria-invalid={!!err} disabled={locked} type="number" inputMode="decimal" step={0.5} min={0} max={exam?.maxMarks} value={v} onChange={(e) => setRaw((m) => ({ ...m, [r.studentId]: e.target.value }))} className="h-8 w-20" />
                          {err && <span className="text-xs text-destructive">{err}</span>}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>{!r.absent && v !== "" && !err && exam ? <Badge variant={Number(v) >= exam.passingMarks ? "success" : "destructive"}>{gradeOf((Number(v) / exam.maxMarks) * 100)}</Badge> : "—"}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
        <div className="flex flex-col gap-2 border-t p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-muted-foreground">{locked ? "Results are published — marks are locked. Contact the exam coordinator to request a correction." : "Marks are saved as a draft and only visible to students after publishing."}</p>
          <Button disabled={locked || Object.keys(errors).length > 0} loading={save.isPending} onClick={async () => {
            const missing = rows.length - entered.length;
            const { confirmed } = await confirm({ title: "Save marks?", description: missing ? `${missing} students have no marks yet. You can complete them later.` : `Marks for all ${rows.length} students will be saved.`, confirmLabel: "Save marks" });
            if (confirmed) save.mutate();
          }}><Save /> Save marks</Button>
        </div>
      </Card>
    </div>
  );
}

// ---------------- Publish ----------------
function PublishTab({ exams }: { exams: Exam[] }) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const ready = exams.filter((e) => e.status === "Completed");
  const [selected, setSelected] = React.useState<string[]>([]);
  const [previewId, setPreviewId] = React.useState<string | null>(null);
  const preview = ready.find((e) => e.id === previewId);
  const marks = useQuery({ queryKey: ["marks", previewId], queryFn: () => services.exams.getMarks(previewId!), enabled: !!previewId });
  const publish = useMutation({
    mutationFn: () => services.exams.publish(selected),
    onSuccess: (n) => { qc.invalidateQueries({ queryKey: ["teacher-exams"] }); setSelected([]); toast.success(`${n} result${n === 1 ? "" : "s"} published`, { description: "Students and parents have been notified." }); },
    onError: (e) => toast.error("Couldn't publish results", { description: (e as Error).message }),
  });
  if (!ready.length) return <Card><EmptyState icon={FileCheck2} title="Nothing to publish" description="Exams appear here after marks have been entered." /></Card>;
  const dist = (marks.data ?? []).filter((m) => !m.absent && m.marks !== null).reduce<Record<string, number>>((acc, m) => { const g = gradeOf((m.marks! / (preview?.maxMarks ?? 1)) * 100); acc[g] = (acc[g] ?? 0) + 1; return acc; }, {});
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <Card>
        <CardHeaderRow title="Ready to publish" description="Preview results before releasing them" />
        <CardContent className="space-y-2">
          {ready.map((e) => (
            <div key={e.id} className="flex items-center gap-3 rounded-lg border p-3">
              <Checkbox aria-label={`Select ${e.name} ${e.className}`} checked={selected.includes(e.id)} onCheckedChange={(c) => setSelected(c ? [...selected, e.id] : selected.filter((x) => x !== e.id))} />
              <div className="min-w-0 flex-1"><p className="text-sm font-medium">{e.className} · {e.subject}</p><p className="text-xs text-muted-foreground">{e.name} · {formatDate(e.date)}</p></div>
              <Button size="sm" variant={previewId === e.id ? "secondary" : "ghost"} onClick={() => setPreviewId(e.id)}>Preview</Button>
            </div>
          ))}
          <Button className="mt-2 w-full" disabled={!selected.length} loading={publish.isPending} onClick={async () => {
            const { confirmed } = await confirm({ title: `Publish ${selected.length} result${selected.length > 1 ? "s" : ""}?`, description: "Students and parents will be able to see marks immediately. Published marks are locked.", confirmLabel: "Publish results" });
            if (confirmed) publish.mutate();
          }}><Send /> Publish selected</Button>
        </CardContent>
      </Card>
      <Card>
        <CardHeaderRow title={preview ? `Preview · ${preview.className} ${preview.subject}` : "Preview"} description={preview ? `${preview.name} · max ${preview.maxMarks}` : "Select an exam to preview its grade distribution"} />
        <CardContent>
          {!preview ? <EmptyState icon={FileCheck2} title="No exam selected" /> : (
            <QueryBoundary query={marks}>
              {(m) => {
                const valid = m.filter((x) => !x.absent && x.marks !== null);
                const missing = m.length - valid.length - m.filter((x) => x.absent).length;
                return (
                  <div className="space-y-4">
                    {missing > 0 && <p className="rounded-lg bg-warning/15 p-3 text-sm">{missing} students have no marks entered. Complete marks entry before publishing.</p>}
                    <div className="grid grid-cols-3 gap-3 text-center text-sm">
                      <div className="rounded-lg border p-3"><p className="font-display text-xl font-bold">{valid.length ? Math.round((average(valid.map((x) => x.marks!)) / preview.maxMarks) * 100) : 0}%</p><p className="text-xs text-muted-foreground">Average</p></div>
                      <div className="rounded-lg border p-3"><p className="font-display text-xl font-bold">{valid.filter((x) => x.marks! >= preview.passingMarks).length}/{valid.length}</p><p className="text-xs text-muted-foreground">Passed</p></div>
                      <div className="rounded-lg border p-3"><p className="font-display text-xl font-bold">{m.filter((x) => x.absent).length}</p><p className="text-xs text-muted-foreground">Absent</p></div>
                    </div>
                    <BarCompare data={["A1", "A2", "B1", "B2", "C1", "C2", "D", "E"].map((g) => ({ grade: g, students: dist[g] ?? 0 }))} xKey="grade" series={[{ key: "students", label: "Students" }]} height={220} label="Grade distribution" />
                  </div>
                );
              }}
            </QueryBoundary>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// ---------------- Question bank ----------------
const qSchema = z.object({
  subject: requiredText("Subject", 40),
  chapter: requiredText("Chapter", 80),
  type: z.enum(["MCQ", "Short Answer", "Long Answer", "Numerical"]),
  difficulty: z.enum(["Easy", "Medium", "Hard"]),
  marks: intInRange("Marks", 1, 10),
  text: requiredText("Question", 1000).refine((v) => v.length >= 10, "Question must be at least 10 characters"),
  options: z.string(),
  answer: requiredText("Answer / key", 500),
}).refine((v) => v.type !== "MCQ" || v.options.split("\n").map((s) => s.trim()).filter(Boolean).length >= 2, { path: ["options"], message: "Enter at least two options, one per line" });
type QValues = z.infer<typeof qSchema>;

function QuestionBank({ subjects }: { subjects: string[] }) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [subject, setSubject] = React.useState(subjects[0] ?? "Mathematics");
  const [diff, setDiff] = React.useState("all");
  const [q, setQ] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const query = useQuery({ queryKey: ["question-bank", subject], queryFn: () => services.exams.getQuestionBank(subject) });
  const form = useForm<QValues>({ resolver: zodResolver(qSchema), defaultValues: { subject, chapter: "", type: "Short Answer", difficulty: "Medium", marks: 2, text: "", options: "", answer: "" } });
  const add = useMutation({
    mutationFn: (v: QValues) => services.exams.addQuestion({ ...v, options: v.type === "MCQ" ? v.options.split("\n").map((s) => s.trim()).filter(Boolean) : undefined, source: "Teacher" }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["question-bank"] }); toast.success("Question added to the bank"); setOpen(false); },
    onError: (e) => toast.error("Couldn't add the question", { description: (e as Error).message }),
  });
  const remove = useMutation({
    mutationFn: (id: string) => services.exams.removeQuestion(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["question-bank"] }); toast.success("Question removed"); },
  });
  const { errors } = form.formState;
  const type = form.watch("type");
  return (
    <>
      <Card className="mb-4 flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
        <Select aria-label="Subject" value={subject} onValueChange={setSubject} options={subjects.map((s) => ({ value: s, label: s }))} />
        <Select aria-label="Difficulty" value={diff} onValueChange={setDiff} options={[{ value: "all", label: "All difficulties" }, { value: "Easy", label: "Easy" }, { value: "Medium", label: "Medium" }, { value: "Hard", label: "Hard" }]} />
        <SearchInput value={q} onChange={setQ} placeholder="Search questions…" />
        <div className="flex gap-2 lg:ml-auto">
          <Button variant="outline" disabled={!query.data?.length} onClick={() => exportToCsv(`question-bank-${subject}`, query.data ?? [], [{ header: "Chapter", value: (x) => x.chapter }, { header: "Type", value: (x) => x.type }, { header: "Difficulty", value: (x) => x.difficulty }, { header: "Marks", value: (x) => x.marks }, { header: "Question", value: (x) => x.text }, { header: "Options", value: (x) => x.options?.join(" | ") ?? "" }, { header: "Answer", value: (x) => x.answer ?? "" }])}><Download /> Export</Button>
          <Button onClick={() => { form.reset({ subject, chapter: "", type: "Short Answer", difficulty: "Medium", marks: 2, text: "", options: "", answer: "" }); setOpen(true); }}><Plus /> Add question</Button>
        </div>
      </Card>
      <QueryBoundary query={query}>
        {(list) => {
          const shown = list.filter((x) => (diff === "all" || x.difficulty === diff) && (!q || `${x.text} ${x.chapter}`.toLowerCase().includes(q.toLowerCase())));
          return shown.length === 0 ? <Card><EmptyState icon={Database} title="No questions found" description="Add questions manually or generate drafts with the teaching assistant (demo)." /></Card> : (
            <div className="space-y-3">
              {shown.map((x: QuestionBankItem) => (
                <Card key={x.id} className="p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary">{x.chapter}</Badge><Badge variant="muted">{x.type}</Badge>
                    <Badge variant={x.difficulty === "Hard" ? "destructive" : x.difficulty === "Easy" ? "success" : "warning"}>{x.difficulty}</Badge>
                    <Badge variant="outline">{x.marks} mark{x.marks > 1 ? "s" : ""}</Badge>
                    {x.source !== "Teacher" && <Badge variant="violet"><Sparkles className="size-3" /> {x.source}</Badge>}
                    <Button size="icon-sm" variant="ghost" className="ml-auto" aria-label="Delete question" onClick={async () => { const { confirmed } = await confirm({ title: "Delete this question?", description: "It will be removed from the question bank.", confirmLabel: "Delete", tone: "destructive" }); if (confirmed) remove.mutate(x.id); }}><Trash2 /></Button>
                  </div>
                  <p className="mt-2 text-sm">{x.text}</p>
                  {x.options && <ol className="mt-2 grid list-[upper-alpha] gap-1 pl-6 text-sm text-muted-foreground sm:grid-cols-2">{x.options.map((o) => <li key={o}>{o}</li>)}</ol>}
                  {x.answer && <p className="mt-2 text-xs text-muted-foreground"><span className="font-semibold text-foreground">Answer: </span>{x.answer}</p>}
                </Card>
              ))}
            </div>
          );
        }}
      </QueryBoundary>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent size="lg">
          <form onSubmit={form.handleSubmit((v) => add.mutate(v))} noValidate>
            <DialogHeader><DialogTitle>Add question</DialogTitle><DialogDescription>Saved to the {subject} question bank.</DialogDescription></DialogHeader>
            <DialogBody className="grid gap-4 sm:grid-cols-2">
              <TextField label="Chapter" required error={errors.chapter?.message} {...form.register("chapter")} />
              <SelectField label="Type" options={["MCQ", "Short Answer", "Long Answer", "Numerical"].map((t) => ({ value: t, label: t }))} {...form.register("type")} />
              <SelectField label="Difficulty" options={["Easy", "Medium", "Hard"].map((t) => ({ value: t, label: t }))} {...form.register("difficulty")} />
              <TextField label="Marks" type="number" required error={errors.marks?.message} {...form.register("marks", { valueAsNumber: true })} />
              <TextAreaField label="Question" required className="sm:col-span-2" error={errors.text?.message} {...form.register("text")} />
              {type === "MCQ" && <TextAreaField label="Options" hint="One option per line" required className="sm:col-span-2" error={errors.options?.message} {...form.register("options")} />}
              <TextAreaField label="Answer / marking key" required className="sm:col-span-2" error={errors.answer?.message} {...form.register("answer")} />
            </DialogBody>
            <DialogFooter><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={add.isPending}><Plus /> Add question</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ---------------- Page ----------------
export default function TeacherExams() {
  const classes = useTeacherClasses();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const classIds = [...new Set((classes.data ?? []).map((c) => c.id))];
  const subjects = [...new Set((classes.data ?? []).map((c) => c.subject))];
  const query = useQuery({ queryKey: ["teacher-exams", classIds.join(",")], queryFn: () => services.exams.list({ classIds }), enabled: classIds.length > 0 });
  const mine = (query.data ?? []).filter((e) => (classes.data ?? []).some((c) => c.id === e.classId && c.subject === e.subject)).sort((a, b) => b.date.localeCompare(a.date));
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Exam | null>(null);
  const [status, setStatus] = React.useState("all");
  const remove = useMutation({
    mutationFn: (id: string) => services.exams.remove(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["teacher-exams"] }); toast.success("Exam cancelled"); },
    onError: (e) => toast.error("Couldn't cancel the exam", { description: (e as Error).message }),
  });
  return (
    <>
      <PageHeader title="Exams & results" description="Schedule exams, enter marks, manage your question bank and publish results." actions={<Button onClick={() => { setEditing(null); setFormOpen(true); }} disabled={!classes.data?.length}><Plus /> Schedule exam</Button>} />
      <Tabs defaultValue="exams">
        <TabsList className="mb-4 flex-wrap"><TabsTrigger value="exams">Exams</TabsTrigger><TabsTrigger value="marks">Marks entry</TabsTrigger><TabsTrigger value="publish"><CheckCheck /> Publish results</TabsTrigger><TabsTrigger value="bank">Question bank</TabsTrigger></TabsList>
        <TabsContent value="exams">
          <Card>
            <div className="flex items-center justify-between border-b p-4"><p className="text-sm text-muted-foreground">{mine.length} exams</p><Select aria-label="Status" value={status} onValueChange={setStatus} options={[{ value: "all", label: "All statuses" }, ...["Scheduled", "Completed", "Results Published", "Draft"].map((s) => ({ value: s, label: s }))]} /></div>
            {query.isPending || classes.isPending ? <div className="p-4"><TableSkeleton /></div> : mine.length === 0 ? <EmptyState icon={BookOpen} title="No exams yet" /> : (
              <Table>
                <TableHeader><TableRow><TableHead>Exam</TableHead><TableHead>Class</TableHead><TableHead className="hidden md:table-cell">Date & time</TableHead><TableHead className="hidden sm:table-cell">Marks</TableHead><TableHead>Status</TableHead><TableHead className="w-24"><span className="sr-only">Actions</span></TableHead></TableRow></TableHeader>
                <TableBody>
                  {mine.filter((e) => status === "all" || e.status === status).map((e) => (
                    <TableRow key={e.id}>
                      <TableCell><p className="font-medium">{e.name}</p><p className="text-xs text-muted-foreground">{e.type} · {e.subject}</p></TableCell>
                      <TableCell>{e.className}</TableCell>
                      <TableCell className="hidden md:table-cell">{formatDate(e.date, "dd MMM yyyy")} · {to12h(e.startTime)}</TableCell>
                      <TableCell className="hidden sm:table-cell">{e.maxMarks} (pass {e.passingMarks})</TableCell>
                      <TableCell><StatusBadge status={e.status} /></TableCell>
                      <TableCell>
                        {(e.status === "Scheduled" || e.status === "Draft") && (
                          <div className="flex gap-1">
                            <Button size="icon-sm" variant="ghost" aria-label={`Edit ${e.name}`} onClick={() => { setEditing(e); setFormOpen(true); }}><Pencil /></Button>
                            <Button size="icon-sm" variant="ghost" aria-label={`Cancel ${e.name}`} onClick={async () => { const { confirmed, reason } = await confirm({ title: "Cancel this exam?", description: `${e.name} for ${e.className} on ${formatDate(e.date)} will be removed and students notified.`, confirmLabel: "Cancel exam", tone: "destructive", requireReason: true }); if (confirmed && reason) remove.mutate(e.id); }}><Trash2 /></Button>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        </TabsContent>
        <TabsContent value="marks">{query.data ? <MarksEntry exams={mine} /> : <TableSkeleton />}</TabsContent>
        <TabsContent value="publish">{query.data ? <PublishTab exams={mine} /> : <TableSkeleton />}</TabsContent>
        <TabsContent value="bank">{subjects.length ? <QuestionBank subjects={subjects} /> : <TableSkeleton />}</TabsContent>
      </Tabs>
      <ExamFormDialog open={formOpen} editing={editing} onClose={() => { setFormOpen(false); setEditing(null); }} />
    </>
  );
}
