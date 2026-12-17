import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowUp, BookMarked, Bot, Check, ClipboardCheck, Copy, History, Mic, MicOff, Paperclip, Plus, ShieldCheck, Sparkles, Square, ThumbsDown, ThumbsUp, Trash2, X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { Avatar, Tooltip } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { Markdown } from "@/components/common/markdown";
import { useConfirm } from "@/components/common/confirm";
import { services } from "@/services";
import { usePortal, useSelectedChild } from "@/hooks";
import { useUser } from "@/store/auth-store";
import { formatChatTime, formatFileSize } from "@/lib/format";
import { cn, uid } from "@/lib/utils";
import { validateFile } from "@/lib/validation";
import { ALLOWED_DOC_EXTENSIONS } from "@/constants";
import type { AIMessage, Attachment } from "@/types";

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
}
function getSpeechRecognition(): (new () => SpeechRecognitionLike) | null {
  const w = window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const SUBJECTS = ["Any", "Mathematics", "Science", "English", "Social Studies", "Hindi", "Computer Science"];
const GRADES = ["Grade 6", "Grade 7", "Grade 8", "Grade 9", "Grade 10"];

export function AssistantChat({ compact = false, className, title, initialPrompt }: { compact?: boolean; className?: string; title?: string; /** Pre-fills the input (not sent automatically). */ initialPrompt?: string }) {
  const user = useUser()!;
  const portal = usePortal();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const { child, children } = useSelectedChild();
  const [messages, setMessages] = React.useState<AIMessage[]>([]);
  const [conversationId, setConversationId] = React.useState<string>();
  const [input, setInput] = React.useState(initialPrompt ?? "");
  const [attachments, setAttachments] = React.useState<Attachment[]>([]);
  const [streaming, setStreaming] = React.useState<string | null>(null);
  const [thinking, setThinking] = React.useState(false);
  const [subject, setSubject] = React.useState("Any");
  const [grade, setGrade] = React.useState("Grade 8");
  const [listening, setListening] = React.useState(false);
  const [showHistory, setShowHistory] = React.useState(false);
  const abortRef = React.useRef<AbortController | null>(null);
  const recognitionRef = React.useRef<SpeechRecognitionLike | null>(null);
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const prompts = services.ai.suggestedPrompts(portal).map((p) => (portal === "parent" && child ? p.replace(/Aarav/g, child.name.split(" ")[0]!) : p));
  const history = useQuery({ queryKey: ["ai-conversations", user.id], queryFn: () => services.ai.listConversations(user), enabled: !compact });

  React.useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, streaming, thinking]);
  React.useEffect(() => () => { abortRef.current?.abort(); recognitionRef.current?.stop(); }, []);

  const busy = thinking || streaming !== null;

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    const userMsg: AIMessage = { id: uid("local"), role: "user", content: message, createdAt: new Date().toISOString(), attachments: attachments.length ? attachments : undefined };
    setMessages((m) => [...m, userMsg]);
    setInput("");
    setAttachments([]);
    setThinking(true);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const res = await services.ai.chat(
        { user, conversationId, message, attachments: userMsg.attachments, context: { subject: portal === "student" ? subject : undefined, grade: portal === "student" ? grade : undefined, childId: child?.id } },
        (partial) => { setThinking(false); setStreaming(partial); },
        ctrl.signal,
      );
      setConversationId(res.conversationId);
      setMessages((m) => [...m, res.message]);
      qc.invalidateQueries({ queryKey: ["ai-conversations", user.id] });
    } catch (e) {
      toast.error("The assistant couldn't respond", { description: (e as Error).message });
    } finally {
      setThinking(false);
      setStreaming(null);
      abortRef.current = null;
    }
  }

  const stop = () => {
    abortRef.current?.abort();
    toast("Response stopped");
  };

  const clear = async () => {
    if (!messages.length) return;
    const { confirmed } = await confirm({ title: "Clear this conversation?", description: "The messages will be removed from this chat. Saved history is kept unless you delete it.", confirmLabel: "Clear chat" });
    if (!confirmed) return;
    abortRef.current?.abort();
    setMessages([]);
    setConversationId(undefined);
  };

  const toggleVoice = () => {
    const SR = getSpeechRecognition();
    if (!SR) return toast.error("Voice input isn't supported in this browser", { description: "Try Chrome or Edge, or type your question." });
    if (listening) { recognitionRef.current?.stop(); return; }
    const r = new SR();
    r.lang = "en-IN";
    r.interimResults = true;
    r.onresult = (e) => setInput(Array.from(e.results).map((x) => x[0]!.transcript).join(""));
    r.onend = () => setListening(false);
    r.onerror = (e) => { setListening(false); if (e.error !== "aborted") toast.error("Microphone unavailable", { description: "Check browser microphone permissions." }); };
    recognitionRef.current = r;
    r.start();
    setListening(true);
  };

  const onFiles = (files: FileList | null) => {
    if (!files) return;
    for (const f of Array.from(files)) {
      const err = validateFile(f, ALLOWED_DOC_EXTENSIONS, 10);
      if (err) { toast.error(f.name, { description: err }); continue; }
      setAttachments((a) => [...a, { id: uid("att"), name: f.name, size: f.size, type: f.type }].slice(0, 3));
    }
  };

  const openConversation = (id: string) => {
    const c = history.data?.find((x) => x.id === id);
    if (!c) return;
    setMessages(c.messages);
    setConversationId(c.id);
    setShowHistory(false);
  };

  const scopeNote =
    portal === "parent" ? `Answers cover only your linked ${children.length > 1 ? "children" : "child"}${child ? ` · now: ${child.name.split(" ")[0]}` : ""}`
    : portal === "teacher" ? "Answers cover only your classes · drafts need your review"
    : portal === "student" ? "Your personal study helper · double-check important facts"
    : "School-wide data within your role's permissions";

  return (
    <div className={cn("flex min-h-0 flex-1 overflow-hidden", className)}>
      {!compact && (
        <aside className={cn("w-64 shrink-0 flex-col border-r bg-muted/20", showHistory ? "flex" : "hidden xl:flex")}>
          <div className="flex items-center justify-between gap-2 p-3">
            <p className="text-sm font-semibold">History</p>
            <Button size="sm" variant="outline" onClick={() => { setMessages([]); setConversationId(undefined); setShowHistory(false); }}>
              <Plus /> New chat
            </Button>
          </div>
          <div className="scrollbar-thin flex-1 space-y-1 overflow-y-auto p-2">
            {(history.data ?? []).length === 0 && <p className="px-2 py-6 text-center text-xs text-muted-foreground">Your conversations will appear here.</p>}
            {history.data?.map((c) => (
              <div key={c.id} className={cn("group flex items-center gap-1 rounded-lg", c.id === conversationId && "bg-accent")}>
                <button type="button" onClick={() => openConversation(c.id)} className="min-w-0 flex-1 rounded-lg px-2.5 py-2 text-left hover:bg-accent">
                  <span className="block truncate text-sm">{c.title}</span>
                  <span className="text-[11px] text-muted-foreground">{formatChatTime(c.updatedAt)} · {c.messages.length / 2} {c.messages.length === 2 ? "question" : "questions"}</span>
                </button>
                <button
                  type="button"
                  aria-label={`Delete conversation ${c.title}`}
                  className="mr-1 rounded p-1.5 text-muted-foreground opacity-0 hover:bg-destructive/10 hover:text-destructive focus:opacity-100 group-hover:opacity-100"
                  onClick={async () => {
                    const { confirmed } = await confirm({ title: "Delete this conversation?", description: "It will be removed from your history.", tone: "destructive", confirmLabel: "Delete" });
                    if (!confirmed) return;
                    await services.ai.deleteConversation(user, c.id);
                    if (c.id === conversationId) { setMessages([]); setConversationId(undefined); }
                    qc.invalidateQueries({ queryKey: ["ai-conversations", user.id] });
                  }}
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            ))}
          </div>
        </aside>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-2 border-b px-4 py-2.5">
          {!compact && (
            <Button variant="ghost" size="icon-sm" className="xl:hidden" onClick={() => setShowHistory((s) => !s)} aria-label="Toggle history" aria-expanded={showHistory}>
              <History />
            </Button>
          )}
          <div className="min-w-0 flex-1">
            {title && <p className="truncate text-sm font-semibold">{title}</p>}
            <p className="flex items-center gap-1.5 truncate text-xs text-muted-foreground"><ShieldCheck className="size-3.5 shrink-0 text-success" aria-hidden /> {scopeNote}</p>
          </div>
          {portal === "student" && (
            <div className="hidden items-center gap-1.5 sm:flex">
              <select aria-label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} className="h-8 rounded-md border bg-card px-2 text-xs">
                {SUBJECTS.map((s) => <option key={s}>{s}</option>)}
              </select>
              <select aria-label="Grade" value={grade} onChange={(e) => setGrade(e.target.value)} className="h-8 rounded-md border bg-card px-2 text-xs">
                {GRADES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
          )}
          <Tooltip content="Clear conversation">
            <Button variant="ghost" size="icon-sm" onClick={clear} disabled={!messages.length} aria-label="Clear conversation"><Trash2 /></Button>
          </Tooltip>
        </div>

        <div ref={scrollRef} className="scrollbar-thin flex-1 space-y-5 overflow-y-auto px-4 py-5" aria-live="polite">
          {messages.length === 0 && !busy && (
            <div className="mx-auto flex max-w-xl flex-col items-center py-6 text-center">
              <span className="brand-gradient mb-4 flex size-14 items-center justify-center rounded-2xl text-white shadow-glow"><Sparkles className="size-6" /></span>
              <h2 className="font-display text-lg font-semibold">How can I help{user.name ? `, ${user.name.split(" ")[0]}` : ""}?</h2>
              <p className="mt-1 text-sm text-muted-foreground">Ask a question or start with a suggestion.</p>
              <div className={cn("mt-5 grid w-full gap-2", !compact && "sm:grid-cols-2")}>
                {prompts.slice(0, compact ? 3 : 5).map((p) => (
                  <button key={p} type="button" onClick={() => send(p)} className="rounded-xl border bg-card px-3.5 py-3 text-left text-sm transition hover:border-primary/40 hover:bg-accent">
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m) => <MessageBubble key={m.id} m={m} userName={user.name} canApprove={portal === "teacher"} />)}
          {thinking && (
            <div className="flex gap-3" aria-label="Assistant is typing">
              <BotAvatar />
              <div className="flex items-center gap-1 rounded-2xl rounded-tl-sm border bg-card px-4 py-3">
                {[0, 1, 2].map((i) => <span key={i} className="typing-dot size-2 rounded-full bg-primary/70" style={{ animationDelay: `${i * 0.15}s` }} />)}
              </div>
            </div>
          )}
          {streaming !== null && (
            <div className="flex gap-3">
              <BotAvatar />
              <div className="min-w-0 max-w-[85%] rounded-2xl rounded-tl-sm border bg-card px-4 py-3">
                <Markdown content={streaming} />
                <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-primary align-middle" aria-hidden />
              </div>
            </div>
          )}
        </div>

        <div className="border-t p-3">
          {attachments.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2">
              {attachments.map((a) => (
                <span key={a.id} className="flex items-center gap-1.5 rounded-lg border bg-muted/40 py-1 pl-2 pr-1 text-xs">
                  <Paperclip className="size-3" /> {a.name} <span className="text-muted-foreground">{formatFileSize(a.size)}</span>
                  <button type="button" onClick={() => setAttachments((x) => x.filter((y) => y.id !== a.id))} className="rounded p-0.5 hover:bg-muted" aria-label={`Remove ${a.name}`}><X className="size-3" /></button>
                </span>
              ))}
            </div>
          )}
          <form
            onSubmit={(e) => { e.preventDefault(); send(input); }}
            className="flex items-end gap-2 rounded-2xl border bg-card p-1.5 shadow-xs focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/15"
          >
            <input ref={fileRef} type="file" className="sr-only" tabIndex={-1} multiple accept={ALLOWED_DOC_EXTENSIONS.map((x) => `.${x}`).join(",")} onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} />
            <Tooltip content="Attach a file">
              <Button type="button" variant="ghost" size="icon-sm" onClick={() => fileRef.current?.click()} aria-label="Attach a file"><Paperclip /></Button>
            </Tooltip>
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }}
              placeholder={listening ? "Listening… speak now" : "Ask the demo assistant…"}
              aria-label="Message to the assistant"
              rows={1}
              maxLength={2000}
              className="max-h-40 min-h-9 flex-1 resize-none border-0 bg-transparent px-1 py-1.5 shadow-none focus-visible:ring-0"
            />
            <Tooltip content={listening ? "Stop voice input" : "Voice input"}>
              <Button type="button" variant={listening ? "destructive" : "ghost"} size="icon-sm" onClick={toggleVoice} aria-label={listening ? "Stop voice input" : "Start voice input"} aria-pressed={listening} className={cn(listening && "animate-pulse-ring")}>
                {listening ? <MicOff /> : <Mic />}
              </Button>
            </Tooltip>
            {busy ? (
              <Button type="button" size="icon-sm" variant="secondary" onClick={stop} aria-label="Stop generating"><Square className="fill-current" /></Button>
            ) : (
              <Button type="submit" size="icon-sm" variant="gradient" disabled={!input.trim()} aria-label="Send message"><ArrowUp /></Button>
            )}
          </form>
          <p className="mt-1.5 text-center text-[11px] text-muted-foreground">Demo assistant: answers are pre-written samples, not a real AI model. Do not rely on them.</p>
        </div>
      </div>
    </div>
  );
}

function BotAvatar() {
  return <span className="brand-gradient flex size-8 shrink-0 items-center justify-center rounded-full text-white" aria-hidden><Bot className="size-4" /></span>;
}

function MessageBubble({ m, userName, canApprove }: { m: AIMessage; userName: string; canApprove: boolean }) {
  const [copied, setCopied] = React.useState(false);
  const [feedback, setFeedback] = React.useState<AIMessage["feedback"]>(m.feedback);
  const [approved, setApproved] = React.useState(false);
  if (m.role === "user") {
    return (
      <div className="flex justify-end gap-3">
        <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-primary px-4 py-2.5 text-sm text-primary-foreground">
          <p className="whitespace-pre-wrap">{m.content}</p>
          {m.attachments?.map((a) => <p key={a.id} className="mt-1.5 flex items-center gap-1 text-xs opacity-90"><Paperclip className="size-3" /> {a.name}</p>)}
        </div>
        <Avatar name={userName} size="sm" />
      </div>
    );
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(m.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error("Copy failed", { description: "Clipboard access was blocked by the browser." });
    }
  };
  const rate = (f: "up" | "down") => {
    setFeedback(f);
    services.ai.sendFeedback(m.id, f);
    toast.success("Thanks for the feedback", { description: f === "up" ? "Glad this helped." : "We'll use this to improve answers." });
  };
  return (
    <div className="group flex gap-3">
      <BotAvatar />
      <div className="min-w-0 max-w-[85%] space-y-2">
        <div className="rounded-2xl rounded-tl-sm border bg-card px-4 py-3">
          {m.requiresReview && (
            <div className={cn("mb-3 flex flex-wrap items-center gap-2 rounded-lg px-3 py-2 text-xs", approved ? "bg-success/10 text-success" : "bg-warning/15 text-[color-mix(in_oklch,var(--warning)_50%,var(--foreground))]")}>
              {approved ? <><ClipboardCheck className="size-3.5" /> Reviewed and saved to your drafts</> : <><ShieldCheck className="size-3.5" /> Demo draft — review before publishing or sharing</>}
              {canApprove && !approved && (
                <Button size="sm" variant="outline" className="ml-auto h-7" onClick={() => { setApproved(true); toast.success("Saved to drafts", { description: "Nothing is published until you publish it." }); }}>
                  <Check /> Mark reviewed
                </Button>
              )}
            </div>
          )}
          <Markdown content={m.content} />
          {m.sources && m.sources.length > 0 && (
            <div className="mt-3 border-t pt-2.5">
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Sources</p>
              <div className="flex flex-wrap gap-1.5">
                {m.sources.map((s) => (
                  <Badge key={s.title} variant="secondary" className="gap-1.5 rounded-md py-1">
                    <BookMarked /> {s.title} <span className="font-normal text-muted-foreground">· {s.reference}</span>
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="flex items-center gap-1 text-muted-foreground">
          <span className="mr-1 text-[11px]">{formatChatTime(m.createdAt)}</span>
          <Tooltip content={copied ? "Copied" : "Copy response"}>
            <Button variant="ghost" size="icon-sm" className="size-7" onClick={copy} aria-label="Copy response">{copied ? <Check className="text-success" /> : <Copy />}</Button>
          </Tooltip>
          <Tooltip content="Helpful">
            <Button variant="ghost" size="icon-sm" className={cn("size-7", feedback === "up" && "text-success")} onClick={() => rate("up")} aria-label="Mark response helpful" aria-pressed={feedback === "up"}><ThumbsUp /></Button>
          </Tooltip>
          <Tooltip content="Not helpful">
            <Button variant="ghost" size="icon-sm" className={cn("size-7", feedback === "down" && "text-destructive")} onClick={() => rate("down")} aria-label="Mark response not helpful" aria-pressed={feedback === "down"}><ThumbsDown /></Button>
          </Tooltip>
        </div>
      </div>
    </div>
  );
}
