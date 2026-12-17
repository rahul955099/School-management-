import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { ArrowRight, BadgeIndianRupee, BookOpen, CalendarCheck, CircleAlert, ClipboardList, GraduationCap, IndianRupee, Info, Megaphone, School, Sparkles, TrendingUp, TriangleAlert, UserPlus, Users, Wallet } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatCard } from "@/components/common/stat-card";
import { PageSkeleton, QueryBoundary } from "@/components/common/states";
import { AreaTrend, BarCompare, Donut } from "@/components/charts";
import { useCan } from "@/hooks";
import { useUser } from "@/store/auth-store";
import { ROLES } from "@/constants/roles";
import { services, type AIInsight } from "@/services";
import { formatINR, formatINRCompact, formatNumber, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ActivityItem } from "@/types";

const INSIGHT_STYLE: Record<AIInsight["severity"], { icon: typeof Info; cls: string }> = {
  critical: { icon: CircleAlert, cls: "border-destructive/40 bg-destructive/5 text-destructive" },
  warning: { icon: TriangleAlert, cls: "border-warning/50 bg-warning/10 text-[color-mix(in_oklch,var(--warning)_60%,var(--foreground))]" },
  positive: { icon: TrendingUp, cls: "border-success/40 bg-success/5 text-success" },
  info: { icon: Info, cls: "border-info/40 bg-info/5 text-info" },
};
const ACTIVITY_ICON: Record<ActivityItem["type"], typeof Info> = { fee: IndianRupee, admission: UserPlus, exam: BookOpen, attendance: CalendarCheck, system: Info, notice: Megaphone, assignment: ClipboardList, user: Users };

const QUICK = [
  { label: "New admission", to: "/admin/admissions", icon: UserPlus, perm: "admissions.view" },
  { label: "Record fee", to: "/admin/fees", icon: BadgeIndianRupee, perm: "fees.manage" },
  { label: "Send notice", to: "/admin/communication", icon: Megaphone, perm: "communication.send" },
  { label: "Attendance", to: "/admin/attendance", icon: CalendarCheck, perm: "attendance.view" },
  { label: "Reports", to: "/admin/reports", icon: TrendingUp, perm: "reports.view" },
  { label: "Exams", to: "/admin/examinations", icon: BookOpen, perm: "exams.manage" },
] as const;

export default function AdminDashboard() {
  const user = useUser()!;
  const can = useCan();
  const query = useQuery({ queryKey: ["admin-overview"], queryFn: () => services.admin.overview() });
  return (
    <QueryBoundary query={query} skeleton={<PageSkeleton />}>
      {(d) => (
        <div className="space-y-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-sm text-muted-foreground">{format(new Date(), "EEEE, dd MMMM yyyy")} · {ROLES[user.role].label}</p>
              <h1 className="font-display text-2xl font-bold sm:text-3xl">Welcome back, {user.name.split(" ")[0]}</h1>
            </div>
            <div className="flex flex-wrap gap-2">
              {QUICK.filter((q) => can(q.perm)).map((q) => <Button key={q.to} asChild variant="outline" size="sm"><Link to={q.to}><q.icon /> {q.label}</Link></Button>)}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Active students" value={formatNumber(d.totals.students)} icon={GraduationCap} tone="indigo" hint={`${d.totals.newAdmissions} new admissions this term`} to={can("students.view") ? "/admin/students" : undefined} />
            <StatCard label="Teachers & staff" value={formatNumber(d.totals.teachers + d.totals.staff)} icon={Users} tone="cyan" hint={`${d.totals.teachers} teachers · ${d.totals.classes} classes`} to={can("staff.view") ? "/admin/staff" : undefined} />
            <StatCard label="Attendance today" value={`${d.attendanceToday}%`} icon={CalendarCheck} tone="emerald" to={can("attendance.view") ? "/admin/attendance" : undefined} />
            {can("fees.view") ? (
              <StatCard label="Fees collected (month)" value={formatINRCompact(d.fees.collectedThisMonth)} icon={Wallet} tone="violet" hint={`${formatINRCompact(d.fees.overdue)} overdue`} to="/admin/fees" />
            ) : (
              <StatCard label="Classes" value={d.totals.classes} icon={School} tone="violet" />
            )}
          </div>

          <div className="grid gap-6 xl:grid-cols-3">
            {can("finance.view") ? (
              <Card className="xl:col-span-2">
                <CardHeaderRow title="Revenue vs expenses" description={`This month: ${formatINR(d.monthlyRevenue)} revenue · ${formatINR(d.monthlyExpenses)} expenses`} action={<Button asChild variant="ghost" size="sm"><Link to="/admin/finance">Finance <ArrowRight /></Link></Button>} />
                <CardContent><AreaTrend data={d.revenue} xKey="month" series={[{ key: "revenue", label: "Revenue" }, { key: "expenses", label: "Expenses" }]} formatter={(v) => formatINRCompact(v)} height={280} label="Revenue vs expenses" /></CardContent>
              </Card>
            ) : (
              <Card className="xl:col-span-2">
                <CardHeaderRow title="Average performance by grade" description="Mid-term examination" />
                <CardContent><BarCompare data={d.classPerformance} xKey="grade" series={[{ key: "average", label: "Average %" }]} yDomain={[0, 100]} formatter={(v) => `${v}%`} height={280} label="Average performance by grade" /></CardContent>
              </Card>
            )}
            <Card className="border-primary/25">
              <CardHeaderRow title={<span className="flex items-center gap-2"><Sparkles className="size-4 text-primary" /> Suggestions (demo)</span>} description="Patterns worth a look — verify before acting" />
              <CardContent className="space-y-2.5">
                {d.insights.map((i) => {
                  const s = INSIGHT_STYLE[i.severity];
                  return (
                    <div key={i.id} className={cn("rounded-lg border p-3", s.cls)}>
                      <p className="flex items-start gap-2 text-sm font-medium"><s.icon className="mt-0.5 size-4 shrink-0" /> <span className="text-foreground">{i.title}</span>{i.metric && <span className="ml-auto shrink-0 font-display font-bold">{i.metric}</span>}</p>
                      <p className="mt-1 pl-6 text-xs text-muted-foreground">{i.detail}</p>
                      {i.action && <Link to={i.action.to} className="mt-1.5 inline-flex items-center gap-1 pl-6 text-xs font-medium text-primary hover:underline">{i.action.label} <ArrowRight className="size-3" /></Link>}
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
            {can("finance.view") && (
              <Card>
                <CardHeaderRow title="Average performance by grade" />
                <CardContent><BarCompare data={d.classPerformance} xKey="grade" series={[{ key: "average", label: "Average %" }]} yDomain={[0, 100]} formatter={(v) => `${v}%`} height={240} label="Average performance by grade" /></CardContent>
              </Card>
            )}
            {can("finance.view") && (
              <Card>
                <CardHeaderRow title="Expense breakdown" description="This financial year" />
                <CardContent><Donut data={d.expenseBreakdown.map((e) => ({ name: e.category, value: e.amount }))} formatter={(v) => formatINRCompact(v)} label="Expense breakdown" height={240} /></CardContent>
              </Card>
            )}
            <Card>
              <CardHeaderRow title="Students by gender" />
              <CardContent><Donut data={d.genderSplit.map((g) => ({ name: g.label, value: g.value }))} label="Students by gender" centerValue={formatNumber(d.totals.students)} centerLabel="students" height={240} /></CardContent>
            </Card>
            <Card className={cn(!can("finance.view") && "lg:col-span-1 xl:col-span-2")}>
              <CardHeaderRow title="Recent activity" />
              <CardContent>
                <ul className="space-y-3">
                  {d.activities.slice(0, 7).map((a) => {
                    const Icon = ACTIVITY_ICON[a.type];
                    return (
                      <li key={a.id} className="flex items-start gap-3">
                        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted"><Icon className="size-4 text-muted-foreground" /></div>
                        <div className="min-w-0 flex-1"><p className="text-sm font-medium">{a.title}</p><p className="truncate text-xs text-muted-foreground">{a.description}</p></div>
                        <span className="shrink-0 text-xs text-muted-foreground">{timeAgo(a.at)}</span>
                      </li>
                    );
                  })}
                </ul>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </QueryBoundary>
  );
}
