import * as React from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";
import { BrainCircuit, ClipboardCheck, Clock, Gauge, History, ListChecks, Play, RotateCcw, Target, Trophy } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { EmptyState, QueryBoundary } from "@/components/common/states";
import { LineTrend } from "@/components/charts";
import { services } from "@/services";
import { formatDate } from "@/lib/format";
import { average, cn } from "@/lib/utils";
import type { MockTestConfig } from "@/types";
import { useStudentId } from "./helpers";
import { useMockTestStore } from "./mock-test-store";

const DIFFICULTIES: MockTestConfig["difficulty"][] = ["Easy", "Medium", "Hard", "Adaptive"];
const COUNTS = [5, 10, 15, 20];
const DURATIONS = [5, 10, 15, 20, 30];

export const fmtDuration = (secs: number) => `${Math.floor(secs / 60)}m ${String(secs % 60).padStart(2, "0")}s`;

export default function MockTestsPage() {
  const id = useStudentId();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const catalog = useQuery({ queryKey: ["mock-catalog"], queryFn: () => services.exams.getMockCatalog() });
  const history = useQuery({ queryKey: ["mock-history", id], queryFn: () => services.exams.getMockHistory(id) });
  const inProgress = useMockTestStore((s) => s.test);
  const start = useMockTestStore((s) => s.start);
  const reset = useMockTestStore((s) => s.reset);
  const [subject, setSubject] = React.useState(params.get("subject") ?? "Mathematics");
  const [chapters, setChapters] = React.useState<string[]>([]);
  const [difficulty, setDifficulty] = React.useState<MockTestConfig["difficulty"]>("Medium");
  const [count, setCount] = React.useState(10);
  const [duration, setDuration] = React.useState(15);

  React.useEffect(() => {
    if (catalog.data && !catalog.data.some((c) => c.subject === subject)) setSubject(catalog.data[0]?.subject ?? "Mathematics");
  }, [catalog.data, subject]);

  const changeSubject = (s: string) => { setSubject(s); setChapters([]); };
  const topics = catalog.data?.find((c) => c.subject === subject)?.topics ?? [];
  const generate = useMutation({
    mutationFn: () => services.exams.generateMockTest({ subject, chapters, difficulty, questionCount: count, durationMins: duration }),
    onSuccess: (test) => { start(test); navigate("/student/mock-tests/take"); },
    onError: (e) => toast.error("Couldn't generate the test", { description: (e as Error).message }),
  });

  const results = history.data ?? [];
  const best = results.length ? Math.max(...results.map((r) => r.percentage)) : 0;
  const trend = [...results].reverse().slice(-10).map((r, i) => ({ attempt: `#${i + 1}`, score: r.percentage }));

  return (
    <>
      <PageHeader title="Practice tests (demo)" description="Generate a personalised practice test, get instant analysis and focus on weak topics." />
      {inProgress && (
        <Card className="mb-5 flex flex-col gap-3 border-primary/40 bg-primary/5 p-4 sm:flex-row sm:items-center">
          <ClipboardCheck className="size-6 text-primary" />
          <div className="flex-1"><p className="font-semibold">You have a test in progress</p><p className="text-sm text-muted-foreground">{inProgress.config.subject} · {inProgress.questions.length} questions</p></div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => { reset(); toast.info("Test discarded"); }}>Discard</Button>
            <Button onClick={() => navigate("/student/mock-tests/take")}><Play /> Resume</Button>
          </div>
        </Card>
      )}
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Tests taken" value={results.length} icon={ListChecks} tone="indigo" />
        <StatCard label="Average score" value={results.length ? `${Math.round(average(results.map((r) => r.percentage)))}%` : "—"} icon={Gauge} tone="cyan" />
        <StatCard label="Best score" value={results.length ? `${best}%` : "—"} icon={Trophy} tone="emerald" />
        <StatCard label="Practice time" value={`${Math.round(results.reduce((s, r) => s + r.timeTakenSecs, 0) / 60)} min`} icon={Clock} tone="violet" />
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <Card>
          <CardHeaderRow title="Create a mock test" description="Questions are generated for your selection" />
          <CardContent className="space-y-5">
            <QueryBoundary query={catalog}>
              {(cat) => (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="mt-subject">Subject</Label>
                    <Select id="mt-subject" value={subject} onValueChange={changeSubject} options={cat.map((c) => ({ value: c.subject, label: c.subject }))} className="w-full" />
                  </div>
                  <fieldset>
                    <legend className="mb-2 text-sm font-medium">Chapters / topics <span className="font-normal text-muted-foreground">(optional — all if none selected)</span></legend>
                    <div className="flex flex-wrap gap-2">
                      {topics.map((t) => {
                        const on = chapters.includes(t);
                        return <button key={t} type="button" aria-pressed={on} onClick={() => setChapters(on ? chapters.filter((c) => c !== t) : [...chapters, t])} className={cn("rounded-full border px-3 py-1.5 text-xs font-medium transition", on ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent")}>{t}</button>;
                      })}
                    </div>
                  </fieldset>
                </>
              )}
            </QueryBoundary>
            <fieldset>
              <legend className="mb-2 text-sm font-medium">Difficulty</legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {DIFFICULTIES.map((d) => (
                  <button key={d} type="button" aria-pressed={difficulty === d} onClick={() => setDifficulty(d)} className={cn("rounded-lg border px-3 py-2.5 text-sm font-medium transition", difficulty === d ? "border-primary bg-primary/10 text-primary ring-1 ring-primary" : "hover:bg-accent")}>
                    {d === "Adaptive" && <BrainCircuit className="mr-1 inline size-4" />}{d}
                  </button>
                ))}
              </div>
              {difficulty === "Adaptive" && <p className="mt-2 text-xs text-muted-foreground">Adaptive mixes difficulty levels based on your recent performance.</p>}
            </fieldset>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5"><Label htmlFor="mt-count">Number of questions</Label><Select id="mt-count" value={String(count)} onValueChange={(v) => setCount(Number(v))} options={COUNTS.map((c) => ({ value: String(c), label: `${c} questions` }))} className="w-full" /></div>
              <div className="space-y-1.5"><Label htmlFor="mt-dur">Time limit</Label><Select id="mt-dur" value={String(duration)} onValueChange={(v) => setDuration(Number(v))} options={DURATIONS.map((c) => ({ value: String(c), label: `${c} minutes` }))} className="w-full" /></div>
            </div>
            <Button variant="gradient" size="lg" className="w-full" loading={generate.isPending} onClick={() => generate.mutate()} disabled={!catalog.data}>
              <BrainCircuit /> {generate.isPending ? "Generating questions…" : "Generate & start test"}
            </Button>
            <p className="text-center text-xs text-muted-foreground">Practice tests are for self-assessment only and do not affect your report card.</p>
          </CardContent>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeaderRow title="Score trend" description="Your last 10 attempts" />
            <CardContent>
              {trend.length < 2 ? <EmptyState icon={Target} title="Not enough attempts yet" description="Take at least two tests to see your trend." /> : <LineTrend data={trend} xKey="attempt" series={[{ key: "score", label: "Score %" }]} yDomain={[0, 100]} height={200} label="Mock test score trend" formatter={(v) => `${v}%`} />}
            </CardContent>
          </Card>
          <Card>
            <CardHeaderRow title="Recent attempts" action={<History className="size-4 text-muted-foreground" />} />
            <CardContent>
              <QueryBoundary query={history}>
                {(list) => list.length === 0 ? <EmptyState icon={ListChecks} title="No attempts yet" description="Your completed tests will appear here." /> : (
                  <ul className="divide-y">
                    {list.slice(0, 6).map((r) => (
                      <li key={r.id} className="flex items-center gap-3 py-2.5">
                        <div className={cn("flex size-10 items-center justify-center rounded-lg font-display text-sm font-bold", r.percentage >= 75 ? "bg-success/10 text-success" : r.percentage >= 50 ? "bg-warning/15 text-[color-mix(in_oklch,var(--warning)_60%,var(--foreground))]" : "bg-destructive/10 text-destructive")}>{r.percentage}%</div>
                        <div className="min-w-0 flex-1"><p className="text-sm font-medium">{r.subject}</p><p className="text-xs text-muted-foreground">{r.score}/{r.total} correct · {fmtDuration(r.timeTakenSecs)} · {formatDate(r.completedAt)}</p></div>
                        {r.weakTopics[0] && <Badge variant="warning" className="hidden max-w-40 truncate sm:inline-flex">Weak: {r.weakTopics[0]}</Badge>}
                        <Button size="icon-sm" variant="ghost" aria-label={`Set up another ${r.subject} test`} onClick={() => { changeSubject(r.subject); window.scrollTo({ top: 0, behavior: "smooth" }); toast.info(`${r.subject} selected`, { description: "Adjust settings and start a new attempt." }); }}><RotateCcw /></Button>
                      </li>
                    ))}
                  </ul>
                )}
              </QueryBoundary>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
