import * as React from "react";
import { Link, useNavigate } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { ArrowRight, BookOpenCheck, CalendarCheck, CalendarPlus, ClipboardCheck, GraduationCap, Mic, Sparkles, TrendingUp, TriangleAlert, Users, Wand2 } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/misc";
import { StatCard } from "@/components/common/stat-card";
import { EmptyState, PageSkeleton, QueryBoundary } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { subjectTone } from "@/components/common/misc";
import { BarCompare } from "@/components/charts";
import { services, type WeakStudent } from "@/services";
import { formatDate, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { slotStatus, to12h, useNow } from "@/features/student/helpers";
import { ScheduleMeetingDialog, useTeacherId } from "./helpers";

const QUICK_TOOLS = [
  { label: "Lesson plan", tool: "lesson-plan", icon: BookOpenCheck },
  { label: "Question paper", tool: "question-paper", icon: ClipboardCheck },
  { label: "MCQs", tool: "mcq", icon: Wand2 },
  { label: "Worksheet", tool: "worksheet", icon: GraduationCap },
];

export default function TeacherDashboard() {
  const id = useTeacherId();
  const navigate = useNavigate();
  const now = useNow();
  const query = useQuery({ queryKey: ["teacher-dashboard", id], queryFn: () => services.teachers.getDashboard(id) });
  const [ptm, setPtm] = React.useState<WeakStudent | null>(null);
  return (
    <QueryBoundary query={query} skeleton={<PageSkeleton />}>
      {(d) => {
        const live = d.todaySchedule.find((s) => slotStatus(s, now, true) === "live");
        const hour = now.getHours();
        return (
          <div className="space-y-6">
            <section className="brand-gradient relative overflow-hidden rounded-2xl p-6 text-white shadow-lg sm:p-8">
              <div className="grid-pattern absolute inset-0 opacity-70" aria-hidden />
              <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <p className="text-sm text-white/80">{format(now, "EEEE, dd MMMM yyyy")}</p>
                  <h1 className="font-display text-2xl font-bold sm:text-3xl">Good {hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening"}, {d.teacher.name.split(" ")[0]}</h1>
                  <p className="mt-1 text-sm text-white/85">{d.teacher.designation} · {d.teacher.subjects.join(", ")} · {d.totals.classes} classes · {d.totals.students} students</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" className="bg-white/15 text-white hover:bg-white/25" onClick={() => navigate("/teacher/ai-assistant")}><Mic /> Voice assistant</Button>
                  <Button variant="secondary" className="bg-white text-primary hover:bg-white/90" onClick={() => navigate("/teacher/attendance")}><CalendarCheck /> Take attendance</Button>
                </div>
              </div>
            </section>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard label="My students" value={d.totals.students} icon={Users} tone="indigo" hint={`Across ${d.totals.classes} classes`} to="/teacher/students" />
              <StatCard label="Average attendance" value={`${d.totals.averageAttendance}%`} icon={CalendarCheck} tone="emerald" to="/teacher/attendance" />
              <StatCard label="Average performance" value={`${d.totals.averagePerformance}%`} icon={TrendingUp} tone="violet" to="/teacher/performance" />
              <StatCard label="Pending evaluations" value={d.totals.pendingEvaluations} icon={ClipboardCheck} tone="amber" hint="Submissions to grade" to="/teacher/assignments" />
            </div>

            <div className="grid gap-6 xl:grid-cols-3">
              <Card className="xl:col-span-2">
                <CardHeaderRow title="Today's classes" description={live ? `Now teaching: ${live.subject} · ${live.className ?? ""}` : `${d.todaySchedule.length} periods today`} action={<Button asChild variant="ghost" size="sm"><Link to="/teacher/calendar">Calendar <ArrowRight /></Link></Button>} />
                <CardContent>
                  {d.todaySchedule.length === 0 ? <EmptyState icon={CalendarCheck} title="No classes today" /> : (
                    <ol className="grid gap-2 sm:grid-cols-2">
                      {d.todaySchedule.map((s) => {
                        const st = slotStatus(s, now, true);
                        return (
                          <li key={s.id} className={cn("flex items-center gap-3 rounded-xl border p-3", subjectTone(s.subject), st === "live" && "ring-2 ring-primary", st === "done" && "border-dashed")}>
                            <div className="flex size-9 items-center justify-center rounded-lg bg-white/70 font-display font-bold dark:bg-black/20">{s.period}</div>
                            <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{s.className ?? s.subject}</p><p className="text-xs opacity-80">{s.subject} · {s.room}</p></div>
                            <div className="text-right text-xs font-medium">{to12h(s.start)}{st === "live" && <Badge variant="solid" className="mt-1 block">Live</Badge>}{st === "done" && <Badge variant="muted" className="mt-1 block">Done</Badge>}</div>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </CardContent>
              </Card>
              <Card className="border-primary/25">
                <CardHeaderRow title={<span className="flex items-center gap-2"><Sparkles className="size-4 text-primary" /> Teaching assistant (demo)</span>} description="Drafts you review before use" />
                <CardContent className="grid grid-cols-2 gap-2">
                  {QUICK_TOOLS.map((t) => (
                    <Button key={t.tool} variant="outline" className="h-auto flex-col gap-1.5 py-4" onClick={() => navigate(`/teacher/ai-assistant?tool=${t.tool}`)}>
                      <t.icon className="size-5 text-primary" /> <span className="text-xs">{t.label}</span>
                    </Button>
                  ))}
                  <p className="col-span-2 mt-1 text-xs text-muted-foreground">All assistant output is a demo draft and must be reviewed by you before it is shared with students or parents.</p>
                </CardContent>
              </Card>
            </div>

            <div className="grid gap-6 xl:grid-cols-2">
              <Card>
                <CardHeaderRow title="Class performance" description="Average score and attendance by class" />
                <CardContent><BarCompare data={d.classPerformance} xKey="className" series={[{ key: "average", label: "Avg. score %" }, { key: "attendance", label: "Attendance %" }]} yDomain={[0, 100]} formatter={(v) => `${v}%`} height={250} label="Class performance" /></CardContent>
              </Card>
              <Card>
                <CardHeaderRow title={<span className="flex items-center gap-2"><TriangleAlert className="size-4 text-warning" /> Students who may need support</span>} description="Flagged from recent scores & attendance — please review" action={<Button asChild variant="ghost" size="sm"><Link to="/teacher/performance">All <ArrowRight /></Link></Button>} />
                <CardContent>
                  {d.weakStudents.length === 0 ? <EmptyState icon={Users} title="No students flagged" /> : (
                    <ul className="divide-y">
                      {d.weakStudents.slice(0, 5).map((w) => (
                        <li key={w.student.id} className="flex items-center gap-3 py-2.5">
                          <Avatar name={w.student.name} size="sm" />
                          <div className="min-w-0 flex-1">
                            <Link to={`/teacher/students/${w.student.id}`} className="text-sm font-medium hover:underline">{w.student.name}</Link>
                            <p className="truncate text-xs text-muted-foreground">{w.className} · {w.subject} avg {w.average}% · {w.reasons[0]}</p>
                          </div>
                          <StatusBadge status={w.risk} />
                          <Button size="sm" variant="outline" onClick={() => setPtm(w)}><CalendarPlus /> <span className="hidden sm:inline">PTM</span></Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </div>

            <div className="grid gap-6 xl:grid-cols-3">
              <Card>
                <CardHeaderRow title="Pending evaluations" action={<Button asChild variant="ghost" size="sm"><Link to="/teacher/assignments">Grade <ArrowRight /></Link></Button>} />
                <CardContent>
                  {d.pendingEvaluations.length === 0 ? <EmptyState icon={ClipboardCheck} title="All caught up" /> : (
                    <ul className="space-y-2.5">
                      {d.pendingEvaluations.slice(0, 5).map((a) => (
                        <li key={a.id}>
                          <Link to={`/teacher/assignments?open=${a.id}`} className="block rounded-lg border px-3 py-2.5 transition hover:bg-accent">
                            <p className="truncate text-sm font-medium">{a.title}</p>
                            <p className="text-xs text-muted-foreground">{a.className} · {a.submissionsCount}/{a.totalStudents} submitted · due {formatDate(a.dueDate, "dd MMM")}</p>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
              <Card>
                <CardHeaderRow title="Parent meetings" />
                <CardContent>
                  {d.meetings.length === 0 ? <EmptyState icon={Users} title="No meetings scheduled" /> : (
                    <ul className="space-y-2.5">
                      {d.meetings.slice(0, 5).map((m) => (
                        <li key={m.id} className="flex items-center gap-3">
                          <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{m.parentName} <span className="font-normal text-muted-foreground">({m.studentName})</span></p><p className="text-xs text-muted-foreground">{formatDate(m.preferredDate, "EEE, dd MMM")} · {m.preferredSlot}</p></div>
                          <StatusBadge status={m.status} />
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
              <Card>
                <CardHeaderRow title="Recent activity" />
                <CardContent>
                  <ol className="relative space-y-4 border-l pl-4">
                    {d.activities.slice(0, 6).map((a) => (
                      <li key={a.id} className="relative"><span className="absolute -left-[21px] top-1.5 size-2.5 rounded-full bg-primary ring-4 ring-card" /><p className="text-sm font-medium">{a.title}</p><p className="text-xs text-muted-foreground">{a.description} · {timeAgo(a.at)}</p></li>
                    ))}
                  </ol>
                </CardContent>
              </Card>
            </div>
            <ScheduleMeetingDialog target={ptm} onClose={() => setPtm(null)} />
          </div>
        );
      }}
    </QueryBoundary>
  );
}
