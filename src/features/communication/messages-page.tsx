import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { toast } from "sonner";
import { ArrowLeft, Camera, Check, CheckCheck, FileText, MessageSquarePlus, MessagesSquare, Paperclip, SendHorizontal, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, Skeleton } from "@/components/ui/misc";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/common/page-header";
import { SearchInput } from "@/components/common/misc";
import { EmptyState, ErrorState } from "@/components/common/states";
import { services } from "@/services";
import { useUser } from "@/store/auth-store";
import { formatChatTime, formatDate, formatFileSize } from "@/lib/format";
import { cn, uid } from "@/lib/utils";
import { validateFile } from "@/lib/validation";
import { ALLOWED_DOC_EXTENSIONS, ALLOWED_IMAGE_EXTENSIONS } from "@/constants";
import type { Attachment, ChatMessage } from "@/types";

export function MessagesPanel({ heightClass = "h-[calc(100dvh-13rem)]" }: { heightClass?: string }) {
  const user = useUser()!;
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const activeId = params.get("c");
  const [q, setQ] = React.useState("");
  const [newOpen, setNewOpen] = React.useState(false);
  const convs = useQuery({ queryKey: ["conversations", user.id], queryFn: () => services.communication.listConversations(user) });
  const active = convs.data?.find((c) => c.id === activeId);

  React.useEffect(() => {
    if (!activeId && convs.data?.length && window.matchMedia("(min-width: 768px)").matches) setParams({ c: convs.data[0]!.id }, { replace: true });
  }, [activeId, convs.data, setParams]);

  React.useEffect(() => {
    if (active && active.unread > 0) services.communication.markConversationRead(user, active.id).then(() => qc.invalidateQueries({ queryKey: ["conversations", user.id] }));
  }, [active, user, qc]);

  const list = (convs.data ?? []).filter((c) => !q || `${c.participantName} ${c.subtitle} ${c.lastMessage}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <Card className={cn("flex overflow-hidden", heightClass, "min-h-[520px]")}>
      <div className={cn("w-full flex-col border-r md:flex md:w-80 lg:w-96", activeId ? "hidden" : "flex")}>
        <div className="space-y-3 border-b p-3">
          <div className="flex items-center justify-between">
            <p className="font-display font-semibold">Conversations</p>
            <Button size="sm" variant="outline" onClick={() => setNewOpen(true)}><MessageSquarePlus /> New</Button>
          </div>
          <SearchInput value={q} onChange={setQ} placeholder="Search messages…" className="sm:w-full" />
        </div>
        <div className="scrollbar-thin flex-1 overflow-y-auto">
          {convs.isPending && Array.from({ length: 5 }).map((_, i) => <div key={i} className="flex gap-3 p-4"><Skeleton className="size-10 rounded-full" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-1/2" /><Skeleton className="h-3 w-3/4" /></div></div>)}
          {convs.isError && <ErrorState error={convs.error} onRetry={() => convs.refetch()} />}
          {convs.data && list.length === 0 && <EmptyState icon={MessagesSquare} title={q ? "No matches" : "No conversations yet"} description={q ? undefined : "Start a conversation with a teacher or staff member."} />}
          <ul>
            {list.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => setParams({ c: c.id })} className={cn("flex w-full gap-3 border-b px-4 py-3.5 text-left transition hover:bg-accent/60", c.id === activeId && "bg-primary/5")} aria-current={c.id === activeId}>
                  <span className="relative">
                    <Avatar name={c.participantName} />
                    {c.online && <span className="absolute bottom-0 right-0 size-3 rounded-full border-2 border-card bg-success" aria-label="Online" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className={cn("truncate text-sm", c.unread ? "font-bold" : "font-semibold")}>{c.participantName}</span>
                      <span className="shrink-0 text-[11px] text-muted-foreground">{formatChatTime(c.lastMessageAt)}</span>
                    </span>
                    <span className="block truncate text-xs text-primary/80">{c.subtitle}</span>
                    <span className="mt-0.5 flex items-center gap-2">
                      <span className={cn("flex-1 truncate text-xs", c.unread ? "font-medium text-foreground" : "text-muted-foreground")}>{c.lastMessage}</span>
                      {c.unread > 0 && <span className="rounded-full bg-primary px-1.5 text-[10px] font-bold leading-4 text-primary-foreground">{c.unread}</span>}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className={cn("min-w-0 flex-1 flex-col", activeId ? "flex" : "hidden md:flex")}>
        {active ? <ChatThread key={active.id} conversationId={active.id} name={active.participantName} subtitle={`${active.participantRole} · ${active.subtitle}`} online={active.online} onBack={() => setParams({})} /> : <EmptyState icon={MessagesSquare} title="Select a conversation" description="Choose a conversation from the list or start a new one." className="m-auto" />}
      </div>
      <NewConversationDialog open={newOpen} onOpenChange={setNewOpen} onStarted={(id) => setParams({ c: id })} />
    </Card>
  );
}

function ChatThread({ conversationId, name, subtitle, online, onBack }: { conversationId: string; name: string; subtitle: string; online?: boolean; onBack: () => void }) {
  const user = useUser()!;
  const qc = useQueryClient();
  const [text, setText] = React.useState("");
  const [files, setFiles] = React.useState<Attachment[]>([]);
  const endRef = React.useRef<HTMLDivElement>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const imageRef = React.useRef<HTMLInputElement>(null);
  const msgs = useQuery({ queryKey: ["messages", conversationId], queryFn: () => services.communication.getMessages(conversationId) });
  const mine = (m: ChatMessage) => m.senderId === user.id || m.senderId === user.profileId;

  const send = useMutation({
    mutationFn: (v: { body: string; attachments: Attachment[] }) => services.communication.sendMessage(user, conversationId, v),
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: ["messages", conversationId] });
      const optimistic: ChatMessage = { id: uid("tmp"), conversationId, senderId: user.id, body: v.body, attachments: v.attachments, sentAt: new Date().toISOString(), status: "sending" };
      qc.setQueryData<ChatMessage[]>(["messages", conversationId], (old = []) => [...old, optimistic]);
    },
    onError: (e) => { toast.error("Message not sent", { description: (e as Error).message }); qc.invalidateQueries({ queryKey: ["messages", conversationId] }); },
    onSettled: () => { qc.invalidateQueries({ queryKey: ["messages", conversationId] }); qc.invalidateQueries({ queryKey: ["conversations", user.id] }); },
  });

  React.useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [msgs.data?.length]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() && !files.length) return;
    send.mutate({ body: text.trim(), attachments: files });
    setText("");
    setFiles([]);
  };
  const pick = (list: FileList | null, exts: string[]) => {
    for (const f of Array.from(list ?? [])) {
      const err = validateFile(f, exts, 10);
      if (err) { toast.error(f.name, { description: err }); continue; }
      setFiles((x) => [...x, { id: uid("f"), name: f.name, size: f.size, type: f.type, url: URL.createObjectURL(f) }].slice(0, 4));
    }
  };

  let lastDay = "";
  return (
    <>
      <div className="flex items-center gap-3 border-b px-4 py-3">
        <Button variant="ghost" size="icon-sm" className="md:hidden" onClick={onBack} aria-label="Back to conversations"><ArrowLeft /></Button>
        <Avatar name={name} />
        <div className="min-w-0">
          <p className="truncate font-semibold">{name}</p>
          <p className="truncate text-xs text-muted-foreground">{online ? <span className="text-success">● Online</span> : "Offline"} · {subtitle}</p>
        </div>
      </div>
      <div className="scrollbar-thin flex-1 space-y-2 overflow-y-auto bg-muted/20 px-4 py-5" aria-live="polite">
        {msgs.isPending && <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className={cn("h-12 w-2/3 rounded-2xl", i % 2 === 0 && "ml-auto")} />)}</div>}
        {msgs.data?.map((m) => {
          const day = formatDate(m.sentAt, "dd MMM yyyy");
          const showDay = day !== lastDay;
          lastDay = day;
          const me = mine(m);
          return (
            <React.Fragment key={m.id}>
              {showDay && <div className="py-2 text-center"><span className="rounded-full bg-card px-3 py-1 text-[11px] text-muted-foreground shadow-xs">{formatDate(m.sentAt, "EEEE, dd MMM")}</span></div>}
              <div className={cn("flex", me ? "justify-end" : "justify-start")}>
                <div className={cn("max-w-[80%] rounded-2xl px-3.5 py-2 text-sm shadow-xs", me ? "rounded-br-sm bg-primary text-primary-foreground" : "rounded-bl-sm border bg-card")}>
                  {m.body && <p className="whitespace-pre-wrap break-words">{m.body}</p>}
                  {m.attachments?.map((a) => (
                    a.type.startsWith("image/") && a.url ? (
                      <img key={a.id} src={a.url} alt={a.name} className="mt-1.5 max-h-48 rounded-lg" />
                    ) : (
                      <a key={a.id} href={a.url} target="_blank" rel="noreferrer" className={cn("mt-1.5 flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs", me ? "bg-white/15" : "bg-muted")}>
                        <FileText className="size-4" /> <span className="truncate">{a.name}</span> <span className="opacity-70">{formatFileSize(a.size)}</span>
                      </a>
                    )
                  ))}
                  <p className={cn("mt-1 flex items-center justify-end gap-1 text-[10px]", me ? "text-primary-foreground/75" : "text-muted-foreground")}>
                    {formatChatTime(m.sentAt)}
                    {me && (m.status === "sending" ? <Check className="size-3 opacity-60" aria-label="Sending" /> : m.status === "read" ? <CheckCheck className="size-3.5 text-cyan-200" aria-label="Read" /> : <CheckCheck className="size-3.5" aria-label="Delivered" />)}
                  </p>
                </div>
              </div>
            </React.Fragment>
          );
        })}
        <div ref={endRef} />
      </div>
      <form onSubmit={submit} className="border-t p-3">
        {files.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {files.map((f) => (
              <span key={f.id} className="flex items-center gap-1.5 rounded-lg border bg-muted/40 py-1 pl-2 pr-1 text-xs">
                <Paperclip className="size-3" /> {f.name}
                <button type="button" onClick={() => setFiles((x) => x.filter((y) => y.id !== f.id))} className="rounded p-0.5 hover:bg-muted" aria-label={`Remove ${f.name}`}><X className="size-3" /></button>
              </span>
            ))}
          </div>
        )}
        <div className="flex items-center gap-1.5">
          <input ref={fileRef} type="file" multiple className="sr-only" tabIndex={-1} accept={ALLOWED_DOC_EXTENSIONS.map((x) => `.${x}`).join(",")} onChange={(e) => { pick(e.target.files, ALLOWED_DOC_EXTENSIONS); e.target.value = ""; }} />
          <input ref={imageRef} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} onChange={(e) => { pick(e.target.files, ALLOWED_IMAGE_EXTENSIONS); e.target.value = ""; }} />
          <Button type="button" variant="ghost" size="icon" onClick={() => fileRef.current?.click()} aria-label="Attach file"><Paperclip className="size-5" /></Button>
          <Button type="button" variant="ghost" size="icon" onClick={() => imageRef.current?.click()} aria-label="Attach photo"><Camera className="size-5" /></Button>
          <Input value={text} onChange={(e) => setText(e.target.value)} placeholder={`Message ${name.split(" ")[0]}…`} aria-label="Type a message" maxLength={2000} className="flex-1" />
          <Button type="submit" size="icon" disabled={!text.trim() && !files.length} aria-label="Send message"><SendHorizontal className="size-5" /></Button>
        </div>
      </form>
    </>
  );
}

function NewConversationDialog({ open, onOpenChange, onStarted }: { open: boolean; onOpenChange: (o: boolean) => void; onStarted: (id: string) => void }) {
  const user = useUser()!;
  const qc = useQueryClient();
  const [q, setQ] = React.useState("");
  const contacts = useQuery({ queryKey: ["contacts", user.id], queryFn: () => services.communication.listContacts(user), enabled: open });
  const start = useMutation({
    mutationFn: (id: string) => services.communication.startConversation(user, id),
    onSuccess: (c) => { qc.invalidateQueries({ queryKey: ["conversations", user.id] }); onOpenChange(false); onStarted(c.id); },
    onError: (e) => toast.error("Couldn't start conversation", { description: (e as Error).message }),
  });
  const list = (contacts.data ?? []).filter((c) => !q || `${c.name} ${c.subtitle}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>New conversation</DialogTitle>
          <DialogDescription>You can message people connected to your classes or role.</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3">
          <SearchInput value={q} onChange={setQ} placeholder="Search people…" className="sm:w-full" />
          <ul className="max-h-80 space-y-1 overflow-y-auto">
            {contacts.isPending && <Skeleton className="h-14" />}
            {list.map((c) => (
              <li key={c.id}>
                <button type="button" disabled={start.isPending} onClick={() => start.mutate(c.id)} className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-accent disabled:opacity-60">
                  <Avatar name={c.name} size="sm" />
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{c.name}</span><span className="block truncate text-xs text-muted-foreground">{c.role} · {c.subtitle}</span></span>
                </button>
              </li>
            ))}
            {contacts.data && !list.length && <p className="py-6 text-center text-sm text-muted-foreground">No people found.</p>}
          </ul>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

export default function MessagesPage() {
  return (
    <>
      <PageHeader title="Messages" description="Private conversations with teachers, parents and school staff." className="mb-4" />
      <MessagesPanel />
    </>
  );
}
