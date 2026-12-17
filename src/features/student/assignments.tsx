import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { differenceInCalendarDays, parseISO } from "date-fns";
import { toast } from "sonner";
import { CalendarClock, CircleCheckBig, ClipboardList, Download, Eye, FileText, History, MessageSquareQuote, Paperclip, Send, UserRound } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState, PageSkeleton, QueryBoundary } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { FileDropzone } from "@/components/common/file-dropzone";
import { SearchInput, subjectDot } from "@/components/common/misc";
import { useConfirm } from "@/components/common/confirm";
import { services } from "@/services";
import { formatDate, formatDateTime, formatFileSize } from "@/lib/format";
import { downloadTextFile } from "@/lib/export";
import { cn } from "@/lib/utils";
import type { Attachment, StudentAssignment } from "@/types";
import { useStudentId } from "./helpers";

const TABS = ["All", "Pending", "Submitted", "Graded", "Overdue"] as const;

function dueLabel(a: StudentAssignment) {
  const d = differenceInCalendarDays(parseISO(a.dueDate), new Date());
  if (a.submission.status === "Graded" || a.submission.status === "Submitted") return `Due ${formatDate(a.dueDate, "dd MMM")}`;
  if (d < 0) return `${Math.abs(d)} day${d === -1 ? "" : "s"} overdue`;
  if (d === 0) return "Due today";
  if (d === 1) return "Due tomorrow";
  return `Due in ${d} days`;
}

export function AttachmentPreview({ file, onClose }: { file: Attachment | null; onClose: () => void }) {
  return (
    <Dialog open={!!file} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="lg">
        {file && (
          <>
            <DialogHeader><DialogTitle className="flex items-center gap-2"><FileText className="size-5 text-primary" /> {file.name}</DialogTitle><DialogDescription>{formatFileSize(file.size)} · Preview</DialogDescription></DialogHeader>
            <DialogBody>
              {file.url && file.type.startsWith("image/") ? <img src={file.url} alt={file.name} className="mx-auto max-h-[60vh] rounded-lg" /> : file.url && file.type === "application/pdf" ? (
                <iframe src={file.url} title={file.name} className="h-[60vh] w-full rounded-lg border" />
              ) : (
                <div className="mx-auto aspect-[1/1.3] max-w-md rounded-lg border bg-white p-8 text-slate-800 shadow-inner">
                  <p className="text-xs font-bold text-indigo-600">SPRINGDALE PUBLIC SCHOOL</p>
                  <p className="mt-4 text-lg font-bold">{file.name.replace(/_/g, " ").replace(/\.\w+$/, "")}</p>
                  <div className="mt-6 space-y-2">{Array.from({ length: 12 }).map((_, i) => <div key={i} className="h-2 rounded bg-slate-200" style={{ width: `${60 + ((i * 17) % 40)}%` }} />)}</div>
                  <p className="mt-8 text-[10px] text-slate-400">Sample document preview (development data)</p>
                </div>
              )}
            </DialogBody>
            <DialogFooter>
              <Button variant="outline" onClick={onClose}>Close</Button>
              <Button onClick={() => { if (file.url) { const a = document.createElement("a"); a.href = file.url; a.download = file.name; a.click(); } else downloadTextFile(file.name.replace(/\.\w+$/, ".txt"), `${file.name}\n\nSample attachment from School Management System (development data).`); toast.success("Download started"); }}><Download /> Download</Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function AssignmentDetail({ a, onClose }: { a: StudentAssignment | null; onClose: () => void }) {
  const id = useStudentId();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [files, setFiles] = React.useState<Attachment[]>([]);
  const [comment, setComment] = React.useState("");
  const [error, setError] = React.useState<string>();
  const [preview, setPreview] = React.useState<Attachment | null>(null);
  const [done, setDone] = React.useState(false);
  React.useEffect(() => { setFiles([]); setComment(""); setError(undefined); setDone(false); }, [a?.id]);
  const submit = useMutation({
    mutationFn: () => services.students.submitAssignment(id, a!.id, { files, comment }),
    onSuccess: () => { setDone(true); qc.invalidateQueries({ queryKey: ["student-assignments", id] }); qc.invalidateQueries({ queryKey: ["student-dashboard", id] }); toast.success("Assignment submitted", { description: a!.title }); },
    onError: (e) => toast.error("Submission failed", { description: (e as Error).message }),
  });
  if (!a) return null;
  const canSubmit = a.submission.status !== "Graded";
  const onSubmit = async () => {
    if (!files.length) return setError("Attach at least one file before submitting.");
    const { confirmed } = await confirm({ title: a.submission.submittedAt ? "Resubmit this assignment?" : "Submit this assignment?", description: <>You're submitting <strong>{files.length} file{files.length > 1 ? "s" : ""}</strong> for “{a.title}”. {a.submission.submittedAt ? "Your previous submission will be replaced." : "You can resubmit until it is graded."}</>, confirmLabel: "Submit" });
    if (confirmed) submit.mutate();
  };
  return (
    <>
      <Dialog open onOpenChange={(o) => !o && onClose()}>
        <DialogContent size="xl">
          <DialogHeader>
            <div className="flex flex-wrap items-center gap-2"><Badge variant="secondary"><span className={cn("size-2 rounded-full", subjectDot(a.subject))} /> {a.subject}</Badge><StatusBadge status={a.submission.status} />{a.submission.grade && <Badge variant="success">Grade {a.submission.grade}</Badge>}</div>
            <DialogTitle>{a.title}</DialogTitle>
            <DialogDescription className="flex flex-wrap gap-x-4 gap-y-1"><span className="flex items-center gap-1"><UserRound className="size-3.5" /> {a.teacherName}</span><span className="flex items-center gap-1"><CalendarClock className="size-3.5" /> Due {formatDate(a.dueDate, "EEE, dd MMM yyyy")}</span><span>{a.maxMarks} marks</span></DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="space-y-5">
              <section><h3 className="mb-1.5 text-sm font-semibold">Description</h3><p className="text-sm text-muted-foreground">{a.description}</p></section>
              <section><h3 className="mb-1.5 text-sm font-semibold">Instructions</h3><ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">{a.instructions.map((i) => <li key={i}>{i}</li>)}</ol></section>
              <section>
                <h3 className="mb-2 text-sm font-semibold">Attachments from teacher</h3>
                {a.attachments.map((f) => (
                  <div key={f.id} className="flex items-center gap-3 rounded-lg border px-3 py-2.5">
                    <FileText className="size-5 text-primary" /><span className="min-w-0 flex-1 truncate text-sm">{f.name}</span><span className="text-xs text-muted-foreground">{formatFileSize(f.size)}</span>
                    <Button size="sm" variant="ghost" onClick={() => setPreview(f)}><Eye /> Preview</Button>
                  </div>
                ))}
              </section>
              {done ? (
                <div className="flex flex-col items-center rounded-xl border border-success/30 bg-success/5 p-6 text-center animate-slide-up">
                  <CircleCheckBig className="size-10 text-success" />
                  <p className="mt-3 font-display text-lg font-semibold">Submission received</p>
                  <p className="mt-1 text-sm text-muted-foreground">Your teacher will review it soon. Confirmation ID: <code className="font-mono">{`SUB-${a.id.slice(-4).toUpperCase()}-${Date.now().toString().slice(-5)}`}</code></p>
                </div>
              ) : canSubmit ? (
                <section className="space-y-3 rounded-xl border bg-muted/20 p-4">
                  <h3 className="text-sm font-semibold">{a.submission.submittedAt ? "Resubmit your work" : "Upload your submission"}</h3>
                  <FileDropzone id="submission-files" value={files} onChange={(f) => { setFiles(f); setError(undefined); }} error={error} maxFiles={3} />
                  <div className="space-y-1.5"><Label htmlFor="sub-comment">Note to teacher (optional)</Label><Textarea id="sub-comment" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={500} placeholder="Anything your teacher should know…" className="min-h-20" /></div>
                </section>
              ) : null}
            </div>
            <aside className="space-y-4">
              {a.submission.status === "Graded" && (
                <div className="rounded-xl border border-success/30 bg-success/5 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-success">Teacher feedback</p>
                  <p className="mt-2 font-display text-3xl font-bold">{a.submission.marks}<span className="text-base font-medium text-muted-foreground">/{a.maxMarks}</span></p>
                  <p className="mt-2 flex gap-2 text-sm"><MessageSquareQuote className="size-4 shrink-0 text-success" /> {a.submission.feedback}</p>
                </div>
              )}
              <div className="rounded-xl border p-4">
                <p className="mb-3 flex items-center gap-2 text-sm font-semibold"><History className="size-4" /> Submission history</p>
                {a.submission.history.length === 0 ? <p className="text-sm text-muted-foreground">Not submitted yet.</p> : (
                  <ol className="relative space-y-4 border-l pl-4">
                    {a.submission.history.map((h, i) => (
                      <li key={i} className="relative"><span className="absolute -left-[21px] top-1 size-2.5 rounded-full bg-primary ring-4 ring-card" /><p className="text-sm font-medium">{h.action}</p><p className="text-xs text-muted-foreground">{formatDateTime(h.at)}</p></li>
                    ))}
                  </ol>
                )}
                {a.submission.files.length > 0 && (
                  <div className="mt-4 space-y-1.5 border-t pt-3">
                    <p className="text-xs font-semibold text-muted-foreground">Submitted files</p>
                    {a.submission.files.map((f) => <button key={f.id} type="button" onClick={() => setPreview(f)} className="flex w-full items-center gap-2 text-left text-sm text-primary hover:underline"><Paperclip className="size-3.5" /> <span className="truncate">{f.name}</span></button>)}
                  </div>
                )}
              </div>
            </aside>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>Close</Button>
            {canSubmit && !done && <Button onClick={onSubmit} loading={submit.isPending}><Send /> {a.submission.submittedAt ? "Resubmit" : "Submit assignment"}</Button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <AttachmentPreview file={preview} onClose={() => setPreview(null)} />
    </>
  );
}

export default function StudentAssignments() {
  const id = useStudentId();
  const query = useQuery({ queryKey: ["student-assignments", id], queryFn: () => services.students.getAssignments(id) });
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = React.useState<(typeof TABS)[number]>("All");
  const [q, setQ] = React.useState("");
  const [subject, setSubject] = React.useState("all");
  const openId = params.get("open");
  return (
    <>
      <PageHeader title="Assignments" description="Track, submit and review all your assignments in one place." />
      <QueryBoundary query={query} skeleton={<PageSkeleton variant="cards" stats={0} />}>
        {(list) => {
          const counts = Object.fromEntries(TABS.map((t) => [t, t === "All" ? list.length : list.filter((a) => a.submission.status === t).length]));
          const subjects = [...new Set(list.map((a) => a.subject))];
          const filtered = list.filter((a) => (tab === "All" || a.submission.status === tab) && (subject === "all" || a.subject === subject) && (!q || `${a.title} ${a.subject}`.toLowerCase().includes(q.toLowerCase())));
          const open = list.find((a) => a.id === openId) ?? null;
          return (
            <>
              <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
                  <TabsList>{TABS.map((t) => <TabsTrigger key={t} value={t}>{t} <Badge variant={tab === t ? "default" : "muted"} className="ml-0.5 px-1.5">{counts[t]}</Badge></TabsTrigger>)}</TabsList>
                </Tabs>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Select aria-label="Subject" value={subject} onValueChange={setSubject} options={[{ value: "all", label: "All subjects" }, ...subjects.map((s) => ({ value: s, label: s }))]} />
                  <SearchInput value={q} onChange={setQ} placeholder="Search assignments…" />
                </div>
              </div>
              {filtered.length === 0 ? <Card><EmptyState icon={ClipboardList} title="No assignments here" description="Try another tab or clear your search." /></Card> : (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {filtered.map((a) => (
                    <Card key={a.id} className="flex flex-col p-5 transition hover:-translate-y-0.5 hover:shadow-md">
                      <div className="flex items-center gap-2"><span className={cn("size-2 rounded-full", subjectDot(a.subject))} /><span className="text-xs font-medium text-muted-foreground">{a.subject}</span><span className="ml-auto"><StatusBadge status={a.submission.status} /></span></div>
                      <h3 className="mt-3 font-display font-semibold leading-snug">{a.title}</h3>
                      <p className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">{a.description}</p>
                      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                        <span className={cn("font-medium", a.submission.status === "Overdue" ? "text-destructive" : a.submission.status === "Pending" ? "text-[color-mix(in_oklch,var(--warning)_55%,var(--foreground))]" : "text-muted-foreground")}>{dueLabel(a)}</span>
                        <span className="text-muted-foreground">· {a.maxMarks} marks</span>
                        {a.submission.grade && <Badge variant="success" className="ml-auto">{a.submission.marks}/{a.maxMarks} · {a.submission.grade}</Badge>}
                      </div>
                      <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground"><Paperclip className="size-3.5" /> {a.attachments.length} attachment</p>
                      <div className="mt-auto pt-4">
                        <Button className="w-full" variant={a.submission.status === "Pending" || a.submission.status === "Overdue" ? "default" : "outline"} onClick={() => setParams({ open: a.id })}>
                          {a.submission.status === "Pending" || a.submission.status === "Overdue" ? <><Send /> Submit assignment</> : <><Eye /> View details</>}
                        </Button>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
              {open && <AssignmentDetail a={open} onClose={() => setParams({})} />}
            </>
          );
        }}
      </QueryBoundary>
    </>
  );
}
