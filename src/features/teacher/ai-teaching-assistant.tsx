import * as React from "react";
import { useSearchParams } from "react-router";
import { toast } from "sonner";
import { BookOpenCheck, ClipboardCheck, Copy, Download, FileText, GraduationCap, HeartHandshake, LifeBuoy, MessageSquareText, Pencil, RefreshCw, ShieldCheck, Sparkles, TriangleAlert, Users, Wand2 } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/misc";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/states";
import { Markdown } from "@/components/common/markdown";
import { SelectField, TextField } from "@/components/forms";
import { services, type AIToolKind } from "@/services";
import { downloadTextFile } from "@/lib/export";
import { cn } from "@/lib/utils";
import { AssistantChat } from "@/features/ai-assistant/assistant-chat";
import { useTeacherClasses } from "./helpers";

const TOOLS: { id: AIToolKind; label: string; description: string; icon: typeof Wand2; fields: ("topic" | "grade" | "count" | "duration" | "difficulty" | "class" | "student")[] }[] = [
  { id: "lesson-plan", label: "Lesson plan", description: "Objectives, flow, differentiation and assessment", icon: BookOpenCheck, fields: ["topic", "grade", "duration"] },
  { id: "question-paper", label: "Question paper", description: "Balanced paper with marking scheme", icon: ClipboardCheck, fields: ["topic", "grade", "count", "difficulty"] },
  { id: "mcq", label: "MCQ generator", description: "Multiple-choice questions with answers", icon: Wand2, fields: ["topic", "grade", "count", "difficulty"] },
  { id: "worksheet", label: "Worksheet", description: "Practice worksheet with graded sections", icon: GraduationCap, fields: ["topic", "grade", "count"] },
  { id: "weak-summary", label: "Weak-student summary", description: "Summarise who needs support and why", icon: Users, fields: ["class"] },
  { id: "remedial", label: "Remedial plan", description: "3-week plan for students who need support", icon: LifeBuoy, fields: ["class", "topic"] },
  { id: "parent-summary", label: "Parent meeting summary", description: "Plain-language summary for a PTM", icon: HeartHandshake, fields: ["student", "topic"] },
];

function Generator() {
  const [params, setParams] = useSearchParams();
  const classes = useTeacherClasses();
  const toolId = (TOOLS.find((t) => t.id === params.get("tool"))?.id ?? "lesson-plan") as AIToolKind;
  const tool = TOOLS.find((t) => t.id === toolId)!;
  const firstClass = classes.data?.[0];
  const [inputs, setInputs] = React.useState({ topic: "", grade: "8", count: "10", duration: "40", difficulty: "Medium", class: "", student: "" });
  const [output, setOutput] = React.useState("");
  const [streaming, setStreaming] = React.useState(false);
  const [editing, setEditing] = React.useState(false);
  const [reviewed, setReviewed] = React.useState(false);
  const [error, setError] = React.useState<string>();
  React.useEffect(() => {
    if (firstClass && !inputs.class) setInputs((s) => ({ ...s, class: firstClass.id, grade: String(firstClass.grade), topic: s.topic }));
  }, [firstClass, inputs.class]);

  const generate = async () => {
    if (tool.fields.includes("topic") && inputs.topic.trim().length < 3 && tool.id !== "remedial" && tool.id !== "parent-summary") return setError("Enter a topic (at least 3 characters)");
    if (tool.fields.includes("student") && inputs.student.trim().length < 3) return setError("Enter the student's name");
    setError(undefined);
    setOutput("");
    setReviewed(false);
    setEditing(false);
    setStreaming(true);
    try {
      const cls = classes.data?.find((c) => c.id === inputs.class);
      const text = await services.ai.generate(tool.id, {
        topic: inputs.topic.trim() || cls?.subject || "", grade: inputs.grade, count: Number(inputs.count), duration: Number(inputs.duration), difficulty: inputs.difficulty,
        className: cls?.name ?? "", subject: cls?.subject ?? "", student: inputs.student.trim(),
      }, (partial) => setOutput(partial));
      setOutput(text);
    } catch (e) {
      toast.error("Generation failed", { description: (e as Error).message });
    } finally {
      setStreaming(false);
    }
  };
  const fileBase = `${tool.id}-${(inputs.topic || "draft").toLowerCase().replace(/\W+/g, "-")}`;
  const set = (k: keyof typeof inputs) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setInputs((s) => ({ ...s, [k]: e.target.value }));
  const unique = [...new Map((classes.data ?? []).map((c) => [c.id, c])).values()];

  return (
    <div className="grid gap-6 xl:grid-cols-[340px_minmax(0,1fr)]">
      <div className="space-y-4">
        <Card>
          <CardContent className="grid gap-1.5 p-2" role="tablist" aria-label="Assistant tools">
            {TOOLS.map((t) => (
              <button key={t.id} type="button" role="tab" aria-selected={t.id === toolId} onClick={() => { setParams({ tool: t.id }); setOutput(""); setReviewed(false); setError(undefined); }}
                className={cn("flex items-start gap-3 rounded-lg px-3 py-2.5 text-left transition", t.id === toolId ? "bg-primary/10 text-primary" : "hover:bg-accent")}>
                <t.icon className="mt-0.5 size-4.5 shrink-0" />
                <span><span className="block text-sm font-medium">{t.label}</span><span className="block text-xs text-muted-foreground">{t.description}</span></span>
              </button>
            ))}
          </CardContent>
        </Card>
      </div>
      <div className="space-y-4">
        <Card>
          <CardHeaderRow title={tool.label} description={tool.description} />
          <CardContent>
            <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void generate(); }} noValidate>
              {tool.fields.includes("class") && <SelectField label="Class" options={unique.map((c) => ({ value: c.id, label: `${c.name} · ${c.subject}` }))} value={inputs.class} onChange={set("class")} />}
              {tool.fields.includes("student") && <TextField label="Student name" required placeholder="e.g. Aarav Sharma" value={inputs.student} onChange={set("student")} maxLength={80} />}
              {tool.fields.includes("topic") && <TextField label={tool.id === "remedial" || tool.id === "parent-summary" ? "Focus area (optional)" : "Topic / chapter"} required={tool.id !== "remedial" && tool.id !== "parent-summary"} placeholder="e.g. Squares and Square Roots" value={inputs.topic} onChange={set("topic")} maxLength={120} />}
              {tool.fields.includes("grade") && <SelectField label="Grade" options={Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: `Grade ${i + 1}` }))} value={inputs.grade} onChange={set("grade")} />}
              {tool.fields.includes("count") && <SelectField label="Number of questions" options={["5", "10", "15", "20"].map((n) => ({ value: n, label: n }))} value={inputs.count} onChange={set("count")} />}
              {tool.fields.includes("duration") && <SelectField label="Lesson length" options={["35", "40", "45", "60", "80"].map((n) => ({ value: n, label: `${n} minutes` }))} value={inputs.duration} onChange={set("duration")} />}
              {tool.fields.includes("difficulty") && <SelectField label="Difficulty" options={["Easy", "Medium", "Hard", "Mixed"].map((n) => ({ value: n, label: n }))} value={inputs.difficulty} onChange={set("difficulty")} />}
              {error && <p className="text-sm text-destructive sm:col-span-2" role="alert">{error}</p>}
              <div className="sm:col-span-2"><Button type="submit" variant="gradient" loading={streaming}><Sparkles /> {streaming ? "Generating…" : output ? "Regenerate" : "Generate draft"}</Button></div>
            </form>
          </CardContent>
        </Card>
        <Card>
          <CardHeaderRow title={<span className="flex items-center gap-2">Draft output {output && <Badge variant={reviewed ? "success" : "warning"}>{reviewed ? <><ShieldCheck className="size-3" /> Reviewed</> : "Needs review"}</Badge>}</span>}
            action={output && !streaming ? <Button size="sm" variant="ghost" onClick={() => setEditing((e) => !e)}><Pencil /> {editing ? "Preview" : "Edit"}</Button> : undefined} />
          <CardContent>
            {!output && !streaming ? <EmptyState icon={FileText} title="No draft yet" description="Fill in the details and generate a draft. You'll review and edit it before using it." /> : (
              <>
                {editing ? <Textarea aria-label="Edit draft" value={output} onChange={(e) => { setOutput(e.target.value); setReviewed(false); }} className="min-h-96 font-mono text-sm" /> : <div className="max-h-[60vh] overflow-y-auto rounded-lg border bg-muted/20 p-4"><Markdown content={output} />{streaming && <span className="ml-1 inline-block h-4 w-2 animate-pulse bg-primary align-middle" />}</div>}
                {!streaming && (
                  <div className="mt-4 space-y-3 border-t pt-4">
                    <div className="flex items-start gap-2 rounded-lg bg-warning/10 p-3 text-xs">
                      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-[color-mix(in_oklch,var(--warning)_60%,var(--foreground))]" />
                      <p>Demo drafts are sample text and can contain mistakes. Check facts, answers and tone, and make sure the content is appropriate for your students before sharing it.</p>
                    </div>
                    <div className="flex items-center gap-2"><Checkbox id="reviewed" checked={reviewed} onCheckedChange={(v) => setReviewed(!!v)} /><Label htmlFor="reviewed">I have reviewed this draft and it is ready to use</Label></div>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="outline" disabled={!reviewed} onClick={async () => { await navigator.clipboard.writeText(output); toast.success("Copied to clipboard"); }}><Copy /> Copy</Button>
                      <Button variant="outline" disabled={!reviewed} onClick={() => { downloadTextFile(`${fileBase}.md`, output, "text/markdown"); toast.success("Draft downloaded"); }}><Download /> Download</Button>
                      <Button variant="ghost" onClick={() => void generate()}><RefreshCw /> Regenerate</Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function AITeachingAssistant() {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tool") ? "tools" : params.get("tab") === "chat" || params.get("q") ? "chat" : "tools";
  return (
    <>
      <PageHeader title={<span className="flex items-center gap-2"><Sparkles className="size-6 text-primary" /> Teaching Assistant (Demo)</span>} description="Generate lesson plans, question papers and summaries. Every output is a draft that you review before use." />
      <Tabs value={tab} onValueChange={(v) => setParams(v === "chat" ? { tab: "chat" } : { tool: "lesson-plan" })}>
        <TabsList className="mb-4"><TabsTrigger value="tools"><Wand2 /> Teaching tools</TabsTrigger><TabsTrigger value="chat"><MessageSquareText /> Chat & voice</TabsTrigger></TabsList>
        <TabsContent value="tools"><Generator /></TabsContent>
        <TabsContent value="chat">
          <Card className="flex h-[calc(100dvh-15rem)] min-h-[520px] overflow-hidden"><AssistantChat title="Teaching Assistant (Demo)" initialPrompt={params.get("q")?.slice(0, 500) ?? undefined} /></Card>
        </TabsContent>
      </Tabs>
    </>
  );
}
