import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Navigate, useNavigate } from "react-router";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Clock, Flag, Send, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/misc";
import { useConfirm } from "@/components/common/confirm";
import { services } from "@/services";
import { cn } from "@/lib/utils";
import { useStudentId } from "./helpers";
import { useMockTestStore } from "./mock-test-store";

export default function MockTestTake() {
  const id = useStudentId();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const { test, answers, flagged, current, startedAt, answer, toggleFlag, go, finish, reset } = useMockTestStore();
  const limit = (test?.config.durationMins ?? 0) * 60;
  const [now, setNow] = React.useState(Date.now());
  const submittedRef = React.useRef(false);

  React.useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const elapsed = startedAt ? Math.floor((now - startedAt) / 1000) : 0;
  const remaining = Math.max(0, limit - elapsed);

  const submit = useMutation({
    mutationFn: () => services.exams.submitMockTest(id, test!, answers, Math.min(elapsed, limit)),
    onSuccess: (result) => {
      submittedRef.current = true; // keep the "no test" guard below from redirecting to setup
      finish(result);
      qc.invalidateQueries({ queryKey: ["mock-history", id] });
      navigate("/student/mock-tests/result", { replace: true });
    },
    onError: (e) => {
      submittedRef.current = false;
      toast.error("Submission failed", { description: (e as Error).message });
    },
  });
  const submitRef = React.useRef(submit.mutate);
  submitRef.current = submit.mutate;

  // Auto-submit when the timer runs out.
  React.useEffect(() => {
    if (test && startedAt && remaining === 0 && !submittedRef.current) {
      submittedRef.current = true;
      toast.warning("Time's up!", { description: "Your test was submitted automatically." });
      submitRef.current();
    }
  }, [remaining, test, startedAt]);

  // Warn before closing the tab mid-test.
  React.useEffect(() => {
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, []);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (!test || target?.closest("input,textarea,[role=dialog],[role=alertdialog]")) return;
      if (e.key === "ArrowRight") go(Math.min(current + 1, test.questions.length - 1));
      if (e.key === "ArrowLeft") go(Math.max(current - 1, 0));
      if (["1", "2", "3", "4"].includes(e.key)) answer(current, Number(e.key) - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [test, current, go, answer]);

  if (!test) return submittedRef.current ? null : <Navigate to="/student/mock-tests" replace />;
  const q = test.questions[current]!;
  const answered = answers.filter((a) => a !== null).length;
  const low = remaining <= 60;

  const onSubmit = async () => {
    const un = test.questions.length - answered;
    const { confirmed } = await confirm({
      title: "Submit your test?",
      description: (
        <>
          You've answered <strong>{answered}</strong> of {test.questions.length} questions
          {un ? <> — <strong>{un} unanswered</strong> will be marked incorrect</> : ""}
          {flagged.length ? `, and ${flagged.length} are marked for review` : ""}. You can't change answers after submitting.
        </>
      ),
      confirmLabel: "Submit test",
    });
    if (confirmed) {
      submittedRef.current = true;
      submit.mutate();
    }
  };
  const onQuit = async () => {
    const { confirmed } = await confirm({ title: "Quit this test?", description: "Your answers will be discarded and this attempt won't be saved.", confirmLabel: "Quit test", tone: "destructive" });
    if (confirmed) {
      reset();
      navigate("/student/mock-tests");
    }
  };

  return (
    <div className="mx-auto max-w-6xl">
      <div className="sticky top-16 z-10 -mx-4 mb-5 flex flex-wrap items-center gap-3 border-b bg-background/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-xl sm:border">
        <div className="min-w-0 flex-1">
          <p className="font-display font-semibold">{test.config.subject} mock test</p>
          <p className="text-xs text-muted-foreground">{test.config.difficulty} · {test.questions.length} questions · {answered} answered</p>
        </div>
        <div
          role="timer"
          aria-live={low ? "assertive" : "off"}
          aria-label={`Time remaining ${Math.floor(remaining / 60)} minutes ${remaining % 60} seconds`}
          className={cn("flex items-center gap-2 rounded-lg px-3 py-1.5 font-mono text-lg font-semibold tabular-nums", low ? "animate-pulse bg-destructive/10 text-destructive" : "bg-muted")}
        >
          <Clock className="size-4" /> {String(Math.floor(remaining / 60)).padStart(2, "0")}:{String(remaining % 60).padStart(2, "0")}
        </div>
        <Button variant="ghost" onClick={onQuit}><X /> Quit</Button>
        <Button onClick={onSubmit} loading={submit.isPending}><Send /> Submit</Button>
        <Progress value={(answered / test.questions.length) * 100} className="h-1 w-full" aria-label="Questions answered" />
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_260px]">
        <Card className="p-6">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <Badge variant="secondary">Question {current + 1} of {test.questions.length}</Badge>
            <Badge variant="muted">{q.topic}</Badge>
            <Badge variant={q.difficulty === "Hard" ? "destructive" : q.difficulty === "Easy" ? "success" : "warning"}>{q.difficulty}</Badge>
            <Button size="sm" variant={flagged.includes(current) ? "secondary" : "ghost"} className="ml-auto" onClick={() => toggleFlag(current)} aria-pressed={flagged.includes(current)}>
              <Flag className={cn(flagged.includes(current) && "fill-current text-[var(--chart-5)]")} /> {flagged.includes(current) ? "Marked for review" : "Mark for review"}
            </Button>
          </div>
          <h2 className="font-display text-lg font-semibold leading-relaxed" id="q-text">{q.text}</h2>
          <div role="radiogroup" aria-labelledby="q-text" className="mt-5 space-y-2.5">
            {q.options.map((o, i) => {
              const sel = answers[current] === i;
              return (
                <button
                  key={i}
                  type="button"
                  role="radio"
                  aria-checked={sel}
                  onClick={() => answer(current, sel ? null : i)}
                  className={cn("flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition", sel ? "border-primary bg-primary/10 ring-1 ring-primary" : "hover:border-primary/40 hover:bg-accent")}
                >
                  <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold", sel && "border-primary bg-primary text-primary-foreground")}>{String.fromCharCode(65 + i)}</span>
                  {o}
                </button>
              );
            })}
          </div>
          <div className="mt-6 flex items-center justify-between">
            <Button variant="outline" disabled={current === 0} onClick={() => go(current - 1)}><ChevronLeft /> Previous</Button>
            <p className="hidden text-xs text-muted-foreground sm:block">Tip: use ← → and keys 1–4</p>
            {current < test.questions.length - 1 ? (
              <Button onClick={() => go(current + 1)}>Next <ChevronRight /></Button>
            ) : (
              <Button onClick={onSubmit} loading={submit.isPending}><Send /> Finish</Button>
            )}
          </div>
        </Card>
        <Card className="h-fit p-5">
          <p className="mb-3 text-sm font-semibold">Question navigator</p>
          <div className="grid grid-cols-5 gap-2">
            {test.questions.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => go(i)}
                aria-label={`Question ${i + 1}${answers[i] !== null ? ", answered" : ""}${flagged.includes(i) ? ", marked for review" : ""}`}
                aria-current={i === current}
                className={cn(
                  "relative flex aspect-square items-center justify-center rounded-lg border text-sm font-medium transition",
                  answers[i] !== null ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent",
                  i === current && "ring-2 ring-ring ring-offset-2 ring-offset-card",
                )}
              >
                {i + 1}
                {flagged.includes(i) && <span className="absolute -right-1 -top-1 size-2.5 rounded-full bg-[var(--chart-5)] ring-2 ring-card" />}
              </button>
            ))}
          </div>
          <ul className="mt-4 space-y-1.5 text-xs text-muted-foreground">
            <li className="flex items-center gap-2"><span className="size-3 rounded bg-primary" /> Answered ({answered})</li>
            <li className="flex items-center gap-2"><span className="size-3 rounded border" /> Not answered ({test.questions.length - answered})</li>
            <li className="flex items-center gap-2"><span className="size-3 rounded-full bg-[var(--chart-5)]" /> Marked for review ({flagged.length})</li>
          </ul>
        </Card>
      </div>
    </div>
  );
}
