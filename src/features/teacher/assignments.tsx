import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { CircleCheck, ClipboardList, Download, Eye, Paperclip, Pencil, Plus, Save, Trash2, Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Textarea } from "@/components/ui/input";
import { Avatar, Progress } from "@/components/ui/misc";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, SheetContent } from "@/components/ui/dialog";
import { Dialog as SheetRoot } from "@/components/ui/dialog";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState, PageSkeleton, QueryBoundary, TableSkeleton } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { FileDropzone } from "@/components/common/file-dropzone";
import { SearchInput } from "@/components/common/misc";
import { useConfirm } from "@/components/common/confirm";
import { SelectField, TextAreaField, TextField } from "@/components/forms";
import { services, type TeacherClass } from "@/services";
import { exportToCsv } from "@/lib/export";
import { formatDate, formatDateTime } from "@/lib/format";
import { futureDate, intInRange, requiredText } from "@/lib/validation";
import type { Assignment, Attachment, Submission } from "@/types";
import { AttachmentPreview } from "@/features/student/assignments";
import { useTeacherClasses, useTeacherId } from "./helpers";

const schema = z.object({
  classKey: z.string().min(1, "Select a class"),
  title: requiredText("Title", 120).refine((v) => v.length >= 5, "Title must be at least 5 characters"),
  description: requiredText("Description", 1000),
  instructions: z.string().max(1500, "Instructions are too long"),
  dueDate: futureDate("Due date"),
  maxMarks: intInRange("Maximum marks", 5, 100),
  attachments: z.array(z.custom<Attachment>()),
});
type Values = z.infer<typeof schema>;

function AssignmentForm({ open, editing, classes, onClose }: { open: boolean; editing: Assignment | null; classes: TeacherClass[]; onClose: () => void }) {
  const teacherId = useTeacherId();
  const qc = useQueryClient();
  const keyOf = (c: { id: string; subject: string }) => `${c.id}|${c.subject}`;
  const form = useForm<Values>({ resolver: zodResolver(schema) });
  React.useEffect(() => {
    if (!open) return;
    form.reset(editing
      ? { classKey: `${editing.classId}|${editing.subject}`, title: editing.title, description: editing.description, instructions: editing.instructions.join("\n"), dueDate: editing.dueDate.slice(0, 10), maxMarks: editing.maxMarks, attachments: editing.attachments }
      : { classKey: classes[0] ? keyOf(classes[0]) : "", title: "", description: "", instructions: "", dueDate: "", maxMarks: 20, attachments: [] });
  }, [open, editing]);
  const save = useMutation({
    mutationFn: (v: Values) => {
      const [classId, subject] = v.classKey.split("|") as [string, string];
      const payload = { title: v.title, description: v.description, instructions: v.instructions.split("\n").map((s) => s.trim()).filter(Boolean), dueDate: v.dueDate, maxMarks: v.maxMarks, attachments: v.attachments, classId, subject };
      return editing ? services.assignments.update(editing.id, payload) : services.assignments.create({ ...payload, teacherId, assignedDate: new Date().toISOString().slice(0, 10) });
    },
    onSuccess: (a) => { qc.invalidateQueries({ queryKey: ["teacher-assignments"] }); qc.invalidateQueries({ queryKey: ["class-assignments"] }); toast.success(editing ? "Assignment updated" : "Assignment published", { description: `${a.title} · ${a.className}` }); onClose(); },
    onError: (e) => toast.error("Couldn't save the assignment", { description: (e as Error).message }),
  });
  const { errors } = form.formState;
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="lg">
        <form onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
          <DialogHeader><DialogTitle>{editing ? "Edit assignment" : "Create assignment"}</DialogTitle><DialogDescription>Students and parents are notified when the assignment is published.</DialogDescription></DialogHeader>
          <DialogBody className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField label="Class & subject" required options={classes.map((c) => ({ value: keyOf(c), label: `${c.name} · ${c.subject}` }))} error={errors.classKey?.message} {...form.register("classKey")} />
              <TextField label="Title" required maxLength={120} error={errors.title?.message} {...form.register("title")} />
            </div>
            <TextAreaField label="Description" required maxLength={1000} error={errors.description?.message} {...form.register("description")} />
            <TextAreaField label="Instructions" hint="One instruction per line" maxLength={1500} error={errors.instructions?.message} {...form.register("instructions")} />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="Due date" type="date" required min={new Date().toISOString().slice(0, 10)} error={errors.dueDate?.message} {...form.register("dueDate")} />
              <TextField label="Maximum marks" type="number" required min={5} max={100} error={errors.maxMarks?.message} {...form.register("maxMarks", { valueAsNumber: true })} />
            </div>
            <div>
              <p className="mb-1.5 text-sm font-medium">Attachments</p>
              <Controller control={form.control} name="attachments" render={({ field }) => <FileDropzone id="asg-files" value={field.value ?? []} onChange={field.onChange} maxFiles={3} />} />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={save.isPending}>{editing ? <><Save /> Save changes</> : <><Plus /> Publish assignment</>}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function GradeRow({ s, max, onPreview }: { s: Submission; max: number; onPreview: (f: Attachment) => void }) {
  const qc = useQueryClient();
  const [marks, setMarks] = React.useState(s.marks?.toString() ?? "");
  const [feedback, setFeedback] = React.useState(s.feedback ?? "");
  const [err, setErr] = React.useState<string>();
  const grade = useMutation({
    mutationFn: () => services.assignments.grade(s.id, { marks: Number(marks), feedback: feedback.trim() }),
    onSuccess: (r) => { qc.setQueryData<Submission[]>(["submissions", s.assignmentId], (old) => old?.map((x) => (x.id === r.id ? r : x))); toast.success(`Graded ${s.studentName}`, { description: `${r.marks}/${max} · ${r.grade}` }); },
    onError: (e) => toast.error("Couldn't save the grade", { description: (e as Error).message }),
  });
  const submit = () => {
    const n = Number(marks);
    if (marks.trim() === "" || !Number.isFinite(n) || n < 0 || n > max || !Number.isInteger(n * 2)) return setErr(`Enter marks between 0 and ${max}`);
    if (feedback.trim().length < 3) return setErr("Add brief feedback for the student");
    setErr(undefined);
    grade.mutate();
  };
  const canGrade = s.status === "Submitted" || s.status === "Graded";
  return (
    <li className="space-y-3 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="w-6 text-right text-sm text-muted-foreground">{s.rollNo}</span>
        <Avatar name={s.studentName} size="sm" />
        <div className="min-w-0 flex-1"><p className="font-medium">{s.studentName}</p><p className="text-xs text-muted-foreground">{s.submittedAt ? `Submitted ${formatDateTime(s.submittedAt)}` : "Not submitted"}</p></div>
        <StatusBadge status={s.status} />
      </div>
      {canGrade && (
        <div className="ml-9 space-y-2">
          {s.files.length > 0 && <div className="flex flex-wrap gap-2">{s.files.map((f) => <Button key={f.id} size="sm" variant="outline" onClick={() => onPreview(f)}><Paperclip /> {f.name}</Button>)}</div>}
          {s.comment && <p className="text-sm italic text-muted-foreground">“{s.comment}”</p>}
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="flex items-center gap-1.5"><Input aria-label={`Marks for ${s.studentName}`} type="number" min={0} max={max} step={0.5} value={marks} onChange={(e) => setMarks(e.target.value)} className="h-9 w-20" /><span className="text-sm text-muted-foreground">/ {max}</span></div>
            <Textarea aria-label={`Feedback for ${s.studentName}`} placeholder="Feedback for the student" value={feedback} onChange={(e) => setFeedback(e.target.value)} maxLength={500} className="min-h-9 flex-1 py-2" rows={1} />
            <Button size="sm" onClick={submit} loading={grade.isPending} className="h-9">{s.status === "Graded" ? "Update" : <><CircleCheck /> Grade</>}</Button>
          </div>
          {err && <p className="text-xs text-destructive" role="alert">{err}</p>}
        </div>
      )}
    </li>
  );
}

function SubmissionsSheet({ a, onClose }: { a: Assignment | null; onClose: () => void }) {
  const query = useQuery({ queryKey: ["submissions", a?.id], queryFn: () => services.assignments.getSubmissions(a!.id), enabled: !!a });
  const [tab, setTab] = React.useState("Submitted");
  const [preview, setPreview] = React.useState<Attachment | null>(null);
  const list = query.data ?? [];
  const shown = list.filter((s) => tab === "All" || s.status === tab);
  return (
    <>
      <SheetRoot open={!!a} onOpenChange={(o) => !o && onClose()}>
        <SheetContent side="right" className="w-full sm:max-w-2xl">
          {a && (
            <div className="flex h-full flex-col">
              <div className="border-b p-5">
                <DialogTitle className="font-display text-lg font-semibold">{a.title}</DialogTitle>
                <DialogDescription className="text-sm text-muted-foreground">{a.className} · {a.subject} · Due {formatDate(a.dueDate)} · {a.maxMarks} marks</DialogDescription>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Tabs value={tab} onValueChange={setTab}><TabsList>{["Submitted", "Graded", "Pending", "Overdue", "All"].map((t) => <TabsTrigger key={t} value={t}>{t} <span className="ml-1 text-xs opacity-70">{t === "All" ? list.length : list.filter((s) => s.status === t).length}</span></TabsTrigger>)}</TabsList></Tabs>
                  <Button size="sm" variant="outline" className="ml-auto" disabled={!list.length} onClick={() => exportToCsv(`${a.title.replace(/\W+/g, "-")}-marks`, list, [{ header: "Roll", value: (s) => s.rollNo }, { header: "Name", value: (s) => s.studentName }, { header: "Status", value: (s) => s.status }, { header: "Marks", value: (s) => s.marks ?? "" }, { header: "Grade", value: (s) => s.grade ?? "" }, { header: "Feedback", value: (s) => s.feedback ?? "" }])}><Download /> Export</Button>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto">
                {query.isPending ? <div className="p-4"><TableSkeleton rows={6} /></div> : shown.length === 0 ? <EmptyState icon={Users} title={`No ${tab.toLowerCase()} submissions`} /> : (
                  <ul className="divide-y">{shown.map((s) => <GradeRow key={s.id} s={s} max={a.maxMarks} onPreview={setPreview} />)}</ul>
                )}
              </div>
            </div>
          )}
        </SheetContent>
      </SheetRoot>
      <AttachmentPreview file={preview} onClose={() => setPreview(null)} />
    </>
  );
}

export default function TeacherAssignments() {
  const teacherId = useTeacherId();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const classes = useTeacherClasses();
  const query = useQuery({ queryKey: ["teacher-assignments", teacherId], queryFn: () => services.assignments.listByTeacher(teacherId) });
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = React.useState<Assignment | null>(null);
  const [q, setQ] = React.useState("");
  const [tab, setTab] = React.useState("active");
  const formOpen = params.get("new") === "1" || !!editing;
  const openId = params.get("open");
  const remove = useMutation({
    mutationFn: (a: Assignment) => services.assignments.remove(a.id),
    onSuccess: (_, a) => { qc.invalidateQueries({ queryKey: ["teacher-assignments"] }); toast.success("Assignment deleted", { description: a.title }); },
    onError: (e) => toast.error("Couldn't delete", { description: (e as Error).message }),
  });
  const today = new Date().toISOString().slice(0, 10);
  return (
    <>
      <PageHeader title="Assignments" description="Create, publish and grade assignments." actions={<Button onClick={() => setParams({ new: "1" })} disabled={!classes.data?.length}><Plus /> Create assignment</Button>} />
      <QueryBoundary query={query} skeleton={<PageSkeleton variant="table" stats={0} />}>
        {(list) => {
          const filtered = list.filter((a) => (tab === "all" || (tab === "active" ? a.dueDate.slice(0, 10) >= today : a.dueDate.slice(0, 10) < today)) && (!q || `${a.title} ${a.className} ${a.subject}`.toLowerCase().includes(q.toLowerCase())));
          const open = list.find((a) => a.id === openId) ?? null;
          return (
            <>
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <Tabs value={tab} onValueChange={setTab}><TabsList><TabsTrigger value="active">Active</TabsTrigger><TabsTrigger value="past">Past due</TabsTrigger><TabsTrigger value="all">All</TabsTrigger></TabsList></Tabs>
                <SearchInput value={q} onChange={setQ} placeholder="Search assignments…" />
              </div>
              {filtered.length === 0 ? <Card><EmptyState icon={ClipboardList} title="No assignments" description="Create an assignment to get started." /></Card> : (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {filtered.map((a) => (
                    <Card key={a.id} className="flex flex-col p-5">
                      <div className="flex items-start gap-2"><Badge variant="secondary">{a.className}</Badge><Badge variant="muted">{a.subject}</Badge></div>
                      <h3 className="mt-3 font-display font-semibold">{a.title}</h3>
                      <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{a.description}</p>
                      <p className="mt-2 text-xs text-muted-foreground">Assigned {formatDate(a.assignedDate, "dd MMM")} · Due {formatDate(a.dueDate, "dd MMM")} · {a.maxMarks} marks</p>
                      <div className="mt-3 flex items-center gap-3"><Progress value={(a.submissionsCount / Math.max(1, a.totalStudents)) * 100} className="h-1.5" aria-label="Submission rate" /><span className="shrink-0 text-xs text-muted-foreground">{a.submissionsCount}/{a.totalStudents}</span></div>
                      <div className="mt-auto flex gap-2 pt-4">
                        <Button size="sm" className="flex-1" onClick={() => setParams({ open: a.id })}><Eye /> Submissions</Button>
                        <Button size="icon-sm" variant="outline" aria-label={`Edit ${a.title}`} onClick={() => setEditing(a)}><Pencil /></Button>
                        <Button size="icon-sm" variant="outline" aria-label={`Delete ${a.title}`} onClick={async () => {
                          const { confirmed } = await confirm({ title: "Delete this assignment?", description: `“${a.title}” and all ${a.submissionsCount} submissions will be permanently removed.`, confirmLabel: "Delete", tone: "destructive", requireText: a.submissionsCount ? "DELETE" : undefined });
                          if (confirmed) remove.mutate(a);
                        }}><Trash2 /></Button>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
              <SubmissionsSheet a={open} onClose={() => setParams({})} />
            </>
          );
        }}
      </QueryBoundary>
      <AssignmentForm open={formOpen} editing={editing} classes={classes.data ?? []} onClose={() => { setEditing(null); if (params.get("new")) setParams({}); }} />
    </>
  );
}
