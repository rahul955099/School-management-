import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { addMonths, eachDayOfInterval, endOfMonth, format, getDay, isAfter, isSameMonth, parseISO, startOfMonth, subMonths } from "date-fns";
import { CalendarCheck, CalendarX, ChevronLeft, ChevronRight, Clock, Download, Stethoscope } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { PageSkeleton, QueryBoundary } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { AreaTrend, Donut } from "@/components/charts";
import { services } from "@/services";
import { exportToCsv } from "@/lib/export";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AttendanceRecord, AttendanceStatus, Student } from "@/types";
import { ChildTabs, WithChild } from "./helpers";

export const ATTENDANCE_CELL: Record<AttendanceStatus, string> = {
  Present: "bg-success/15 text-[color-mix(in_oklch,var(--success)_80%,var(--foreground))]",
  Absent: "bg-destructive/15 text-destructive",
  Late: "bg-warning/20 text-[color-mix(in_oklch,var(--warning)_55%,var(--foreground))]",
  "Half Day": "bg-cyan/15 text-[color-mix(in_oklch,var(--cyan)_70%,var(--foreground))]",
  "Medical Leave": "bg-violet/15 text-violet",
  Holiday: "bg-muted text-muted-foreground",
};
const SHORT: Record<AttendanceStatus, string> = { Present: "P", Absent: "A", Late: "L", "Half Day": "½", "Medical Leave": "M", Holiday: "H" };

export function AttendanceCalendar({ records }: { records: AttendanceRecord[] }) {
  const today = new Date();
  const [month, setMonth] = React.useState(() => startOfMonth(today));
  const byDate = React.useMemo(() => new Map(records.map((r) => [r.date.slice(0, 10), r])), [records]);
  const earliest = React.useMemo(() => (records.length ? parseISO(records.reduce((min, r) => (r.date < min ? r.date : min), records[0]!.date)) : today), [records]);
  const days = eachDayOfInterval({ start: startOfMonth(month), end: endOfMonth(month) });
  const lead = (getDay(days[0]!) + 6) % 7; // Monday-first grid
  const canPrev = isAfter(month, startOfMonth(earliest));
  const canNext = !isSameMonth(month, today);
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <Button size="icon-sm" variant="outline" aria-label="Previous month" disabled={!canPrev} onClick={() => setMonth((m) => subMonths(m, 1))}><ChevronLeft /></Button>
        <p className="font-display font-semibold" aria-live="polite">{format(month, "MMMM yyyy")}</p>
        <Button size="icon-sm" variant="outline" aria-label="Next month" disabled={!canNext} onClick={() => setMonth((m) => addMonths(m, 1))}><ChevronRight /></Button>
      </div>
      <div className="grid grid-cols-7 gap-1.5 text-center" role="list" aria-label={`Attendance for ${format(month, "MMMM yyyy")}`}>
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="pb-1 text-[11px] font-semibold text-muted-foreground" aria-hidden>{d}</div>)}
        {Array.from({ length: lead }).map((_, i) => <div key={`l${i}`} aria-hidden />)}
        {days.map((d) => {
          const r = byDate.get(format(d, "yyyy-MM-dd"));
          const future = isAfter(d, today);
          return (
            <div key={d.toISOString()} role="listitem" title={r ? `${formatDate(d)}: ${r.status}${r.remark ? ` — ${r.remark}` : ""}` : formatDate(d)}
              aria-label={r ? `${formatDate(d)}: ${r.status}${r.remark ? `, ${r.remark}` : ""}` : `${formatDate(d)}${future ? ", upcoming" : ", no record"}`}
              className={cn("flex aspect-square flex-col items-center justify-center rounded-lg text-xs", r ? ATTENDANCE_CELL[r.status] : future ? "border border-dashed text-muted-foreground" : "text-muted-foreground", format(d, "yyyy-MM-dd") === format(today, "yyyy-MM-dd") && "ring-2 ring-primary")}>
              <span className="font-semibold">{format(d, "d")}</span>
              {r && <span className="text-[10px] font-bold leading-none">{SHORT[r.status]}</span>}
            </div>
          );
        })}
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
        {(Object.keys(SHORT) as AttendanceStatus[]).map((s) => <li key={s} className="flex items-center gap-1.5"><span className={cn("flex size-4 items-center justify-center rounded text-[9px] font-bold", ATTENDANCE_CELL[s])}>{SHORT[s]}</span>{s}</li>)}
      </ul>
    </div>
  );
}

export function AttendanceDetail({ student }: { student: Student }) {
  const query = useQuery({ queryKey: ["attendance", student.id], queryFn: () => services.students.getAttendance(student.id) });
  const [filter, setFilter] = React.useState<"all" | "absent">("absent");
  return (
    <QueryBoundary query={query} skeleton={<PageSkeleton />}>
      {({ records, summary }) => {
        const notable = records.filter((r) => r.status !== "Holiday" && (filter === "all" || r.status !== "Present")).slice(0, 40);
        return (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
              <StatCard label="Attendance rate" value={`${summary.percentage}%`} icon={CalendarCheck} tone={summary.percentage >= 85 ? "emerald" : summary.percentage >= 75 ? "amber" : "rose"} hint={`${summary.totalDays} working days`} />
              <StatCard label="Days absent" value={summary.absent} icon={CalendarX} tone="rose" />
              <StatCard label="Late arrivals" value={summary.late} icon={Clock} tone="amber" />
              <StatCard label="Medical leave" value={summary.medicalLeave} icon={Stethoscope} tone="violet" hint={`${summary.halfDay} half days`} />
            </div>
            <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
              <Card>
                <CardHeaderRow title="Monthly calendar" />
                <CardContent><AttendanceCalendar records={records} /></CardContent>
              </Card>
              <div className="space-y-6">
                <Card>
                  <CardHeaderRow title="Monthly trend" description="Attendance percentage by month" />
                  <CardContent><AreaTrend data={summary.monthly} xKey="month" series={[{ key: "percentage", label: "Attendance %" }]} yDomain={[50, 100]} formatter={(v) => `${v}%`} height={200} label="Monthly attendance trend" /></CardContent>
                </Card>
                <Card>
                  <CardHeaderRow title="Breakdown" />
                  <CardContent>
                    <Donut label="Attendance breakdown" height={200} centerValue={`${summary.percentage}%`} centerLabel="present"
                      data={[{ name: "Present", value: summary.present }, { name: "Late", value: summary.late }, { name: "Half day", value: summary.halfDay }, { name: "Medical leave", value: summary.medicalLeave }, { name: "Absent", value: summary.absent }]} />
                  </CardContent>
                </Card>
              </div>
            </div>
            <Card>
              <CardHeaderRow title="Attendance log" description={filter === "absent" ? "Absences, late arrivals and leave" : "All school days"}
                action={
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => setFilter(filter === "all" ? "absent" : "all")}>{filter === "all" ? "Show exceptions only" : "Show all days"}</Button>
                    <Button size="sm" variant="outline" onClick={() => exportToCsv(`attendance-${student.name.replace(/\s+/g, "-").toLowerCase()}`, records.filter((r) => r.status !== "Holiday"), [{ header: "Date", value: (r) => formatDate(r.date) }, { header: "Status", value: (r) => r.status }, { header: "Remark", value: (r) => r.remark ?? "" }])}><Download /> Export CSV</Button>
                  </div>
                } />
              <CardContent>
                {notable.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">No absences recorded — great attendance!</p> : (
                  <ul className="divide-y">
                    {notable.map((r) => (
                      <li key={r.date} className="flex items-center gap-3 py-2.5 text-sm">
                        <span className="w-32 shrink-0 font-medium">{formatDate(r.date, "EEE, dd MMM")}</span>
                        <StatusBadge status={r.status} />
                        <span className="min-w-0 flex-1 truncate text-muted-foreground">{r.remark}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        );
      }}
    </QueryBoundary>
  );
}

export default function ParentAttendance() {
  return (
    <>
      <PageHeader title="Attendance" description="Daily attendance, monthly trends and absence history." actions={<ChildTabs />} />
      <WithChild>{(child) => <AttendanceDetail key={child.id} student={child} />}</WithChild>
    </>
  );
}
