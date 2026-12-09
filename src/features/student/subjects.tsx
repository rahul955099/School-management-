import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { BookOpenCheck, CircleCheck, Circle, Download, FileText, Link2, PlayCircle, Presentation, Sparkles, UserRound } from "lucide-react";
import { useNavigate } from "react-router";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/misc";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState, PageSkeleton, QueryBoundary } from "@/components/common/states";
import { SearchInput, subjectDot, subjectTone } from "@/components/common/misc";
import { services } from "@/services";
import { formatDate, formatFileSize } from "@/lib/format";
import { downloadTextFile } from "@/lib/export";
import { cn } from "@/lib/utils";
import type { StudyMaterial, SubjectProgress } from "@/types";
import { useStudentId } from "./helpers";

const MATERIAL_ICON = { PDF: FileText, Video: PlayCircle, Link: Link2, Worksheet: BookOpenCheck, Slides: Presentation } as const;

function downloadMaterial(m: StudyMaterial) {
  if (m.type === "Video" || m.type === "Link") {
    toast.info("Opening resource", { description: "Sample resource — no external link in development data." });
    return;
  }
  downloadTextFile(`${m.title.replace(/[^\w]+/g, "_")}.txt`, `${m.subject} · ${m.chapter}\n${m.title}\n\nSample study material (development data).`);
  toast.success("Download started", { description: m.title });
}

function SubjectDialog({ s, materials, onClose }: { s: SubjectProgress | null; materials: StudyMaterial[]; onClose: () => void }) {
  const navigate = useNavigate();
  if (!s) return null;
  const mats = materials.filter((m) => m.subject === s.subject);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><span className={cn("size-2.5 rounded-full", subjectDot(s.subject))} /> {s.subject}</DialogTitle>
          <DialogDescription className="flex items-center gap-1"><UserRound className="size-3.5" /> {s.teacherName} · Currently: {s.currentTopic}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-5">
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-lg border p-3"><p className="font-display text-2xl font-bold">{s.progress}%</p><p className="text-xs text-muted-foreground">Syllabus</p></div>
            <div className="rounded-lg border p-3"><p className="font-display text-2xl font-bold">{s.averageScore}%</p><p className="text-xs text-muted-foreground">Avg. score</p></div>
            <div className="rounded-lg border p-3"><p className="font-display text-2xl font-bold">{s.classesAttended}/{s.classesTotal}</p><p className="text-xs text-muted-foreground">Classes</p></div>
          </div>
          <section>
            <h3 className="mb-2 text-sm font-semibold">Chapters</h3>
            <ul className="grid gap-1.5 sm:grid-cols-2">
              {s.chaptersCompleted.map((c) => <li key={c} className="flex items-center gap-2 text-sm"><CircleCheck className="size-4 text-success" /> {c}</li>)}
              {s.chaptersRemaining.map((c) => <li key={c} className={cn("flex items-center gap-2 text-sm text-muted-foreground", c === s.currentTopic && "font-medium text-foreground")}><Circle className="size-4" /> {c}{c === s.currentTopic && <Badge variant="default" className="ml-1">Now</Badge>}</li>)}
            </ul>
          </section>
          <section>
            <h3 className="mb-2 text-sm font-semibold">Study materials</h3>
            {mats.length === 0 ? <p className="text-sm text-muted-foreground">No materials uploaded yet.</p> : (
              <ul className="divide-y rounded-lg border">
                {mats.map((m) => {
                  const Icon = MATERIAL_ICON[m.type];
                  return (
                    <li key={m.id} className="flex items-center gap-3 px-3 py-2.5">
                      <Icon className="size-4.5 text-primary" />
                      <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{m.title}</p><p className="text-xs text-muted-foreground">{m.chapter} · {m.type}{m.size ? ` · ${formatFileSize(m.size)}` : ""} · {formatDate(m.uploadedAt)}</p></div>
                      <Button size="icon-sm" variant="ghost" aria-label={`Download ${m.title}`} onClick={() => downloadMaterial(m)}><Download /></Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Close</Button>
          <Button variant="gradient" onClick={() => navigate(`/student/mock-tests?subject=${encodeURIComponent(s.subject)}`)}><Sparkles /> Practice with a mock test</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function StudentSubjects() {
  const id = useStudentId();
  const subjects = useQuery({ queryKey: ["student-subjects", id], queryFn: () => services.students.getSubjects(id) });
  const materials = useQuery({ queryKey: ["student-materials", id], queryFn: () => services.students.getMaterials(id) });
  const [open, setOpen] = React.useState<SubjectProgress | null>(null);
  const [q, setQ] = React.useState("");
  return (
    <>
      <PageHeader title="My subjects" description="Syllabus progress, teachers and study materials for each subject." />
      <QueryBoundary query={subjects} skeleton={<PageSkeleton variant="cards" stats={0} />}>
        {(list) => (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {list.map((s) => (
                <Card key={s.subject} className="flex flex-col overflow-hidden">
                  <div className={cn("border-b px-5 py-4", subjectTone(s.subject))}>
                    <p className="font-display text-lg font-semibold">{s.subject}</p>
                    <p className="flex items-center gap-1 text-sm opacity-85"><UserRound className="size-3.5" /> {s.teacherName}</p>
                  </div>
                  <CardContent className="flex flex-1 flex-col gap-3 p-5">
                    <div>
                      <div className="mb-1.5 flex justify-between text-sm"><span className="text-muted-foreground">Syllabus covered</span><span className="font-semibold">{s.progress}%</span></div>
                      <Progress value={s.progress} aria-label={`${s.subject} syllabus progress`} />
                    </div>
                    <p className="text-sm"><span className="text-muted-foreground">Current topic: </span><span className="font-medium">{s.currentTopic}</span></p>
                    <div className="flex gap-4 text-sm"><span><span className="font-semibold">{s.averageScore}%</span> <span className="text-muted-foreground">avg</span></span><span><span className="font-semibold">{s.chaptersCompleted.length}/{s.chaptersCompleted.length + s.chaptersRemaining.length}</span> <span className="text-muted-foreground">chapters</span></span></div>
                    <Button variant="outline" className="mt-auto" onClick={() => setOpen(s)}>View chapters & materials</Button>
                  </CardContent>
                </Card>
              ))}
            </div>
            <Card className="mt-6">
              <CardHeaderRow title="All study materials" description="Notes, worksheets and videos shared by your teachers" action={<SearchInput value={q} onChange={setQ} placeholder="Search materials…" />} />
              <CardContent>
                <QueryBoundary query={materials}>
                  {(mats) => {
                    const f = mats.filter((m) => !q || `${m.title} ${m.subject} ${m.chapter}`.toLowerCase().includes(q.toLowerCase()));
                    return f.length === 0 ? <EmptyState icon={FileText} title="No materials found" /> : (
                      <ul className="grid gap-2 md:grid-cols-2">
                        {f.map((m) => {
                          const Icon = MATERIAL_ICON[m.type];
                          return (
                            <li key={m.id} className="flex items-center gap-3 rounded-lg border px-3 py-2.5">
                              <div className={cn("flex size-9 items-center justify-center rounded-lg", subjectTone(m.subject))}><Icon className="size-4" /></div>
                              <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{m.title}</p><p className="truncate text-xs text-muted-foreground">{m.subject} · {m.chapter}</p></div>
                              <Button size="icon-sm" variant="ghost" aria-label={`Download ${m.title}`} onClick={() => downloadMaterial(m)}><Download /></Button>
                            </li>
                          );
                        })}
                      </ul>
                    );
                  }}
                </QueryBoundary>
              </CardContent>
            </Card>
            {open && <SubjectDialog s={open} materials={materials.data ?? []} onClose={() => setOpen(null)} />}
          </>
        )}
      </QueryBoundary>
    </>
  );
}
