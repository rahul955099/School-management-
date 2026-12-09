import * as React from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, CalendarCheck, ClipboardList, Megaphone, ShieldAlert, TrendingUp, Users } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, Progress } from "@/components/ui/misc";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { EmptyState, PageSkeleton, QueryBoundary } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { DataTable, type Column } from "@/components/data-display/data-table";
import { BarCompare } from "@/components/charts";
import { services } from "@/services";
import { formatDate } from "@/lib/format";
import type { Student } from "@/types";
import { useTeacherClasses, useTeacherId } from "./helpers";
import { AnnouncementDialog } from "./classes";

const rosterColumns: Column<Student>[] = [
  { id: "roll", header: "Roll", cell: (s) => s.rollNo, sortValue: (s) => s.rollNo, className: "w-16" },
  { id: "name", header: "Student", cell: (s) => <span className="flex items-center gap-2"><Avatar name={s.name} size="xs" /> <span className="font-medium">{s.name}</span></span>, sortValue: (s) => s.name },
  { id: "att", header: "Attendance", cell: (s) => <span className={s.attendancePct < 75 ? "font-medium text-destructive" : ""}>{s.attendancePct}%</span>, sortValue: (s) => s.attendancePct },
  { id: "gpa", header: "GPA", cell: (s) => s.gpa.toFixed(1), sortValue: (s) => s.gpa, hideBelow: "sm" },
  { id: "guardian", header: "Parent", cell: (s) => s.guardians[0]?.name ?? "—", hideBelow: "md" },
  { id: "status", header: "Status", cell: (s) => <StatusBadge status={s.status} />, hideBelow: "lg" },
];

export default function ClassDetail() {
  const { classId = "" } = useParams();
  const teacherId = useTeacherId();
  const navigate = useNavigate();
  const classes = useTeacherClasses();
  const [announce, setAnnounce] = React.useState(false);
  const mine = classes.data?.filter((c) => c.id === classId) ?? [];
  const cls = mine[0];
  const roster = useQuery({ queryKey: ["roster", classId], queryFn: () => services.teachers.getClassRoster(classId), enabled: !!cls });
  const history = useQuery({ queryKey: ["class-attendance-history", classId], queryFn: () => services.attendance.getClassHistory(classId, 14), enabled: !!cls });
  const assignments = useQuery({ queryKey: ["class-assignments", classId], queryFn: () => services.assignments.listByClass(classId), enabled: !!cls });
  const weak = useQuery({ queryKey: ["weak-students", teacherId, classId], queryFn: () => services.teachers.getWeakStudents(teacherId, classId), enabled: !!cls });

  if (classes.isPending) return <PageSkeleton />;
  if (!cls) {
    return (
      <Card>
        <EmptyState icon={ShieldAlert} title="Class not available" description="This class isn't assigned to you, or it doesn't exist." action={<Button asChild variant="outline"><Link to="/teacher/classes">Back to my classes</Link></Button>} />
      </Card>
    );
  }
  return (
    <>
      <Link to="/teacher/classes" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> My classes</Link>
      <PageHeader title={cls.name} description={`${mine.map((m) => m.subject).join(", ")} · Room ${cls.room}${cls.isClassTeacher ? " · You are the class teacher" : ""}`}
        actions={<>
          <Button variant="outline" onClick={() => setAnnounce(true)}><Megaphone /> Announcement</Button>
          <Button onClick={() => navigate(`/teacher/attendance?class=${cls.id}`)}><CalendarCheck /> Take attendance</Button>
        </>} />
      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Students" value={cls.studentCount} icon={Users} tone="indigo" hint={`Capacity ${cls.capacity}`} />
        <StatCard label="Avg. attendance" value={`${cls.averageAttendance}%`} icon={CalendarCheck} tone="emerald" />
        <StatCard label="Avg. score" value={`${cls.averageScore}%`} icon={TrendingUp} tone="violet" />
        <StatCard label="Syllabus" value={`${cls.syllabusProgress}%`} icon={ClipboardList} tone="amber" hint="Completed" />
      </div>
      <Tabs defaultValue="students">
        <TabsList className="mb-4">
          <TabsTrigger value="students">Students</TabsTrigger>
          <TabsTrigger value="attendance">Attendance</TabsTrigger>
          <TabsTrigger value="assignments">Assignments</TabsTrigger>
          <TabsTrigger value="support">Needs support {weak.data?.length ? <Badge variant="warning" className="ml-1 px-1.5">{weak.data.length}</Badge> : null}</TabsTrigger>
        </TabsList>
        <TabsContent value="students">
          <Card className="p-4">
            <DataTable data={roster.data} loading={roster.isPending} columns={rosterColumns} getRowId={(s) => s.id} searchText={(s) => `${s.name} ${s.rollNo} ${s.admissionNo}`} searchPlaceholder="Search by name or roll no…"
              onRowClick={(s) => navigate(`/teacher/students/${s.id}`)} defaultSort={{ id: "roll", dir: "asc" }} caption={`Students of ${cls.name}`}
              exportConfig={{ filename: `${cls.name.replace(/\s+/g, "")}-roster`, title: `${cls.name} — class roster`, columns: [{ header: "Roll", value: (s) => s.rollNo }, { header: "Name", value: (s) => s.name }, { header: "Admission no.", value: (s) => s.admissionNo }, { header: "Attendance %", value: (s) => s.attendancePct }, { header: "GPA", value: (s) => s.gpa }, { header: "Parent", value: (s) => s.guardians[0]?.name ?? "" }] }} />
          </Card>
        </TabsContent>
        <TabsContent value="attendance">
          <Card>
            <CardHeaderRow title="Last 14 school days" description="Students present, late and absent each day" />
            <CardContent>
              <QueryBoundary query={history}>
                {(h) => <BarCompare data={h.map((d) => ({ ...d, day: formatDate(d.date, "dd MMM") }))} xKey="day" stacked series={[{ key: "present", label: "Present" }, { key: "late", label: "Late", color: "var(--chart-5)" }, { key: "absent", label: "Absent", color: "var(--destructive)" }]} height={280} label="Daily attendance" />}
              </QueryBoundary>
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="assignments">
          <QueryBoundary query={assignments}>
            {(list) => list.length === 0 ? <Card><EmptyState icon={ClipboardList} title="No assignments for this class" action={<Button asChild><Link to="/teacher/assignments?new=1">Create assignment</Link></Button>} /></Card> : (
              <div className="grid gap-3 md:grid-cols-2">
                {list.map((a) => (
                  <Card key={a.id} className="p-4">
                    <div className="flex items-start gap-2"><p className="flex-1 font-medium">{a.title}</p><Badge variant="muted">{a.subject}</Badge></div>
                    <p className="mt-1 text-xs text-muted-foreground">Due {formatDate(a.dueDate)} · {a.maxMarks} marks</p>
                    <div className="mt-3 flex items-center gap-3"><Progress value={(a.submissionsCount / Math.max(1, a.totalStudents)) * 100} className="h-1.5" aria-label="Submissions" /><span className="shrink-0 text-xs text-muted-foreground">{a.submissionsCount}/{a.totalStudents}</span></div>
                    {a.teacherId === teacherId && <Button asChild size="sm" variant="ghost" className="-ml-2 mt-2"><Link to={`/teacher/assignments?open=${a.id}`}>Review submissions</Link></Button>}
                  </Card>
                ))}
              </div>
            )}
          </QueryBoundary>
        </TabsContent>
        <TabsContent value="support">
          <QueryBoundary query={weak}>
            {(list) => list.length === 0 ? <Card><EmptyState icon={Users} title="No students flagged" description="Everyone in this class is on track based on recent data." /></Card> : (
              <Card>
                <ul className="divide-y">
                  {list.map((w) => (
                    <li key={w.student.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center">
                      <Avatar name={w.student.name} size="sm" />
                      <div className="min-w-0 flex-1"><Link to={`/teacher/students/${w.student.id}`} className="font-medium hover:underline">{w.student.name}</Link><p className="text-xs text-muted-foreground">{w.reasons.join(" · ")}</p></div>
                      <span className="text-sm">Avg {w.average}% · Att. {w.attendancePct}%</span>
                      <StatusBadge status={w.risk} />
                    </li>
                  ))}
                </ul>
                <p className="border-t px-4 py-3 text-xs text-muted-foreground">Flags are AI estimates from recent scores and attendance. Use your professional judgement — no action is taken automatically.</p>
              </Card>
            )}
          </QueryBoundary>
        </TabsContent>
      </Tabs>
      <AnnouncementDialog classes={[cls]} open={announce} onClose={() => setAnnounce(false)} />
    </>
  );
}
