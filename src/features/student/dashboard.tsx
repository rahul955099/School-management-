import { Link, useNavigate } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { format, parseISO, differenceInCalendarDays } from "date-fns";
import { ArrowRight, BookOpen, CalendarCheck, CalendarDays, ClipboardList, Clock, FlaskConical, Lightbulb, Megaphone, PartyPopper, Sparkles, Target } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, Skeleton } from "@/components/ui/misc";
import { StatCard } from "@/components/common/stat-card";
import { EmptyState, PageSkeleton, QueryBoundary } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { subjectDot } from "@/components/common/misc";
import { BarCompare, Donut } from "@/components/charts";
import { NOTICE_VARIANT } from "@/features/communication/notices-page";
import { services, type AIRecommendation } from "@/services";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { slotStatus, to12h, useNow, useStudentId } from "./helpers";
import { PriorityBadge, StudentNoticePopup } from "./notice-popup";
import { POPUP_WINDOW_DAYS, isForStudents, recentStudentNotices } from "./notice-utils";

const REC_ICON: Record<AIRecommendation["type"], typeof Target> = { practice: Target, revision: BookOpen, resource: Lightbulb, habit: Clock, alert: Megaphone };

export default function StudentDashboard() {
  const id = useStudentId();
  const query = useQuery({ queryKey: ["student-dashboard", id], queryFn: () => services.students.getDashboard(id) });
  const now = useNow();
  const navigate = useNavigate();
  // Same query key as the Notices page, so both share one cache. The service filters by audience;
  // isForStudents is a second check so a staff- or parent-only notice can never reach this view.
  const noticesQuery = useQuery({ queryKey: ["notices", "student"], queryFn: () => services.communication.listNotices("student") });
  const notices = (noticesQuery.data ?? []).filter(isForStudents);
  const recentCount = recentStudentNotices(notices, now).length;
  return (
    <QueryBoundary query={query} skeleton={<PageSkeleton />}>
      {(d) => {
        const live = d.todaySchedule.find((s) => slotStatus(s, now, true) === "live");
        const next = d.todaySchedule.find((s) => slotStatus(s, now, true) === "upcoming");
        const nextExam = d.upcomingExams[0];
        const hour = now.getHours();
        return (
          <div className="space-y-6">
            {noticesQuery.data && <StudentNoticePopup notices={noticesQuery.data} />}
            <section className="brand-gradient relative overflow-hidden rounded-2xl p-6 text-white shadow-lg sm:p-8">
              <div className="grid-pattern absolute inset-0 opacity-70" aria-hidden />
              <div className="absolute -right-16 -top-20 size-72 rounded-full bg-cyan-300/25 blur-3xl" aria-hidden />
              <div className="relative flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
                <div className="flex items-center gap-4">
                  <Avatar name={d.student.name} size="lg" className="ring-4 ring-white/25" />
                  <div>
                    <p className="text-sm text-white/80">{format(now, "EEEE, dd MMMM yyyy")}</p>
                    <h1 className="font-display text-2xl font-bold sm:text-3xl">Good {hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening"}, {d.student.name.split(" ")[0]}! 👋</h1>
                    <p className="mt-1 text-sm text-white/85">Grade {d.student.grade}-{d.student.section} · Roll No. {d.student.rollNo} · {d.student.house} House</p>
                  </div>
                </div>
                <div className="rounded-xl bg-white/12 p-4 backdrop-blur md:min-w-64">
                  {live ? (
                    <>
                      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-white/80"><span className="size-2 animate-pulse rounded-full bg-emerald-300" /> In session now</p>
                      <p className="mt-1 font-display text-lg font-semibold">{live.subject}</p>
                      <p className="text-sm text-white/80">{live.teacherName} · {live.room} · until {to12h(live.end)}</p>
                    </>
                  ) : next ? (
                    <>
                      <p className="text-xs font-semibold uppercase tracking-wide text-white/80">Up next</p>
                      <p className="mt-1 font-display text-lg font-semibold">{next.subject}</p>
                      <p className="text-sm text-white/80">{to12h(next.start)} · {next.room}</p>
                    </>
                  ) : (
                    <>
                      <p className="text-xs font-semibold uppercase tracking-wide text-white/80">Classes</p>
                      <p className="mt-1 font-display text-lg font-semibold">{d.todaySchedule.length ? "All done for today 🎉" : "No classes today"}</p>
                      <p className="text-sm text-white/80">Review your notes or try a mock test.</p>
                    </>
                  )}
                </div>
              </div>
            </section>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard label="Attendance" value={`${d.attendance.percentage}%`} icon={CalendarCheck} tone="emerald" hint={`${d.attendance.present + d.attendance.late} of ${d.attendance.totalDays} days`} />
              <StatCard label="Pending assignments" value={d.pendingAssignments.length} icon={ClipboardList} tone="amber" hint={d.pendingAssignments[0] ? `Next due ${formatDate(d.pendingAssignments[0].dueDate, "dd MMM")}` : "All caught up"} to="/student/assignments" />
              <StatCard label="Next exam" value={nextExam ? nextExam.subject : "—"} icon={BookOpen} tone="violet" hint={nextExam ? `${nextExam.name} · in ${differenceInCalendarDays(parseISO(nextExam.date), now)} days` : "No exams scheduled"} />
              <StatCard label="New notices" value={noticesQuery.data ? recentCount : "—"} icon={Megaphone} tone="cyan" hint={`Last ${POPUP_WINDOW_DAYS} days`} to="/student/notices" />
            </div>

            <div className="grid gap-6 xl:grid-cols-3">
              <Card className="xl:col-span-2">
                <CardHeaderRow title="Today's schedule" description={format(now, "EEEE")} action={<Button asChild variant="ghost" size="sm"><Link to="/student/timetable">Full timetable <ArrowRight /></Link></Button>} />
                <CardContent>
                  {d.todaySchedule.length === 0 ? <EmptyState icon={PartyPopper} title="No classes today" description="Enjoy your day off!" className="py-8" /> : (
                    <ol className="space-y-2">
                      {d.todaySchedule.map((s) => {
                        const st = slotStatus(s, now, true);
                        return (
                          <li key={s.id} className={cn("flex items-center gap-3 rounded-xl border px-4 py-3 transition", st === "live" && "border-primary bg-primary/5 ring-1 ring-primary/40", st === "done" && "bg-muted/50")}>
                            <span className={cn("size-2.5 shrink-0 rounded-full", subjectDot(s.subject))} aria-hidden />
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-medium">{s.subject}</p>
                              <p className="truncate text-xs text-muted-foreground">{s.teacherName} · {s.room}</p>
                            </div>
                            {st === "live" && <Badge variant="solid"><span className="size-1.5 animate-pulse rounded-full bg-current" aria-hidden /> Currently in session</Badge>}
                            {st === "done" && <Badge variant="muted">Completed</Badge>}
                            <span className="w-32 shrink-0 text-right text-xs font-medium tabular-nums text-muted-foreground">{to12h(s.start)} – {to12h(s.end)}</span>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeaderRow title="Attendance this term" description="Present, late and absent days" />
                <CardContent className="space-y-5">
                  <Donut
                    label="Attendance breakdown"
                    height={170}
                    centerValue={`${d.attendance.percentage}%`}
                    centerLabel="present"
                    data={[
                      { name: "Present", value: d.attendance.present, color: "var(--chart-4)" },
                      { name: "Late", value: d.attendance.late + d.attendance.halfDay, color: "var(--chart-5)" },
                      { name: "Absent", value: d.attendance.absent + d.attendance.medicalLeave, color: "var(--destructive)" },
                    ]}
                  />
                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">This week</p>
                    <div className="grid grid-cols-6 gap-1.5">
                      {d.attendance.week.map((w) => {
                        const future = parseISO(w.date) > now;
                        return (
                          <div key={w.day} className="text-center">
                            <div className={cn("mx-auto flex size-9 items-center justify-center rounded-lg text-[10px] font-bold", future ? "border border-dashed text-muted-foreground" : w.status === "Present" ? "bg-success/15 text-[color-mix(in_oklch,var(--success)_80%,var(--foreground))]" : w.status === "Late" || w.status === "Half Day" ? "bg-warning/20 text-[color-mix(in_oklch,var(--warning)_55%,var(--foreground))]" : w.status === "Holiday" ? "bg-muted text-muted-foreground" : "bg-destructive/12 text-destructive")} title={future ? "Upcoming" : w.status}>
                              {future ? "–" : w.status === "Present" ? "P" : w.status === "Late" ? "L" : w.status === "Holiday" ? "H" : w.status === "Half Day" ? "½" : "A"}
                            </div>
                            <span className="mt-1 block text-[11px] text-muted-foreground">{w.day}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="grid gap-6 xl:grid-cols-3">
              <Card className="xl:col-span-2">
                <CardHeaderRow title="Pending assignments" description="Due soon" action={<Button asChild variant="ghost" size="sm"><Link to="/student/assignments">View all <ArrowRight /></Link></Button>} />
                <CardContent>
                  {d.pendingAssignments.length === 0 ? <EmptyState icon={ClipboardList} title="No pending assignments" description="You're all caught up. Great work!" className="py-8" /> : (
                    <ul className="divide-y">
                      {d.pendingAssignments.slice(0, 4).map((a) => (
                        <li key={a.id} className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2"><span className={cn("size-2 rounded-full", subjectDot(a.subject))} /><span className="text-xs font-medium text-muted-foreground">{a.subject}</span><StatusBadge status={a.submission.status} /></div>
                            <p className="mt-1 truncate font-medium">{a.title}</p>
                            <p className="text-xs text-muted-foreground">Due {formatDate(a.dueDate, "EEE, dd MMM")} · {a.maxMarks} marks · {a.teacherName}</p>
                          </div>
                          <Button size="sm" onClick={() => navigate(`/student/assignments?open=${a.id}`)}>Submit</Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
              <Card className="relative overflow-hidden">
                <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-br from-cyan/20 via-violet/15 to-transparent" aria-hidden />
                <CardContent className="relative flex h-full flex-col p-6">
                  <span className="flex size-11 items-center justify-center rounded-xl bg-cyan/15 text-cyan"><FlaskConical className="size-5" /></span>
                  <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-primary">Participate</p>
                  <h3 className="mt-1 font-display text-lg font-semibold">Science Exhibition: “Sustainable Cities”</h3>
                  <p className="mt-1.5 flex-1 text-sm text-muted-foreground">Form a team of up to three and submit a one-page abstract. Shortlisted teams get lab time and mentoring.</p>
                  <div className="mt-4 flex gap-2">
                    <Button asChild size="sm"><Link to="/student/notices">Learn more</Link></Button>
                    <Button asChild size="sm" variant="outline"><Link to="/student/messages">Ask a teacher</Link></Button>
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="grid gap-6 xl:grid-cols-3">
              <Card className="xl:col-span-2">
                <CardHeaderRow title="Subject performance" description="Mid-term score vs class average (%)" />
                <CardContent>
                  <BarCompare label="Subject performance compared with class average" data={d.subjectPerformance.map((s) => ({ ...s, subject: s.subject.replace("Social Studies", "Social St.").replace("Computer Science", "Computer Sc.") }))} xKey="subject" yDomain={[0, 100]} series={[{ key: "score", label: "Your score" }, { key: "classAverage", label: "Class average", color: "var(--chart-2)" }]} height={270} />
                </CardContent>
              </Card>
              <Card>
                <CardHeaderRow title={<span className="flex items-center gap-2"><Sparkles className="size-4 text-primary" /> Suggestions (demo)</span>} description="Personalised for you · estimates, not certainties" />
                <CardContent className="space-y-3">
                  {d.recommendations.map((r) => {
                    const Icon = REC_ICON[r.type];
                    return (
                      <div key={r.id} className="rounded-xl border p-3.5 transition hover:border-primary/40">
                        <div className="flex items-start gap-3">
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><Icon className="size-4" /></span>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold">{r.title}</p>
                            <p className="mt-0.5 text-xs text-muted-foreground">{r.description}</p>
                            {r.type === "practice" && <Button asChild size="sm" variant="link" className="mt-1"><Link to="/student/mock-tests">Start practice <ArrowRight /></Link></Button>}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              <Card>
                <CardHeaderRow title="Upcoming exams" action={<Badge variant="info">{d.upcomingExams.length}</Badge>} />
                <CardContent>
                  {d.upcomingExams.length === 0 ? <EmptyState title="No upcoming exams" className="py-6" /> : (
                    <ul className="space-y-3">
                      {d.upcomingExams.slice(0, 4).map((e) => (
                        <li key={e.id} className="flex gap-3">
                          <div className="flex w-12 shrink-0 flex-col items-center rounded-lg bg-primary/10 py-1.5 text-primary">
                            <span className="text-[10px] font-semibold uppercase">{formatDate(e.date, "MMM")}</span>
                            <span className="font-display text-lg font-bold leading-none">{formatDate(e.date, "dd")}</span>
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold">{e.subject}</p>
                            <p className="text-xs text-muted-foreground">{e.name} · {e.maxMarks} marks</p>
                            <p className="mt-0.5 line-clamp-1 text-xs text-primary">Syllabus: {e.syllabus.join(", ")}</p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
              <Card>
                <CardHeaderRow title="Latest notices" action={<Button asChild variant="ghost" size="sm"><Link to="/student/notices">All</Link></Button>} />
                <CardContent className="space-y-3">
                  {noticesQuery.isPending ? (
                    Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-12 rounded-lg" />)
                  ) : noticesQuery.isError ? (
                    <EmptyState icon={Megaphone} title="Couldn't load notices" description="Check your connection and try again." action={<Button size="sm" variant="outline" onClick={() => noticesQuery.refetch()}>Retry</Button>} className="py-6" />
                  ) : notices.length === 0 ? (
                    <EmptyState icon={Megaphone} title="No notices yet" description="School announcements for you will appear here." className="py-6" />
                  ) : (
                    notices.slice(0, 4).map((n) => (
                      <Link key={n.id} to="/student/notices" className="-mx-2 block rounded-lg p-2 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        <div className="flex flex-wrap items-center gap-2"><Badge variant={NOTICE_VARIANT[n.category]}>{n.category}</Badge><PriorityBadge notice={n} /><span className="text-[11px] text-muted-foreground">{formatDate(n.postedAt, "dd MMM")}</span></div>
                        <p className="mt-1 line-clamp-1 text-sm font-medium">{n.title}</p>
                      </Link>
                    ))
                  )}
                </CardContent>
              </Card>
              <Card>
                <CardHeaderRow title="Upcoming events" action={<Badge variant="info">{d.events.length}</Badge>} />
                <CardContent>
                  {d.events.length === 0 ? <EmptyState icon={CalendarDays} title="No upcoming events" className="py-6" /> : (
                    <ul className="space-y-3">
                      {d.events.slice(0, 4).map((e) => (
                        <li key={e.id} className="flex items-center gap-3">
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-cyan/15 text-cyan"><CalendarDays className="size-4" aria-hidden /></span>
                          <p className="min-w-0 flex-1 truncate text-sm font-medium">{e.title}</p>
                          <span className="shrink-0 text-xs text-muted-foreground">{formatDate(e.date, "dd MMM")}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        );
      }}
    </QueryBoundary>
  );
}
