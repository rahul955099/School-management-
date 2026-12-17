import { useQuery } from "@tanstack/react-query";
import { Activity, Building2, GraduationCap, TrendingDown } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { PageSkeleton, QueryBoundary } from "@/components/common/states";
import { AreaTrend, BarCompare, Donut, LineTrend } from "@/components/charts";
import { services } from "@/services";
import { formatNumber } from "@/lib/format";
import { MockServiceNotice } from "./shared";

export default function PlatformAnalyticsPage() {
  const query = useQuery({ queryKey: ["platform", "analytics"], queryFn: () => services.platform.analytics() });
  return (
    <div className="space-y-5">
      <PageHeader title="Platform analytics" description="Growth, plan mix and usage across all schools. Aggregates only." />
      <MockServiceNotice>Usage figures are sample data.</MockServiceNotice>
      <QueryBoundary query={query} skeleton={<PageSkeleton />}>
        {(a) => {
          const last = a.growth[a.growth.length - 1]!;
          const lastUsage = a.usage[a.usage.length - 1]!;
          return (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard label="Schools" value={last.schools} icon={Building2} tone="indigo" hint={`${a.growth.reduce((n, g) => n + g.newSchools, 0)} joined in 12 months`} />
                <StatCard label="Average school size" value={formatNumber(a.avgStudentsPerSchool)} icon={GraduationCap} tone="violet" hint="Students per school" />
                <StatCard label="Monthly active users" value={formatNumber(lastUsage.activeUsers)} icon={Activity} tone="cyan" />
                <StatCard label="Churn (12 months)" value={`${a.churnRatePct}%`} icon={TrendingDown} tone="amber" />
              </div>
              <div className="grid gap-6 xl:grid-cols-2">
                <Card>
                  <CardHeaderRow title="Schools on the platform" description="Total at month end" />
                  <CardContent><AreaTrend data={a.growth} xKey="month" series={[{ key: "schools", label: "Schools" }]} label="Schools on the platform by month" /></CardContent>
                </Card>
                <Card>
                  <CardHeaderRow title="Monthly active users" description="Across all schools (sample)" />
                  <CardContent><LineTrend data={a.usage} xKey="month" series={[{ key: "activeUsers", label: "Active users" }]} formatter={(v) => formatNumber(v)} label="Monthly active users across all schools" /></CardContent>
                </Card>
                <Card>
                  <CardHeaderRow title="Plan mix" />
                  <CardContent><Donut label="Schools by plan" data={a.planMix.map((p) => ({ name: p.name, value: p.schools }))} centerValue={String(a.planMix.reduce((n, p) => n + p.schools, 0))} centerLabel="schools" /></CardContent>
                </Card>
                <Card>
                  <CardHeaderRow title="Schools by board" />
                  <CardContent><BarCompare data={a.byBoard} xKey="board" series={[{ key: "schools", label: "Schools" }]} label="Schools by board" /></CardContent>
                </Card>
                <Card className="xl:col-span-2">
                  <CardHeaderRow title="Top states" />
                  <CardContent><BarCompare data={a.byState} xKey="state" series={[{ key: "schools", label: "Schools" }]} layout="vertical" height={300} label="Schools by state, top 8" /></CardContent>
                </Card>
              </div>
            </div>
          );
        }}
      </QueryBoundary>
    </div>
  );
}
