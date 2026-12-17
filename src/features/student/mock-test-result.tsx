import * as React from "react";
import { Link, Navigate, useNavigate } from "react-router";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Bot, CircleCheck, CircleX, Clock, Download, CircleMinus, RotateCcw, Target, TriangleAlert } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/common/page-header";
import { BarCompare, RadialGauge } from "@/components/charts";
import { services } from "@/services";
import { downloadTextFile } from "@/lib/export";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useMockTestStore } from "./mock-test-store";
import { fmtDuration } from "./mock-tests";

export default function MockTestResultPage() {
  const navigate = useNavigate();
  const result = useMockTestStore((s) => s.result);
  const resultTest = useMockTestStore((s) => s.resultTest);
  const start = useMockTestStore((s) => s.start);
  const leavingRef = React.useRef(false);
  const [filter, setFilter] = React.useState<"all" | "wrong" | "correct" | "skipped">("all");
  const retake = useMutation({
    mutationFn: () => services.exams.generateMockTest(resultTest!.config),
    onSuccess: (t) => { leavingRef.current = true; start(t); navigate("/student/mock-tests/take"); },
    onError: (e) => toast.error("Couldn't start a new attempt", { description: (e as Error).message }),
  });
  if (!result || !resultTest) return leavingRef.current ? null : <Navigate to="/student/mock-tests" replace />;

  const wrong = result.answers.filter((a, i) => a !== null && a !== resultTest.questions[i]!.correctIndex).length;
  const skipped = result.answers.filter((a) => a === null).length;
  const verdict = result.percentage >= 85 ? "Excellent work!" : result.percentage >= 70 ? "Good job!" : result.percentage >= 50 ? "Fair attempt — keep practising" : "Needs more practice";
  const items = resultTest.questions
    .map((q, i) => ({ q, i, a: result.answers[i] ?? null }))
    .filter(({ q, a }) => filter === "all" || (filter === "skipped" ? a === null : filter === "correct" ? a === q.correctIndex : a !== null && a !== q.correctIndex));

  const exportReport = () => {
    const lines = [
      "Springdale Public School — Practice test report (demo)",
      `Subject: ${result.subject}`,
      `Completed: ${formatDateTime(result.completedAt)}`,
      `Score: ${result.score}/${result.total} (${result.percentage}%)`,
      `Time taken: ${fmtDuration(result.timeTakenSecs)}`,
      "",
      "Topic breakdown:",
      ...result.topicBreakdown.map((t) => `  ${t.topic}: ${t.correct}/${t.total}`),
      "",
      `Weak topics: ${result.weakTopics.join(", ") || "None"}`,
    ];
    downloadTextFile(`mock-test-${result.subject.toLowerCase().replace(/\s+/g, "-")}.txt`, lines.join("\n"));
    toast.success("Report downloaded");
  };

  return (
    <>
      <PageHeader
        eyebrow={<Link to="/student/mock-tests" className="inline-flex items-center gap-1 hover:text-foreground"><ArrowLeft className="size-3.5" /> Mock tests</Link>}
        title={`${result.subject} · Test analysis`}
        description={`Completed ${formatDateTime(result.completedAt)}`}
        actions={
          <>
            <Button variant="outline" onClick={exportReport}><Download /> Download report</Button>
            <Button onClick={() => retake.mutate()} loading={retake.isPending}><RotateCcw /> Retake</Button>
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <Card className="flex flex-col items-center p-6 text-center">
          <RadialGauge value={result.percentage} label="Score" sublabel={`${result.score}/${result.total}`} size={170} color={result.percentage >= 70 ? "var(--chart-4)" : result.percentage >= 50 ? "var(--chart-5)" : "var(--destructive)"} />
          <p className="mt-3 font-display text-xl font-semibold">{verdict}</p>
          <div className="mt-5 grid w-full grid-cols-2 gap-3 text-left text-sm">
            <div className="flex items-center gap-2 rounded-lg border p-2.5"><CircleCheck className="size-4 text-success" /> {result.score} correct</div>
            <div className="flex items-center gap-2 rounded-lg border p-2.5"><CircleX className="size-4 text-destructive" /> {wrong} wrong</div>
            <div className="flex items-center gap-2 rounded-lg border p-2.5"><CircleMinus className="size-4 text-muted-foreground" /> {skipped} skipped</div>
            <div className="flex items-center gap-2 rounded-lg border p-2.5"><Clock className="size-4 text-primary" /> {fmtDuration(result.timeTakenSecs)}</div>
          </div>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeaderRow title="Topic-wise accuracy" description="Percentage of questions answered correctly per topic" />
            <CardContent>
              <BarCompare
                data={result.topicBreakdown.map((t) => ({ topic: t.topic, accuracy: Math.round((t.correct / t.total) * 100) }))}
                xKey="topic"
                series={[{ key: "accuracy", label: "Accuracy %" }]}
                layout="vertical"
                height={Math.max(160, result.topicBreakdown.length * 44)}
                yDomain={[0, 100]}
                formatter={(v) => `${v}%`}
                label="Topic-wise accuracy"
              />
            </CardContent>
          </Card>
          <Card className="border-primary/30">
            <CardHeaderRow title={<span className="flex items-center gap-2"><Target className="size-4 text-primary" /> What to focus on</span>} />
            <CardContent>
              {result.weakTopics.length === 0 ? (
                <p className="text-sm text-muted-foreground">No weak topics detected in this attempt — try a harder difficulty next time.</p>
              ) : (
                <>
                  <div className="flex flex-wrap gap-2">{result.weakTopics.map((t) => <Badge key={t} variant="warning"><TriangleAlert className="size-3" /> {t}</Badge>)}</div>
                  <p className="mt-3 text-sm text-muted-foreground">Review these topics with your notes, then retake a test focused on them.</p>
                  <Button asChild variant="outline" size="sm" className="mt-3">
                    <Link to={`/student/ai-assistant?q=${encodeURIComponent(`Explain ${result.weakTopics[0]} in ${result.subject} with examples`)}`}><Bot /> Ask AI Tutor about {result.weakTopics[0]}</Link>
                  </Button>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
      <Card className="mt-6">
        <CardHeaderRow
          title="Review answers"
          action={
            <Tabs value={filter} onValueChange={(v) => setFilter(v as typeof filter)}>
              <TabsList><TabsTrigger value="all">All</TabsTrigger><TabsTrigger value="wrong">Wrong</TabsTrigger><TabsTrigger value="correct">Correct</TabsTrigger><TabsTrigger value="skipped">Skipped</TabsTrigger></TabsList>
            </Tabs>
          }
        />
        <CardContent className="space-y-4">
          {items.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No questions in this category.</p>}
          {items.map(({ q, i, a }) => {
            const ok = a === q.correctIndex;
            return (
              <div key={q.id} className="rounded-xl border p-4">
                <div className="flex items-start gap-3">
                  {a === null ? <CircleMinus className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-label="Skipped" /> : ok ? <CircleCheck className="mt-0.5 size-5 shrink-0 text-success" aria-label="Correct" /> : <CircleX className="mt-0.5 size-5 shrink-0 text-destructive" aria-label="Incorrect" />}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">Q{i + 1}. {q.text}</p>
                    <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
                      {q.options.map((o, oi) => (
                        <li key={oi} className={cn("rounded-lg border px-3 py-1.5 text-sm", oi === q.correctIndex && "border-success/50 bg-success/10 font-medium", oi === a && !ok && "border-destructive/50 bg-destructive/10")}>
                          {String.fromCharCode(65 + oi)}. {o}
                          {oi === q.correctIndex && " ✓"}
                          {oi === a && !ok && " (your answer)"}
                        </li>
                      ))}
                    </ul>
                    <p className="mt-2 rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground"><span className="font-semibold text-foreground">Explanation: </span>{q.explanation}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </>
  );
}
