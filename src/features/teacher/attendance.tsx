import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useBlocker, useSearchParams } from "react-router";
import { format } from "date-fns";
import { toast } from "sonner";
import { CalendarCheck, CheckCheck, History, RotateCcw, Save, Search, Users } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState, QueryBoundary, TableSkeleton } from "@/components/common/states";
import { useConfirm } from "@/components/common/confirm";
import { BarCompare } from "@/components/charts";
import { useUser } from "@/store/auth-store";
import { services } from "@/services";
import { exportToCsv } from "@/lib/export";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AttendanceSheetEntry, AttendanceStatus } from "@/types";
import { useTeacherClasses } from "./helpers";

const OPTIONS: { status: Exclude<AttendanceStatus, "Holiday">; short: string; cls: string }[] = [
  { status: "Present", short: "P", cls: "data-[on=true]:bg-success data-[on=true]:text-white data-[on=true]:border-success" },
  { status: "Absent", short: "A", cls: "data-[on=true]:bg-destructive data-[on=true]:text-white data-[on=true]:border-destructive" },
  { status: "Late", short: "L", cls: "data-[on=true]:bg-warning data-[on=true]:text-black data-[on=true]:border-warning" },
  { status: "Half Day", short: "½", cls: "data-[on=true]:bg-cyan data-[on=true]:text-white data-[on=true]:border-cyan" },
  { status: "Medical Leave", short: "M", cls: "data-[on=true]:bg-violet data-[on=true]:text-white data-[on=true]:border-violet" },
];

export function AttendanceSheet({ classId, date }: { classId: string; date: string }) {
  const user = useUser()!;
  const qc = useQueryClient();
  const confirm = useConfirm();
  const query = useQuery({ queryKey: ["attendance-sheet", classId, date], queryFn: () => services.attendance.getSheet(classId, date) });
  const [entries, setEntries] = React.useState<AttendanceSheetEntry[]>([]);
  const [q, setQ] = React.useState("");
  React.useEffect(() => { if (query.data) setEntries(query.data.entries); }, [query.data]);
  const dirty = !!query.data && JSON.stringify(entries) !== JSON.stringify(query.data.entries);

  // Warn about unsaved changes when navigating away.
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname);
  React.useEffect(() => {
    if (blocker.state !== "blocked") return;
    void confirm({ title: "Discard unsaved attendance?", description: "You have marked attendance that hasn't been saved.", confirmLabel: "Discard changes", tone: "destructive" }).then(({ confirmed }) => (confirmed ? blocker.proceed() : blocker.reset()));
  }, [blocker, confirm]);
  React.useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const save = useMutation({
    mutationFn: () => services.attendance.saveSheet(classId, date, entries, user.name),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["attendance-sheet", classId, date] }); qc.invalidateQueries({ queryKey: ["class-attendance-history", classId] }); toast.success("Attendance saved", { description: `${formatDate(date)} · parents of absent students will be notified.` }); },
    onError: (e) => toast.error("Couldn't save attendance", { description: (e as Error).message }),
  });
  const set = (id: string, status: AttendanceStatus | null) => setEntries((es) => es.map((e) => (e.studentId === id ? { ...e, status } : e)));
  const setRemark = (id: string, remark: string) => setEntries((es) => es.map((e) => (e.studentId === id ? { ...e, remark } : e)));
  const counts = OPTIONS.map((o) => ({ ...o, n: entries.filter((e) => e.status === o.status).length }));
  const unmarked = entries.filter((e) => !e.status).length;

  const onSave = async () => {
    if (unmarked) return toast.error(`${unmarked} student${unmarked > 1 ? "s are" : " is"} not marked`, { description: "Mark every student before saving, or use “Mark all present”." });
    const { confirmed } = await confirm({
      title: query.data?.submitted ? "Update saved attendance?" : "Submit attendance?",
      description: <>{counts.filter((c) => c.n).map((c) => `${c.n} ${c.status}`).join(" · ")} for {formatDate(date, "EEE, dd MMM yyyy")}.{query.data?.submitted ? " This change will be logged in the audit trail." : ""}</>,
      confirmLabel: "Save attendance",
    });
    if (confirmed) save.mutate();
  };

  if (query.isPending) return <TableSkeleton rows={10} />;
  if (query.isError) return <QueryBoundary query={query}>{() => null}</QueryBoundary>;
  const shown = entries.filter((e) => !q || e.studentName.toLowerCase().includes(q.toLowerCase()) || String(e.rollNo) === q.trim());
  return (
    <Card>
      <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center">
        <div className="flex flex-wrap gap-2">
          {counts.map((c) => <Badge key={c.status} variant="outline" className="gap-1.5"><span className="font-bold">{c.short}</span> {c.n}</Badge>)}
          {unmarked > 0 && <Badge variant="warning">{unmarked} unmarked</Badge>}
          {query.data?.submitted && <Badge variant="success">Saved{query.data.lastEditedBy ? ` by ${query.data.lastEditedBy}` : ""}</Badge>}
        </div>
        <div className="flex flex-1 flex-wrap items-center gap-2 lg:justify-end">
          <div className="relative w-full sm:w-56"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input aria-label="Find student" placeholder="Name or roll no." value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" /></div>
          <Button variant="outline" size="sm" onClick={() => setEntries((es) => es.map((e) => ({ ...e, status: e.status ?? "Present" })))}><CheckCheck /> Mark rest present</Button>
          <Button variant="outline" size="sm" onClick={() => setEntries((es) => es.map((e) => ({ ...e, status: "Present" })))}>All present</Button>
          <Button variant="ghost" size="sm" disabled={!dirty} onClick={() => setEntries(query.data!.entries)}><RotateCcw /> Reset</Button>
        </div>
      </div>
      {shown.length === 0 ? <EmptyState icon={Users} title="No students match" /> : (
        <ul className="divide-y">
          {shown.map((e) => (
            <li key={e.studentId} className={cn("flex flex-col gap-3 px-4 py-3 md:flex-row md:items-center", !e.status && "bg-warning/5")}>
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <span className="w-7 text-right text-sm tabular-nums text-muted-foreground">{e.rollNo}</span>
                <Avatar name={e.studentName} size="sm" />
                <span className="truncate font-medium">{e.studentName}</span>
              </div>
              <div role="radiogroup" aria-label={`Attendance for ${e.studentName}`} className="flex gap-1.5 pl-10 md:pl-0">
                {OPTIONS.map((o) => (
                  <button key={o.status} type="button" role="radio" aria-checked={e.status === o.status} aria-label={o.status} title={o.status} data-on={e.status === o.status}
                    onClick={() => set(e.studentId, e.status === o.status ? null : o.status)}
                    className={cn("flex size-9 items-center justify-center rounded-lg border text-sm font-semibold transition hover:bg-accent", o.cls)}>{o.short}</button>
                ))}
              </div>
              {e.status && e.status !== "Present" ? (
                <Input aria-label={`Remark for ${e.studentName}`} placeholder="Remark (optional)" maxLength={120} value={e.remark ?? ""} onChange={(ev) => setRemark(e.studentId, ev.target.value)} className="h-9 md:w-48" />
              ) : <span className="hidden md:block md:w-48" />}
            </li>
          ))}
        </ul>
      )}
      <div className="sticky bottom-0 flex flex-col gap-2 border-t bg-card/95 p-4 backdrop-blur sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted-foreground">{dirty ? "You have unsaved changes." : "All changes saved."} Legend: P Present · A Absent · L Late · ½ Half day · M Medical leave</p>
        <Button onClick={onSave} loading={save.isPending} disabled={!dirty && !!query.data?.submitted}><Save /> {query.data?.submitted ? "Update attendance" : "Save attendance"}</Button>
      </div>
    </Card>
  );
}

function HistoryTab({ classId, className }: { classId: string; className: string }) {
  const query = useQuery({ queryKey: ["class-attendance-history", classId, 30], queryFn: () => services.attendance.getClassHistory(classId, 30) });
  return (
    <QueryBoundary query={query}>
      {(h) => (
        <div className="space-y-6">
          <Card>
            <CardHeaderRow title="Attendance percentage" description="Last 30 school days" action={<Button size="sm" variant="outline" onClick={() => exportToCsv(`attendance-history-${className.replace(/\s+/g, "")}`, h, [{ header: "Date", value: (r) => formatDate(r.date) }, { header: "Present", value: (r) => r.present }, { header: "Late", value: (r) => r.late }, { header: "Absent", value: (r) => r.absent }, { header: "Total", value: (r) => r.total }])}>Export CSV</Button>} />
            <CardContent><BarCompare data={h.map((d) => ({ day: formatDate(d.date, "dd MMM"), pct: Math.round(((d.present + d.late) / Math.max(1, d.total)) * 100) }))} xKey="day" series={[{ key: "pct", label: "Attendance %" }]} yDomain={[0, 100]} formatter={(v) => `${v}%`} height={260} label="Attendance history" /></CardContent>
          </Card>
          <Card>
            <ul className="divide-y">
              {[...h].reverse().map((d) => (
                <li key={d.date} className="flex items-center gap-4 px-4 py-2.5 text-sm">
                  <span className="w-36 font-medium">{formatDate(d.date, "EEE, dd MMM")}</span>
                  <span className="text-success">{d.present} present</span><span className="text-[color-mix(in_oklch,var(--warning)_55%,var(--foreground))]">{d.late} late</span><span className="text-destructive">{d.absent} absent</span>
                  <span className="ml-auto text-muted-foreground">{Math.round(((d.present + d.late) / Math.max(1, d.total)) * 100)}%</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}
    </QueryBoundary>
  );
}

export default function TeacherAttendance() {
  const classes = useTeacherClasses();
  const [params, setParams] = useSearchParams();
  const today = format(new Date(), "yyyy-MM-dd");
  const unique = [...new Map((classes.data ?? []).map((c) => [c.id, c])).values()];
  const classId = params.get("class") ?? unique.find((c) => c.isClassTeacher)?.id ?? unique[0]?.id ?? "";
  const date = params.get("date") ?? today;
  const cls = unique.find((c) => c.id === classId);
  const update = (k: string, v: string) => setParams((p) => { const n = new URLSearchParams(p); n.set(k, v); return n; }, { replace: true });
  const day = new Date(`${date}T00:00:00`).getDay();
  return (
    <>
      <PageHeader title="Attendance" description="Mark daily attendance. Parents of absent students are notified automatically after saving." />
      <Card className="mb-5">
        <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-end">
          <div className="space-y-1.5"><Label htmlFor="att-class">Class</Label><Select id="att-class" value={classId} onValueChange={(v) => update("class", v)} options={unique.map((c) => ({ value: c.id, label: `${c.name}${c.isClassTeacher ? " (class teacher)" : ""}` }))} className="w-full sm:w-64" /></div>
          <div className="space-y-1.5"><Label htmlFor="att-date">Date</Label><Input id="att-date" type="date" max={today} value={date} onChange={(e) => e.target.value && e.target.value <= today && update("date", e.target.value)} className="w-full sm:w-48" /></div>
          {date !== today && <Button variant="ghost" onClick={() => update("date", today)}>Today</Button>}
        </CardContent>
      </Card>
      {!cls ? (classes.isPending ? <TableSkeleton /> : <Card><EmptyState icon={CalendarCheck} title="No classes assigned" /></Card>) : (
        <Tabs defaultValue="mark">
          <TabsList className="mb-4"><TabsTrigger value="mark"><CalendarCheck /> Mark attendance</TabsTrigger><TabsTrigger value="history"><History /> History</TabsTrigger></TabsList>
          <TabsContent value="mark">
            {day === 0 ? <Card><EmptyState icon={CalendarCheck} title="Sunday — no school" description="Choose a school day to mark attendance." /></Card> : <AttendanceSheet key={`${classId}-${date}`} classId={classId} date={date} />}
          </TabsContent>
          <TabsContent value="history"><HistoryTab classId={classId} className={cls.name} /></TabsContent>
        </Tabs>
      )}
    </>
  );
}
