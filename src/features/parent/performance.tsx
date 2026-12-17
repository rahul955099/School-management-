import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Award, Download, Info, Medal, Target, TrendingUp } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { PageSkeleton, QueryBoundary } from "@/components/common/states";
import { subjectDot } from "@/components/common/misc";
import { BarCompare, LineTrend } from "@/components/charts";
import { services } from "@/services";
import { exportToPdf } from "@/lib/export";
import { cn } from "@/lib/utils";
import type { Student } from "@/types";
import { ChildTabs, WithChild } from "./helpers";

/** Full academic report for one student. Reused by parent, teacher and admin views. */
export function PerformanceReport({ student, showPrediction = true }: { student: Student; showPrediction?: boolean }) {
  const query = useQuery({ queryKey: ["performance", student.id], queryFn: () => services.students.getPerformance(student.id) });
  const first = student.name.split(" ")[0] ?? "Student";
  return (
    <QueryBoundary query={query} skeleton={<PageSkeleton />}>
      {(p) => {
        const strongest = [...p.subjects].sort((a, b) => b.marks / b.maxMarks - a.marks / a.maxMarks)[0];
        const weakest = [...p.subjects].sort((a, b) => a.marks / a.maxMarks - b.marks / b.maxMarks)[0];
        const download = () => {
          const ok = exportToPdf(
            `Report card — ${student.name}`,
            p.subjects,
            [
              { header: "Subject", value: (s) => s.subject },
              { header: "Marks", value: (s) => `${s.marks}/${s.maxMarks}` },
              { header: "Grade", value: (s) => s.grade },
              { header: "Class avg", value: (s) => `${s.classAverage}%` },
              { header: "Teacher remark", value: (s) => s.teacherRemark ?? "" },
            ],
            `Grade ${student.grade}-${student.section} · Roll ${student.rollNo} · Overall ${p.overall}% · Rank ${p.rank}/${p.classSize}`,
          );
          if (!ok) toast.error("Pop-up blocked", { description: "Allow pop-ups to download the report card." });
        };
        return (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
              <StatCard label="Overall" value={`${p.overall}%`} icon={TrendingUp} tone="indigo" hint={`Class average ${p.classAverage}%`} />
              <StatCard label="Class rank" value={`${p.rank} / ${p.classSize}`} icon={Medal} tone="amber" />
              <StatCard label="Strongest subject" value={strongest?.subject ?? "—"} icon={Award} tone="emerald" hint={strongest ? `${Math.round((strongest.marks / strongest.maxMarks) * 100)}%` : undefined} />
              <StatCard label="Needs attention" value={weakest?.subject ?? "—"} icon={Target} tone="rose" hint={weakest ? `${Math.round((weakest.marks / weakest.maxMarks) * 100)}%` : undefined} />
            </div>
            <div className="grid gap-6 xl:grid-cols-2">
              <Card>
                <CardHeaderRow title="Test-wise trend" description="Scores across assessments this year" />
                <CardContent><LineTrend data={p.trend} xKey="test" series={[{ key: "score", label: first }, { key: "classAverage", label: "Class average" }]} dashedKeys={["classAverage"]} yDomain={[0, 100]} formatter={(v) => `${v}%`} height={240} label="Test-wise score trend" /></CardContent>
              </Card>
              <Card>
                <CardHeaderRow title="Term results" />
                <CardContent><BarCompare data={p.terms} xKey="term" series={[{ key: "percentage", label: first }, { key: "classAverage", label: "Class average" }]} yDomain={[0, 100]} formatter={(v) => `${v}%`} height={240} label="Term results" /></CardContent>
              </Card>
            </div>
            {showPrediction && (
              <Card className="border-primary/25 bg-primary/[0.03]">
                <CardContent className="flex flex-col gap-4 p-5 md:flex-row md:items-center">
                  <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Info className="size-6" /></div>
                  <div className="min-w-0 flex-1">
                    <p className="font-display font-semibold">Estimated next-term range: {p.prediction.expectedRange[0]}% – {p.prediction.expectedRange[1]}%</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Estimate (demo) with {Math.round(p.prediction.confidence * 100)}% confidence, based on: {p.prediction.drivers.join("; ")}. This is not a judgement of ability and is never used to make decisions automatically — please discuss it with the class teacher.
                    </p>
                  </div>
                  <Badge variant="outline" className="self-start md:self-center">Estimate</Badge>
                </CardContent>
              </Card>
            )}
            <Card>
              <CardHeaderRow title="Subject-wise results" description="Latest published examination" action={<Button size="sm" variant="outline" onClick={download}><Download /> Report card (PDF)</Button>} />
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow><TableHead>Subject</TableHead><TableHead className="text-right">Marks</TableHead><TableHead>Grade</TableHead><TableHead className="text-right">Class avg</TableHead><TableHead className="hidden md:table-cell">Teacher remark</TableHead></TableRow>
                  </TableHeader>
                  <TableBody>
                    {p.subjects.map((s) => {
                      const pct = Math.round((s.marks / s.maxMarks) * 100);
                      return (
                        <TableRow key={s.subject}>
                          <TableCell className="font-medium"><span className="flex items-center gap-2"><span className={cn("size-2 rounded-full", subjectDot(s.subject))} />{s.subject}</span></TableCell>
                          <TableCell className="text-right tabular-nums">{s.marks}/{s.maxMarks} <span className={cn("ml-1 text-xs", pct >= s.classAverage ? "text-success" : "text-destructive")}>({pct}%)</span></TableCell>
                          <TableCell><Badge variant={s.grade.startsWith("A") ? "success" : s.grade.startsWith("B") ? "default" : s.grade.startsWith("C") ? "warning" : "destructive"}>{s.grade}</Badge></TableCell>
                          <TableCell className="text-right tabular-nums text-muted-foreground">{s.classAverage}%</TableCell>
                          <TableCell className="hidden max-w-sm text-sm text-muted-foreground md:table-cell">{s.teacherRemark ?? "—"}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        );
      }}
    </QueryBoundary>
  );
}

export default function ParentPerformance() {
  return (
    <>
      <PageHeader title="Academic performance" description="Marks, grades, trends and teacher remarks." actions={<ChildTabs />} />
      <WithChild>{(child) => <PerformanceReport key={child.id} student={child} />}</WithChild>
    </>
  );
}
