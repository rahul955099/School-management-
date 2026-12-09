import * as React from "react";
import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Award, CalendarPlus, Download, Info, TrendingUp, TriangleAlert, Users } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { EmptyState, PageSkeleton, QueryBoundary } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { BarCompare, Donut, LineTrend } from "@/components/charts";
import { services, type WeakStudent } from "@/services";
import { exportToPdf } from "@/lib/export";
import { ScheduleMeetingDialog, useTeacherClasses, useTeacherId } from "./helpers";

export default function TeacherPerformance() {
  const id = useTeacherId();
  const classes = useTeacherClasses();
  const [classId, setClassId] = React.useState("all");
  const analytics = useQuery({ queryKey: ["teacher-analytics", id], queryFn: () => services.teachers.getAnalytics(id) });
  const weak = useQuery({ queryKey: ["weak-students", id, classId], queryFn: () => services.teachers.getWeakStudents(id, classId === "all" ? undefined : classId) });
  const [ptm, setPtm] = React.useState<WeakStudent | null>(null);
  const unique = [...new Map((classes.data ?? []).map((c) => [c.id, c])).values()];
  return (
    <>
      <PageHeader title="Performance analytics" description="Class-wise results, trends and students who may need support." />
      <QueryBoundary query={analytics} skeleton={<PageSkeleton />}>
        {(a) => {
          const series = Object.keys(a.monthly[0] ?? {}).filter((k) => k !== "month").slice(0, 5).map((k) => ({ key: k, label: `Grade ${k}` }));
          const download = () => {
            const ok = exportToPdf("Class performance report", a.subjectWise, [
              { header: "Class", value: (r) => r.className }, { header: "Average %", value: (r) => r.average }, { header: "Highest %", value: (r) => r.highest }, { header: "Lowest %", value: (r) => r.lowest }, { header: "Pass rate %", value: (r) => r.passRate },
            ], `Overall average ${a.overallAverage}% · ${a.totalStudents} students`);
            if (!ok) toast.error("Pop-up blocked", { description: "Allow pop-ups to download the report." });
          };
          return (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
                <StatCard label="Overall average" value={`${a.overallAverage}%`} icon={TrendingUp} tone="indigo" delta={a.improvement} hint="vs last term" />
                <StatCard label="Students taught" value={a.totalStudents} icon={Users} tone="cyan" />
                <StatCard label="Top performer" value={a.topPerformers[0]?.name.split(" ")[0] ?? "—"} icon={Award} tone="emerald" hint={a.topPerformers[0] ? `${a.topPerformers[0].score}% · ${a.topPerformers[0].className}` : undefined} />
                <StatCard label="Need support" value={weak.data?.length ?? "…"} icon={TriangleAlert} tone="amber" hint="AI-flagged, needs review" />
              </div>
              <div className="grid gap-6 xl:grid-cols-2">
                <Card>
                  <CardHeaderRow title="Monthly average by class" description="Last 6 months" />
                  <CardContent><LineTrend data={a.monthly} xKey="month" series={series} yDomain={[30, 100]} formatter={(v) => `${v}%`} height={260} label="Monthly average by class" /></CardContent>
                </Card>
                <Card>
                  <CardHeaderRow title="Score distribution" description="Mid-term, all classes" />
                  <CardContent><Donut data={a.distribution.map((d) => ({ name: d.band, value: d.count }))} label="Score distribution" centerValue={String(a.totalStudents)} centerLabel="students" height={260} /></CardContent>
                </Card>
              </div>
              <Card>
                <CardHeaderRow title="Class-wise results" action={<Button size="sm" variant="outline" onClick={download}><Download /> Download report</Button>} />
                <CardContent className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
                  <BarCompare data={a.subjectWise} xKey="className" series={[{ key: "average", label: "Average %" }, { key: "passRate", label: "Pass rate %" }]} yDomain={[0, 100]} formatter={(v) => `${v}%`} height={260} label="Class-wise results" />
                  <Table>
                    <TableHeader><TableRow><TableHead>Class</TableHead><TableHead className="text-right">Avg</TableHead><TableHead className="text-right">High</TableHead><TableHead className="text-right">Low</TableHead><TableHead className="text-right">Pass</TableHead></TableRow></TableHeader>
                    <TableBody>{a.subjectWise.map((r) => <TableRow key={r.className}><TableCell className="font-medium">{r.className}</TableCell><TableCell className="text-right">{r.average}%</TableCell><TableCell className="text-right">{r.highest}%</TableCell><TableCell className="text-right">{r.lowest}%</TableCell><TableCell className="text-right">{r.passRate}%</TableCell></TableRow>)}</TableBody>
                  </Table>
                </CardContent>
              </Card>
              <Card>
                <CardHeaderRow title="Students who may need support" description="Estimated from recent scores and attendance — review before acting"
                  action={<Select aria-label="Class" value={classId} onValueChange={setClassId} options={[{ value: "all", label: "All classes" }, ...unique.map((c) => ({ value: c.id, label: c.name }))]} />} />
                <CardContent className="p-0">
                  <QueryBoundary query={weak}>
                    {(list) => list.length === 0 ? <EmptyState icon={Users} title="No students flagged" /> : (
                      <Table>
                        <TableHeader><TableRow><TableHead>Student</TableHead><TableHead className="hidden md:table-cell">Recent scores</TableHead><TableHead className="text-right">Avg</TableHead><TableHead className="hidden sm:table-cell">Estimated next score</TableHead><TableHead>Risk</TableHead><TableHead className="w-28"><span className="sr-only">Actions</span></TableHead></TableRow></TableHeader>
                        <TableBody>
                          {list.map((w) => (
                            <TableRow key={w.student.id}>
                              <TableCell><span className="flex items-center gap-2"><Avatar name={w.student.name} size="xs" /><span><Link to={`/teacher/students/${w.student.id}`} className="font-medium hover:underline">{w.student.name}</Link><span className="block text-xs text-muted-foreground">{w.className} · {w.reasons[0]}</span></span></span></TableCell>
                              <TableCell className="hidden md:table-cell tabular-nums text-muted-foreground">{w.recentScores.join(" → ")}</TableCell>
                              <TableCell className="text-right font-medium">{w.average}%</TableCell>
                              <TableCell className="hidden sm:table-cell text-muted-foreground">{w.predictedScore[0]}–{w.predictedScore[1]}% <span className="text-xs">(estimate)</span></TableCell>
                              <TableCell><StatusBadge status={w.risk} /></TableCell>
                              <TableCell><Button size="sm" variant="outline" onClick={() => setPtm(w)}><CalendarPlus /> PTM</Button></TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    )}
                  </QueryBoundary>
                  <p className="flex items-start gap-2 border-t px-4 py-3 text-xs text-muted-foreground"><Info className="mt-0.5 size-3.5 shrink-0" /> Risk levels and estimated scores are statistical estimates, not judgements about a child. They never trigger actions automatically.</p>
                </CardContent>
              </Card>
              <ScheduleMeetingDialog target={ptm} onClose={() => setPtm(null)} />
            </div>
          );
        }}
      </QueryBoundary>
    </>
  );
}
