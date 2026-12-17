import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { ArrowRight, BookOpen, CalendarCheck, CalendarClock, ClipboardList, HeartPulse, IndianRupee, Info, MessageSquare, Sparkles, TrendingUp, Video } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, Progress } from "@/components/ui/misc";
import { StatCard } from "@/components/common/stat-card";
import { EmptyState, PageSkeleton, QueryBoundary } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { subjectDot } from "@/components/common/misc";
import { BarCompare, LineTrend } from "@/components/charts";
import { useUser } from "@/store/auth-store";
import { services } from "@/services";
import { formatDate, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ChildTabs, WithChild } from "./helpers";

export default function ParentDashboard() {
  return <WithChild>{(child) => <Dashboard childId={child.id} />}</WithChild>;
}

function Dashboard({ childId }: { childId: string }) {
  const user = useUser();
  const query = useQuery({ queryKey: ["parent-dashboard", childId], queryFn: () => services.students.getParentDashboard(childId) });
  return (
    <QueryBoundary query={query} skeleton={<PageSkeleton />}>
      {(d) => {
        const first = d.student.name.split(" ")[0];
        const pendingFees = d.fees.pending;
        const upcomingMeeting = d.meetings.find((m) => m.status === "Confirmed" || m.status === "Requested");
        return (
          <div className="space-y-6">
            <section className="brand-gradient relative overflow-hidden rounded-2xl p-6 text-white shadow-lg sm:p-8">
              <div className="grid-pattern absolute inset-0 opacity-70" aria-hidden />
              <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex items-center gap-4">
                  <Avatar name={d.student.name} size="lg" className="ring-4 ring-white/25" />
                  <div>
                    <p className="text-sm text-white/80">Welcome back, {user?.name.split(" ")[0]} · {format(new Date(), "EEEE, dd MMMM")}</p>
                    <h1 className="font-display text-2xl font-bold sm:text-3xl">{d.student.name}</h1>
                    <p className="mt-1 text-sm text-white/85">Grade {d.student.grade}-{d.student.section} · Roll No. {d.student.rollNo} · Adm. {d.student.admissionNo}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button asChild variant="secondary" size="sm" className="bg-white/15 text-white hover:bg-white/25"><Link to="/parent/messages"><MessageSquare /> Message teacher</Link></Button>
                  <Button asChild variant="secondary" size="sm" className="bg-white text-primary hover:bg-white/90"><Link to="/parent/fees"><IndianRupee /> Pay fees</Link></Button>
                </div>
              </div>
            </section>

            <ChildTabs />

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard label="Attendance" value={`${d.attendance.percentage}%`} icon={CalendarCheck} tone="emerald" hint={`${d.attendance.absent} absences this year`} to="/parent/attendance" />
              <StatCard label="Overall score" value={`${d.performance.overall}%`} icon={TrendingUp} tone="indigo" hint={`Class average ${d.performance.classAverage}% · Rank ${d.performance.rank}/${d.performance.classSize}`} to="/parent/performance" />
              <StatCard label="Pending assignments" value={d.pendingAssignments.length} icon={ClipboardList} tone="amber" hint={d.pendingAssignments[0] ? `Next: ${d.pendingAssignments[0].subject}` : "All submitted"} to="/parent/assignments" />
              <StatCard label="Fees pending" value={pendingFees > 0 ? formatINR(pendingFees) : "Nil"} icon={IndianRupee} tone={pendingFees > 0 ? "rose" : "emerald"} hint={d.fees.nextDue ? `Due ${formatDate(d.fees.nextDue.dueDate)}` : "All dues cleared"} to="/parent/fees" />
            </div>

            <div className="grid gap-6 xl:grid-cols-3">
              <Card className="xl:col-span-2">
                <CardHeaderRow title="Academic progress" description={`${first}'s scores compared with the class average`} action={<Button asChild variant="ghost" size="sm"><Link to="/parent/performance">Full report <ArrowRight /></Link></Button>} />
                <CardContent>
                  <LineTrend data={d.performance.trend} xKey="test" series={[{ key: "score", label: first ?? "Score" }, { key: "classAverage", label: "Class average" }]} dashedKeys={["classAverage"]} yDomain={[0, 100]} formatter={(v) => `${v}%`} label="Score trend" height={240} />
                </CardContent>
              </Card>
              <Card className="border-primary/25">
                <CardHeaderRow title={<span className="flex items-center gap-2"><Sparkles className="size-4 text-primary" /> Suggestions (demo)</span>} description="Suggestions to support learning at home" />
                <CardContent className="space-y-3">
                  {d.recommendations.slice(0, 3).map((r) => (
                    <div key={r.id} className="rounded-lg border p-3">
                      <p className="text-sm font-medium">{r.title}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">{r.description}</p>
                    </div>
                  ))}
                  <div className="rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
                    <p className="flex items-center gap-1.5 font-medium text-foreground"><Info className="size-3.5" /> Estimated next-term range: {d.performance.prediction.expectedRange[0]}–{d.performance.prediction.expectedRange[1]}%</p>
                    <p className="mt-1">This is an estimate based on recent trends ({Math.round(d.performance.prediction.confidence * 100)}% confidence), not a prediction of your child's ability. Please discuss it with the class teacher.</p>
                  </div>
                  <Button asChild variant="outline" size="sm" className="w-full"><Link to="/parent/ai-assistant"><Sparkles /> Ask the assistant (demo)</Link></Button>
                </CardContent>
              </Card>
            </div>

            <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
              <Card>
                <CardHeaderRow title="Subject performance" description="Latest assessment" />
                <CardContent>
                  <BarCompare data={d.subjectPerformance} xKey="subject" series={[{ key: "score", label: first ?? "Score" }, { key: "classAverage", label: "Class average" }]} yDomain={[0, 100]} formatter={(v) => `${v}%`} height={240} label="Subject performance" />
                </CardContent>
              </Card>
              <Card>
                <CardHeaderRow title="Upcoming exams" action={<Button asChild variant="ghost" size="sm"><Link to="/parent/exams-events">View all <ArrowRight /></Link></Button>} />
                <CardContent>
                  {d.upcomingExams.length === 0 ? <EmptyState icon={BookOpen} title="No upcoming exams" /> : (
                    <ul className="space-y-2.5">
                      {d.upcomingExams.slice(0, 4).map((e) => (
                        <li key={e.id} className="flex items-center gap-3 rounded-lg border px-3 py-2.5">
                          <div className="flex size-11 shrink-0 flex-col items-center justify-center rounded-lg bg-primary/10 text-primary"><span className="text-[10px] font-semibold uppercase">{formatDate(e.date, "MMM")}</span><span className="font-display text-base font-bold leading-none">{formatDate(e.date, "dd")}</span></div>
                          <div className="min-w-0 flex-1"><p className="flex items-center gap-1.5 text-sm font-medium"><span className={cn("size-2 rounded-full", subjectDot(e.subject))} /> {e.subject}</p><p className="truncate text-xs text-muted-foreground">{e.name} · {e.maxMarks} marks</p></div>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
              <Card>
                <CardHeaderRow title="This week's attendance" />
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-6 gap-1.5">
                    {d.attendance.week.map((w) => (
                      <div key={w.date} className="text-center">
                        <p className="text-[11px] font-medium text-muted-foreground">{w.day.slice(0, 3)}</p>
                        <div className={cn("mt-1 rounded-md py-2 text-xs font-semibold", w.status === "Present" ? "bg-success/12 text-success" : w.status === "Absent" ? "bg-destructive/12 text-destructive" : w.status === "Holiday" ? "bg-muted text-muted-foreground" : "bg-warning/18 text-[color-mix(in_oklch,var(--warning)_55%,var(--foreground))]")} title={w.status}>
                          {w.status === "Present" ? "P" : w.status === "Absent" ? "A" : w.status === "Late" ? "L" : w.status === "Holiday" ? "–" : w.status === "Half Day" ? "½" : "M"}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between text-sm"><span className="text-muted-foreground">Year to date</span><span className="font-semibold">{d.attendance.percentage}%</span></div>
                    <Progress value={d.attendance.percentage} aria-label="Attendance year to date" />
                    {d.attendance.percentage < 75 && <p className="mt-2 text-xs text-destructive">Below the 75% minimum attendance requirement.</p>}
                  </div>
                  <div className="flex items-center gap-3 rounded-lg border p-3">
                    <HeartPulse className="size-5 text-rose-500" />
                    <div className="min-w-0 flex-1 text-sm"><p className="font-medium">Health record</p><p className="text-xs text-muted-foreground">{d.health ? `Last check-up ${formatDate(d.health.lastCheckup)}` : "No record on file"}</p></div>
                    <Button asChild size="sm" variant="ghost"><Link to="/parent/health">View</Link></Button>
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeaderRow title="Pending assignments" action={<Button asChild variant="ghost" size="sm"><Link to="/parent/assignments">View all <ArrowRight /></Link></Button>} />
                <CardContent>
                  {d.pendingAssignments.length === 0 ? <EmptyState icon={ClipboardList} title={`${first} is all caught up`} /> : (
                    <ul className="divide-y">
                      {d.pendingAssignments.slice(0, 4).map((a) => (
                        <li key={a.id} className="flex items-center gap-3 py-2.5">
                          <span className={cn("size-2 shrink-0 rounded-full", subjectDot(a.subject))} />
                          <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{a.title}</p><p className="text-xs text-muted-foreground">{a.subject} · Due {formatDate(a.dueDate, "dd MMM")}</p></div>
                          <StatusBadge status={a.submission.status} />
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
              <Card>
                <CardHeaderRow title="Meetings & events" action={<Button asChild variant="ghost" size="sm"><Link to="/parent/messages?tab=meetings">Request meeting <ArrowRight /></Link></Button>} />
                <CardContent className="space-y-3">
                  {upcomingMeeting && (
                    <div className="flex items-start gap-3 rounded-lg border border-primary/30 bg-primary/5 p-3">
                      <Video className="mt-0.5 size-5 text-primary" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">Meeting with {upcomingMeeting.teacherName}</p>
                        <p className="text-xs text-muted-foreground">{formatDate(upcomingMeeting.preferredDate, "EEE, dd MMM")} · {upcomingMeeting.preferredSlot} · {upcomingMeeting.mode}</p>
                        {upcomingMeeting.initiatedBy !== "Parent" && <p className="mt-1 text-xs text-muted-foreground">Suggested by {upcomingMeeting.initiatedBy === "System" ? "the school (attendance/performance alert)" : "the teacher"}: {upcomingMeeting.reason}</p>}
                      </div>
                      <StatusBadge status={upcomingMeeting.status} />
                    </div>
                  )}
                  {d.events.slice(0, 4).map((e) => (
                    <div key={e.id} className="flex items-center gap-3">
                      <CalendarClock className="size-4 text-muted-foreground" />
                      <p className="min-w-0 flex-1 truncate text-sm">{e.title}</p>
                      <Badge variant="muted">{formatDate(e.date, "dd MMM")}</Badge>
                    </div>
                  ))}
                  {!upcomingMeeting && d.events.length === 0 && <EmptyState icon={CalendarClock} title="Nothing scheduled" />}
                </CardContent>
              </Card>
            </div>
          </div>
        );
      }}
    </QueryBoundary>
  );
}
