import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { ClipboardList, Eye, MessageSquareQuote } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState, PageSkeleton, QueryBoundary } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { SearchInput, subjectDot } from "@/components/common/misc";
import { services } from "@/services";
import { formatDate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Student, StudentAssignment } from "@/types";
import { ChildTabs, WithChild } from "./helpers";

const TABS = ["All", "Pending", "Submitted", "Graded", "Overdue"] as const;

function ChildAssignments({ student }: { student: Student }) {
  const query = useQuery({ queryKey: ["student-assignments", student.id], queryFn: () => services.students.getAssignments(student.id) });
  const [tab, setTab] = React.useState<(typeof TABS)[number]>("All");
  const [q, setQ] = React.useState("");
  const [open, setOpen] = React.useState<StudentAssignment | null>(null);
  return (
    <QueryBoundary query={query} skeleton={<PageSkeleton variant="table" stats={0} />}>
      {(list) => {
        const filtered = list.filter((a) => (tab === "All" || a.submission.status === tab) && (!q || `${a.title} ${a.subject}`.toLowerCase().includes(q.toLowerCase())));
        const graded = list.filter((a) => a.submission.marks !== undefined);
        const avg = graded.length ? Math.round(graded.reduce((s, a) => s + (a.submission.marks! / a.maxMarks) * 100, 0) / graded.length) : null;
        return (
          <>
            <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(["Pending", "Overdue", "Submitted", "Graded"] as const).map((s) => (
                <Card key={s} className="p-4"><p className="text-xs text-muted-foreground">{s}</p><p className="font-display text-2xl font-bold">{list.filter((a) => a.submission.status === s).length}</p></Card>
              ))}
            </div>
            <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}><TabsList>{TABS.map((t) => <TabsTrigger key={t} value={t}>{t}</TabsTrigger>)}</TabsList></Tabs>
              <div className="flex items-center gap-3">
                {avg !== null && <Badge variant="success">Average graded score {avg}%</Badge>}
                <SearchInput value={q} onChange={setQ} placeholder="Search…" />
              </div>
            </div>
            <Card>
              {filtered.length === 0 ? <EmptyState icon={ClipboardList} title="No assignments found" /> : (
                <ul className="divide-y">
                  {filtered.map((a) => (
                    <li key={a.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center">
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", subjectDot(a.subject))} />
                        <div className="min-w-0">
                          <p className="font-medium">{a.title}</p>
                          <p className="text-xs text-muted-foreground">{a.subject} · {a.teacherName} · Due {formatDate(a.dueDate, "EEE, dd MMM")}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 pl-5 sm:pl-0">
                        {a.submission.marks !== undefined && <Badge variant="success">{a.submission.marks}/{a.maxMarks}</Badge>}
                        <StatusBadge status={a.submission.status} />
                        <Button size="sm" variant="ghost" onClick={() => setOpen(a)}><Eye /> Details</Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
              <DialogContent size="md">
                {open && (
                  <>
                    <DialogHeader>
                      <DialogTitle>{open.title}</DialogTitle>
                      <DialogDescription>{open.subject} · {open.teacherName} · Due {formatDate(open.dueDate)}</DialogDescription>
                    </DialogHeader>
                    <DialogBody className="space-y-4 text-sm">
                      <p className="text-muted-foreground">{open.description}</p>
                      <div className="flex items-center gap-2"><span className="text-muted-foreground">Status:</span> <StatusBadge status={open.submission.status} />{open.submission.submittedAt && <span className="text-xs text-muted-foreground">submitted {formatDateTime(open.submission.submittedAt)}</span>}</div>
                      {open.submission.feedback && (
                        <div className="rounded-lg border border-success/30 bg-success/5 p-3">
                          <p className="font-semibold">{open.submission.marks}/{open.maxMarks} · Grade {open.submission.grade}</p>
                          <p className="mt-1 flex gap-2 text-muted-foreground"><MessageSquareQuote className="size-4 shrink-0 text-success" /> {open.submission.feedback}</p>
                        </div>
                      )}
                      <p className="text-xs text-muted-foreground">Submissions are made by {student.name.split(" ")[0]} from the student portal.</p>
                    </DialogBody>
                    <DialogFooter><Button variant="outline" onClick={() => setOpen(null)}>Close</Button></DialogFooter>
                  </>
                )}
              </DialogContent>
            </Dialog>
          </>
        );
      }}
    </QueryBoundary>
  );
}

export default function ParentAssignments() {
  return (
    <>
      <PageHeader title="Assignments & homework" description="Track what's due, what's submitted and teacher feedback." actions={<ChildTabs />} />
      <WithChild>{(child) => <ChildAssignments key={child.id} student={child} />}</WithChild>
    </>
  );
}
