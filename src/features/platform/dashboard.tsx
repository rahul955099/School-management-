import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { ArrowRight, Building2, ClipboardCheck, Clock, IndianRupee, School, Users, UserCog } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatCard } from "@/components/common/stat-card";
import { StatusBadge } from "@/components/common/status-badge";
import { PageSkeleton, QueryBoundary } from "@/components/common/states";
import { AreaTrend, Donut } from "@/components/charts";
import { useUser } from "@/store/auth-store";
import { services } from "@/services";
import { formatDate, formatINR, formatINRCompact, formatNumber, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { MockServiceNotice } from "./shared";
import { ALERT_STYLE, PLAN_NAME } from "./helpers";

export default function PlatformDashboard() {
  const user = useUser()!;
  const query = useQuery({ queryKey: ["platform", "overview"], queryFn: () => services.platform.overview() });
  return (
    <QueryBoundary query={query} skeleton={<PageSkeleton />}>
      {(d) => (
        <div className="space-y-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-sm text-muted-foreground">{format(new Date(), "EEEE, dd MMMM yyyy")} · Platform Super Admin</p>
              <h1 className="font-display text-2xl font-bold sm:text-3xl">Platform overview</h1>
              <p className="mt-1 text-sm text-muted-foreground">Welcome back, {user.name.split(" ")[0]}. School-level figures only: student records stay inside each school.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline" size="sm"><Link to="/platform/registrations"><ClipboardCheck /> Review registrations</Link></Button>
              <Button asChild variant="outline" size="sm"><Link to="/platform/schools"><School /> Schools</Link></Button>
            </div>
          </div>
          <MockServiceNotice>Revenue is illustrative and not connected to any billing system.</MockServiceNotice>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Total schools" value={formatNumber(d.schools.total)} icon={Building2} tone="indigo" hint={`${d.schools.active} active · ${d.schools.inactive} inactive · ${d.schools.trial} on trial`} to="/platform/schools" />
            <StatCard label="Monthly revenue (sample)" value={formatINRCompact(d.revenue.monthly)} icon={IndianRupee} tone="emerald" hint={`Annual run-rate ${formatINRCompact(d.revenue.annual)}`} to="/platform/subscriptions" />
            <StatCard label="Platform users" value={d.platformUsers.total} icon={UserCog} tone="violet" hint={`${d.platformUsers.active} active team members`} to="/platform/users" />
            <StatCard label="Users across schools" value={formatNumber(d.schoolUsers.students + d.schoolUsers.teachers + d.schoolUsers.staff + d.schoolUsers.parents)} icon={Users} tone="cyan" hint="Aggregate counts reported by schools" />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            {([["Active", d.schools.active], ["Inactive", d.schools.inactive], ["Trial", d.schools.trial]] as const).map(([k, v]) => (
              <Link key={k} to={`/platform/schools?status=${k}`} className="flex items-center justify-between rounded-xl border bg-card px-4 py-3 text-sm transition hover:border-primary/40 hover:bg-accent/40">
                <span className="flex items-center gap-2"><StatusBadge status={k} /> schools</span>
                <span className="font-display text-xl font-semibold">{v}</span>
              </Link>
            ))}
          </div>

          <div className="grid gap-6 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <CardHeaderRow title="Monthly recurring revenue" description="Sample figures in INR, last 12 months" />
              <CardContent>
                <AreaTrend data={d.revenue.trend} xKey="month" series={[{ key: "revenue", label: "Revenue" }]} formatter={(v) => formatINRCompact(v)} label="Monthly recurring revenue, last 12 months (sample data)" />
              </CardContent>
            </Card>
            <Card>
              <CardHeaderRow title="Subscription status" description="Schools by subscription state" />
              <CardContent>
                <Donut
                  label="Schools by subscription status"
                  centerValue={String(d.schools.total)}
                  centerLabel="schools"
                  data={Object.entries(d.subscriptions).map(([name, value]) => ({ name, value }))}
                />
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 xl:grid-cols-3">
            <Card>
              <CardHeaderRow title="Subscription alerts" action={<Button asChild variant="ghost" size="sm"><Link to="/platform/subscriptions">All <ArrowRight /></Link></Button>} />
              <CardContent className="space-y-2.5">
                {d.alerts.length === 0 && <p className="text-sm text-muted-foreground">No subscription needs attention.</p>}
                {d.alerts.map((a) => {
                  const S = ALERT_STYLE[a.severity];
                  return (
                    <div key={a.id} className={cn("flex gap-3 rounded-lg border p-3 text-sm", S.cls)}>
                      <S.icon className="mt-0.5 size-4 shrink-0" aria-hidden />
                      <div className="min-w-0">
                        <p className="font-semibold"><span className="sr-only">{a.severity}: </span>{a.kind} · {a.schoolName}</p>
                        <p className="text-xs text-foreground/80">{a.detail}</p>
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            <Card>
              <CardHeaderRow title="Recent registrations" action={<Button asChild variant="ghost" size="sm"><Link to="/platform/registrations">Review <ArrowRight /></Link></Button>} />
              <CardContent>
                <ul className="divide-y">
                  {d.recentRegistrations.map((r) => (
                    <li key={r.id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{r.schoolName}</p>
                        <p className="text-xs text-muted-foreground">{r.city} · {r.board} · wants {PLAN_NAME[r.requestedPlan]} · {formatDate(r.submittedOn, "dd MMM")}</p>
                      </div>
                      <StatusBadge status={r.status} />
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>

            <Card>
              <CardHeaderRow title="Recent activity" action={<Button asChild variant="ghost" size="sm"><Link to="/platform/audit-logs">Audit logs <ArrowRight /></Link></Button>} />
              <CardContent>
                <ol className="space-y-3">
                  {d.recentActivity.map((a) => (
                    <li key={a.id} className="flex gap-3 text-sm">
                      <Clock className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                      <div className="min-w-0">
                        <p><span className="font-medium">{a.actor}</span> {a.action.charAt(0).toLowerCase() + a.action.slice(1)}</p>
                        <p className="truncate text-xs text-muted-foreground">{a.target} · {timeAgo(a.at)}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </CardContent>
            </Card>
          </div>
          <p className="text-xs text-muted-foreground">Annual run-rate {formatINR(d.revenue.annual)} (sample). Figures update when schools change plans in this session.</p>
        </div>
      )}
    </QueryBoundary>
  );
}
