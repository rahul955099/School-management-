import * as React from "react";
import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { CalendarCheck, CalendarX, Clock, Lock, UserCheck } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { EmptyState, PageSkeleton, QueryBoundary, TableSkeleton } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { DataTable } from "@/components/data-display/data-table";
import { AreaTrend, BarCompare } from "@/components/charts";
import { useCan } from "@/hooks";
import { services } from "@/services";
import { to12h } from "@/features/student/helpers";
import { AttendanceSheet } from "@/features/teacher/attendance";

function Overview() {
  const query = useQuery({ queryKey: ["attendance-overview"], queryFn: () => services.attendance.getSchoolOverview() });
  return (
    <QueryBoundary query={query} skeleton={<PageSkeleton />}>
      {(o) => (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <StatCard label="Present today" value={`${o.today.percentage}%`} icon={CalendarCheck} tone="emerald" hint={`${o.today.present} of ${o.today.total} students`} />
            <StatCard label="Absent today" value={o.today.absent} icon={CalendarX} tone="rose" />
            <StatCard label="Late arrivals" value={o.today.late} icon={Clock} tone="amber" />
            <StatCard label="Weekly average" value={`${o.weeklyAverage}%`} icon={UserCheck} tone="indigo" />
          </div>
          <div className="grid gap-6 xl:grid-cols-2">
            <Card><CardHeaderRow title="Attendance by grade" description="Today" /><CardContent><BarCompare data={o.byGrade} xKey="grade" series={[{ key: "percentage", label: "Attendance %" }]} yDomain={[50, 100]} formatter={(v) => `${v}%`} height={250} label="Attendance by grade" /></CardContent></Card>
            <Card><CardHeaderRow title="This week" description="Students vs teachers present (%)" /><CardContent><BarCompare data={o.weekly} xKey="day" series={[{ key: "students", label: "Students" }, { key: "teachers", label: "Teachers" }]} yDomain={[50, 100]} formatter={(v) => `${v}%`} height={250} label="Weekly attendance" /></CardContent></Card>
          </div>
          <Card><CardHeaderRow title="Monthly trend" /><CardContent><AreaTrend data={o.monthly} xKey="month" series={[{ key: "percentage", label: "Attendance %" }]} yDomain={[60, 100]} formatter={(v) => `${v}%`} height={220} label="Monthly attendance trend" /></CardContent></Card>
          <div className="grid gap-6 xl:grid-cols-2">
            <Card>
              <CardHeaderRow title="Below 75% attendance" description="Students at risk of not meeting the attendance requirement" />
              <CardContent>
                {o.lowAttendance.length === 0 ? <EmptyState icon={UserCheck} title="No students below 75%" /> : (
                  <ul className="divide-y">{o.lowAttendance.slice(0, 10).map((r) => (
                    <li key={r.student.id} className="flex items-center gap-3 py-2.5">
                      <Avatar name={r.student.name} size="sm" />
                      <div className="min-w-0 flex-1"><Link to={`/admin/students/${r.student.id}`} className="text-sm font-medium hover:underline">{r.student.name}</Link><p className="text-xs text-muted-foreground">{r.className} · Parent {r.student.guardians[0]?.name}</p></div>
                      <span className="font-semibold text-destructive">{r.percentage}%</span>
                    </li>
                  ))}</ul>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeaderRow title="Frequent late arrivals" description="This month" />
              <CardContent>
                {o.lateArrivals.length === 0 ? <EmptyState icon={Clock} title="No frequent late arrivals" /> : (
                  <ul className="divide-y">{o.lateArrivals.slice(0, 10).map((r) => (
                    <li key={r.student.id} className="flex items-center gap-3 py-2.5">
                      <Avatar name={r.student.name} size="sm" />
                      <div className="min-w-0 flex-1"><Link to={`/admin/students/${r.student.id}`} className="text-sm font-medium hover:underline">{r.student.name}</Link><p className="text-xs text-muted-foreground">{r.className}</p></div>
                      <span className="text-sm">{r.count} times</span>
                    </li>
                  ))}</ul>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </QueryBoundary>
  );
}

type StaffRow = { id: string; name: string; role: string; status: string; checkIn?: string };
function StaffAttendance() {
  const today = format(new Date(), "yyyy-MM-dd");
  const [date, setDate] = React.useState(today);
  const query = useQuery({ queryKey: ["staff-attendance", date], queryFn: () => services.attendance.getStaffAttendance(date) });
  const rows = (query.data ?? []) as StaffRow[];
  return (
    <div className="space-y-4">
      <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
        <div className="space-y-1.5"><Label htmlFor="sa-date">Date</Label><Input id="sa-date" type="date" max={today} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="w-48" /></div>
        <div className="flex gap-4 text-sm sm:ml-auto">
          {["Present", "Late", "Absent", "Medical Leave"].map((s) => <span key={s}><span className="font-semibold">{rows.filter((r) => r.status === s).length}</span> <span className="text-muted-foreground">{s.toLowerCase()}</span></span>)}
        </div>
      </Card>
      <Card className="p-4">
        <DataTable<StaffRow> data={query.data as StaffRow[] | undefined} loading={query.isPending} getRowId={(r) => r.id} caption="Staff attendance" searchText={(r) => `${r.name} ${r.role}`} searchPlaceholder="Search staff…" pageSize={15}
          columns={[
            { id: "name", header: "Name", sortValue: (r) => r.name, cell: (r) => <span className="flex items-center gap-2"><Avatar name={r.name} size="xs" /><span className="font-medium">{r.name}</span></span> },
            { id: "role", header: "Role", sortValue: (r) => r.role, cell: (r) => r.role, hideBelow: "md" },
            { id: "in", header: "Check-in", sortValue: (r) => r.checkIn ?? "", cell: (r) => (r.checkIn ? to12h(r.checkIn) : "—") },
            { id: "status", header: "Status", sortValue: (r) => r.status, cell: (r) => <StatusBadge status={r.status} /> },
          ]}
          filters={[{ id: "status", label: "Status", options: ["Present", "Late", "Absent", "Medical Leave"].map((s) => ({ value: s, label: s })), predicate: (r, v) => r.status === v }]}
          exportConfig={{ filename: `staff-attendance-${date}`, title: `Staff attendance — ${date}`, columns: [{ header: "Name", value: (r) => r.name }, { header: "Role", value: (r) => r.role }, { header: "Check-in", value: (r) => (r.checkIn ? to12h(r.checkIn) : "") }, { header: "Status", value: (r) => r.status }] }} />
      </Card>
    </div>
  );
}

function ClassRegister() {
  const can = useCan();
  const classesQ = useQuery({ queryKey: ["classes"], queryFn: () => services.admin.collections.classes.list() });
  const classes = [...(classesQ.data ?? [])].sort((a, b) => a.grade - b.grade || a.section.localeCompare(b.section));
  const today = format(new Date(), "yyyy-MM-dd");
  const [classId, setClassId] = React.useState("");
  const [date, setDate] = React.useState(today);
  const cid = classId || classes[0]?.id || "";
  if (classesQ.isPending) return <TableSkeleton />;
  return (
    <div className="space-y-4">
      <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
        <div className="space-y-1.5"><Label htmlFor="cr-class">Class</Label><Select id="cr-class" value={cid} onValueChange={setClassId} options={classes.map((c) => ({ value: c.id, label: c.name }))} className="w-56" /></div>
        <div className="space-y-1.5"><Label htmlFor="cr-date">Date</Label><Input id="cr-date" type="date" max={today} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="w-48" /></div>
      </Card>
      {!can("attendance.edit") ? (
        <Card><EmptyState icon={Lock} title="View only" description="Your role can view attendance reports but not edit class registers." /></Card>
      ) : new Date(`${date}T00:00:00`).getDay() === 0 ? (
        <Card><EmptyState icon={CalendarCheck} title="Sunday — no school" /></Card>
      ) : cid ? <AttendanceSheet key={`${cid}-${date}`} classId={cid} date={date} /> : null}
      {can("attendance.edit") && <p className="text-xs text-muted-foreground">Corrections made here are recorded in the audit log with your name.</p>}
    </div>
  );
}

export default function AdminAttendance() {
  const can = useCan();
  return (
    <>
      <PageHeader title="Attendance" description="School-wide attendance, staff attendance and class registers." actions={can("reports.view") ? <Button asChild variant="outline"><Link to="/admin/reports">Attendance reports</Link></Button> : undefined} />
      <Tabs defaultValue="overview">
        <TabsList className="mb-4"><TabsTrigger value="overview">Overview</TabsTrigger><TabsTrigger value="staff">Staff</TabsTrigger><TabsTrigger value="register">Class registers</TabsTrigger></TabsList>
        <TabsContent value="overview"><Overview /></TabsContent>
        <TabsContent value="staff"><StaffAttendance /></TabsContent>
        <TabsContent value="register"><ClassRegister /></TabsContent>
      </Tabs>
    </>
  );
}
