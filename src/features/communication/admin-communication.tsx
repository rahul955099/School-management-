import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { z } from "zod";
import { toast } from "sonner";
import { Megaphone, Pin, PinOff, Send, Siren, TriangleAlert } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/misc";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/common/page-header";
import { useConfirm } from "@/components/common/confirm";
import { SelectField, TextAreaField, TextField } from "@/components/forms";
import { CrudTable, type FieldConfig } from "@/components/data-display/crud";
import { DataTable, type Column } from "@/components/data-display/data-table";
import { useCan } from "@/hooks";
import { useAuthStore } from "@/store/auth-store";
import { services, type CollectionService } from "@/services";
import { formatDateTime, formatNumber } from "@/lib/format";
import { requiredText } from "@/lib/validation";
import type { Notice, NoticeCategory } from "@/types";
import { MessagesPanel } from "./messages-page";
import { NOTICE_VARIANT } from "./notices-page";
import { paginate } from "@/shared/schemas/pagination";

const AUDIENCES = ["Parents", "Students", "Teachers", "Staff"] as const;
const CHANNELS = ["App", "SMS", "Email"] as const;
const CATEGORIES: NoticeCategory[] = ["General", "Academic", "Examination", "Sports", "Cultural"];
type Channel = (typeof CHANNELS)[number];
/** Approximate SMS segment size (GSM-7). Unicode (e.g. Telugu/Hindi) halves this. */
const SMS_LIMIT = 160;

const broadcastSchema = z.object({
  title: z.string().trim().min(5, "Title must be at least 5 characters").max(100, "Keep the title under 100 characters"),
  body: z.string().trim().min(10, "Message must be at least 10 characters").max(2000, "Message is too long"),
  audience: z.array(z.string()).min(1, "Choose at least one audience"),
  channels: z.array(z.string()).min(1, "Choose at least one channel"),
});

function Composer({ emergency }: { emergency: boolean }) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const user = useAuthStore((s) => s.session?.user);
  const templates = useQuery({ queryKey: ["templates"], queryFn: () => services.admin.collections.templates.list() });
  const classes = useQuery({ queryKey: ["classes"], queryFn: () => services.admin.collections.classes.list() });
  const [title, setTitle] = React.useState("");
  const [body, setBody] = React.useState("");
  const [audience, setAudience] = React.useState<string[]>(emergency ? ["Parents", "Students", "Teachers", "Staff"] : ["Parents"]);
  const [channels, setChannels] = React.useState<Channel[]>(emergency ? ["App", "SMS", "Email"] : ["App"]);
  const [category, setCategory] = React.useState<NoticeCategory>("General");
  const [classId, setClassId] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const unfilled = [...new Set(body.match(/\{[a-z_]+\}/g) ?? [])];
  const send = useMutation({
    mutationFn: () => services.communication.broadcast({ title: title.trim(), body: body.trim(), audience: classId ? audience.filter((a) => a === "Parents" || a === "Students") : audience, channels, category, emergency, classIds: classId ? [classId] : undefined, postedBy: user?.name }),
    onSuccess: ({ recipients }) => {
      qc.invalidateQueries({ queryKey: ["broadcasts"] }); qc.invalidateQueries({ queryKey: ["notices"] }); qc.invalidateQueries({ queryKey: ["admin-notices"] });
      toast.success(emergency ? "Emergency alert sent" : "Broadcast sent", { description: `${formatNumber(recipients)} recipients · ${channels.join(", ")}` });
      setTitle(""); setBody(""); setErrors({});
    },
    onError: (e) => toast.error("Sending failed", { description: (e as Error).message }),
  });
  const toggle = <T extends string>(list: T[], v: T, set: (l: T[]) => void) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = broadcastSchema.safeParse({ title, body, audience: classId ? audience.filter((a) => a === "Parents" || a === "Students") : audience, channels });
    const errs: Record<string, string> = {};
    if (!r.success) for (const i of r.error.issues) errs[String(i.path[0])] ??= i.message;
    if (unfilled.length) errs.body = `Replace the placeholders before sending: ${unfilled.join(", ")}`;
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const cls = classes.data?.find((c) => c.id === classId);
    const who = cls ? `${audience.filter((a) => a === "Parents" || a === "Students").join(" & ")} of ${cls.name}` : audience.join(", ");
    const { confirmed } = await confirm(emergency
      ? { title: "Send emergency alert to everyone selected?", description: `“${title.trim()}” goes immediately to ${who} by ${channels.join(", ")} and is pinned on every dashboard. SMS cannot be recalled. Type SEND to confirm.`, confirmLabel: "Send emergency alert", tone: "destructive", requireText: "SEND" }
      : { title: `Send to ${who}?`, description: `Channels: ${channels.join(", ")}. ${channels.includes("SMS") ? "SMS charges apply and messages cannot be recalled." : "Recipients are notified in the app."}`, confirmLabel: "Send broadcast" });
    if (confirmed) send.mutate();
  };
  const smsSegments = Math.max(1, Math.ceil(body.length / SMS_LIMIT));
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {emergency && <div role="note" className="flex gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm"><Siren className="mt-0.5 size-4 shrink-0 text-destructive" /><p>Emergency alerts bypass quiet hours and notification preferences. Use only for safety-critical information (closures, weather, security). Every alert is recorded in the audit trail.</p></div>}
      <div className="grid gap-4 md:grid-cols-2">
        <SelectField label="Start from a template" placeholder="Optional" value="" onChange={(e) => { const t = templates.data?.find((x) => x.id === e.target.value); if (t) { setBody(t.body); if (!title) setTitle(t.name); toast.info("Template inserted", { description: "Replace the {placeholders} before sending." }); } }} options={(templates.data ?? []).map((t) => ({ value: t.id, label: `${t.name} (${t.channel})` }))} />
        {!emergency && <SelectField label="Category" value={category} onChange={(e) => setCategory(e.target.value as NoticeCategory)} options={CATEGORIES.map((c) => ({ value: c, label: c }))} />}
      </div>
      <TextField label="Title" required value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} error={errors.title} placeholder={emergency ? "School closed tomorrow – heavy rain warning" : "Annual Sports Day on 20 December"} />
      <TextAreaField label="Message" required rows={6} value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} error={errors.body}
        hint={channels.includes("SMS") ? `${body.length} characters · ${smsSegments} SMS segment${smsSegments > 1 ? "s" : ""} per recipient` : `${body.length}/2000`} />
      {unfilled.length > 0 && !errors.body && <p className="flex items-center gap-1.5 text-xs text-warning"><TriangleAlert className="size-3.5" /> Placeholders still to fill: {unfilled.join(", ")}</p>}
      <div className="grid gap-4 md:grid-cols-3">
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Audience <span className="text-destructive">*</span></legend>
          <div className="space-y-2">{AUDIENCES.map((a) => { const disabled = !!classId && (a === "Teachers" || a === "Staff"); return <label key={a} className={`flex items-center gap-2 text-sm ${disabled ? "opacity-50" : ""}`}><Checkbox checked={audience.includes(a) && !disabled} disabled={disabled} onCheckedChange={() => toggle(audience, a, setAudience)} /> {a}</label>; })}</div>
          {errors.audience && <p className="mt-1 text-xs text-destructive" role="alert">{errors.audience}</p>}
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Channels <span className="text-destructive">*</span></legend>
          <div className="space-y-2">{CHANNELS.map((c) => <label key={c} className="flex items-center gap-2 text-sm"><Checkbox checked={channels.includes(c)} onCheckedChange={() => toggle(channels, c, setChannels)} /> {c === "App" ? "In-app notification" : c}</label>)}</div>
          {errors.channels && <p className="mt-1 text-xs text-destructive" role="alert">{errors.channels}</p>}
        </fieldset>
        <SelectField label="Limit to class" hint="Parents & students of one section only" value={classId} onChange={(e) => setClassId(e.target.value)} options={[{ value: "", label: "Whole school" }, ...[...(classes.data ?? [])].sort((a, b) => a.grade - b.grade || a.section.localeCompare(b.section)).map((c) => ({ value: c.id, label: c.name }))]} />
      </div>
      <div className="flex justify-end gap-2 border-t pt-4">
        <Button type="button" variant="outline" disabled={!title && !body} onClick={() => { setTitle(""); setBody(""); setErrors({}); }}>Clear</Button>
        <Button type="submit" variant={emergency ? "destructive" : "default"} loading={send.isPending}>{emergency ? <Siren /> : <Send />} {emergency ? "Send emergency alert" : "Send broadcast"}</Button>
      </div>
    </form>
  );
}

/** Adapts the notice endpoints to the generic CRUD table. */
const noticeCollection: CollectionService<Notice> = {
  list: () => services.communication.listNotices(),
  listPage: async (query) => paginate(await services.communication.listNotices(), query),
  get: async (id) => { const n = (await services.communication.listNotices()).find((x) => x.id === id); if (!n) throw new Error("Notice not found"); return n; },
  create: (input) => services.communication.createNotice(input),
  update: (id, patch) => services.communication.updateNotice(id, patch),
  remove: (id) => services.communication.deleteNotice(id),
};
const noticeSchema = z.object({
  title: requiredText("Title", 120),
  body: z.string().trim().min(10, "At least 10 characters").max(4000, "Too long"),
  category: z.enum(["Academic", "Sports", "Cultural", "General", "Emergency", "Examination"]),
  audience: z.enum(["All", "Students", "Parents", "Teachers", "Staff"]),
  pinned: z.boolean(),
});
const noticeFields: FieldConfig[] = [
  { name: "title", label: "Title", required: true, span: 2 },
  { name: "category", label: "Category", type: "select", options: ["General", "Academic", "Examination", "Sports", "Cultural", "Emergency"].map((c) => ({ value: c, label: c })) },
  { name: "audience", label: "Audience", type: "select", options: ["All", "Students", "Parents", "Teachers", "Staff"].map((c) => ({ value: c, label: c })) },
  { name: "body", label: "Notice", type: "textarea", required: true, span: 2 },
  { name: "pinned", label: "Pin to top of notice board", type: "switch", span: 2 },
];
const templateSchema = z.object({ name: requiredText("Template name", 60), channel: z.enum(["SMS", "Email", "App"]), body: z.string().trim().min(10, "At least 10 characters").max(2000, "Too long") });
const templateFields: FieldConfig[] = [
  { name: "name", label: "Name", required: true },
  { name: "channel", label: "Channel", type: "select", options: ["SMS", "Email", "App"].map((c) => ({ value: c, label: c })) },
  { name: "body", label: "Message", type: "textarea", required: true, span: 2, hint: "Use {placeholders} such as {student}, {class}, {date}, {amount}. They must be filled in before sending." },
];
type Template = { id: string; name: string; channel: string; body: string };
type BroadcastRow = Awaited<ReturnType<typeof services.communication.listBroadcasts>>[number];

export default function AdminCommunication() {
  const can = useCan();
  const qc = useQueryClient();
  const user = useAuthStore((s) => s.session?.user);
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") ?? "broadcast";
  const history = useQuery({ queryKey: ["broadcasts"], queryFn: () => services.communication.listBroadcasts() });
  const pin = useMutation({
    mutationFn: (n: Notice) => services.communication.updateNotice(n.id, { pinned: !n.pinned }),
    onSuccess: (n) => { qc.invalidateQueries({ queryKey: ["admin-notices"] }); qc.invalidateQueries({ queryKey: ["notices"] }); toast.success(n.pinned ? "Notice pinned" : "Notice unpinned"); },
  });
  const noticeCols: Column<Notice>[] = [
    { id: "title", header: "Notice", sortValue: (n) => n.title, cell: (n) => <span><span className="flex items-center gap-1.5 font-medium">{n.pinned && <Pin className="size-3.5 text-primary" aria-label="Pinned" />}{n.title}</span><span className="block text-xs text-muted-foreground">{n.postedBy}</span></span> },
    { id: "cat", header: "Category", cell: (n) => <Badge variant={NOTICE_VARIANT[n.category]}>{n.category}</Badge>, hideBelow: "md" },
    { id: "aud", header: "Audience", cell: (n) => n.audience.join(", "), hideBelow: "lg" },
    { id: "date", header: "Posted", sortValue: (n) => n.postedAt, cell: (n) => formatDateTime(n.postedAt), hideBelow: "sm" },
  ];
  const histCols: Column<BroadcastRow>[] = [
    { id: "title", header: "Broadcast", sortValue: (b) => b.title, cell: (b) => <span className="flex items-center gap-2 font-medium">{b.emergency && <Badge variant="destructive">Emergency</Badge>}{b.title}</span> },
    { id: "aud", header: "Audience", cell: (b) => b.audience.join(", "), hideBelow: "md" },
    { id: "ch", header: "Channels", cell: (b) => <span className="flex flex-wrap gap-1">{b.channels.map((c) => <Badge key={c} variant="muted">{c}</Badge>)}</span>, hideBelow: "lg" },
    { id: "sent", header: "Sent", sortValue: (b) => b.sentAt, cell: (b) => formatDateTime(b.sentAt) },
    { id: "del", header: "Delivered", sortValue: (b) => b.delivered / Math.max(1, b.recipients), cell: (b) => <span className="tabular-nums">{formatNumber(b.delivered)} / {formatNumber(b.recipients)}<span className="block text-xs text-muted-foreground">{Math.round((b.delivered / Math.max(1, b.recipients)) * 100)}%</span></span> },
  ];
  return (
    <>
      <PageHeader title="Communication" description="Broadcasts, emergency alerts, the notice board, message templates and conversations." />
      <Tabs value={tab} onValueChange={(t) => setParams(t === "broadcast" ? {} : { tab: t }, { replace: true })}>
        <TabsList className="mb-4 flex-wrap">
          <TabsTrigger value="broadcast"><Megaphone className="size-4" /> Broadcast</TabsTrigger>
          {can("communication.emergency") && <TabsTrigger value="emergency"><Siren className="size-4" /> Emergency</TabsTrigger>}
          <TabsTrigger value="notices">Notice board</TabsTrigger>
          <TabsTrigger value="templates">Templates</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
          <TabsTrigger value="messages">Messages</TabsTrigger>
        </TabsList>
        <TabsContent value="broadcast"><Card><CardHeaderRow title="New broadcast" description="Also posted to the notice board for the selected audience." /><CardContent><Composer key="b" emergency={false} /></CardContent></Card></TabsContent>
        {can("communication.emergency") && <TabsContent value="emergency"><Card className="border-destructive/30"><CardHeaderRow title="Emergency alert" description="Immediate, multi-channel and pinned." /><CardContent><Composer key="e" emergency /></CardContent></Card></TabsContent>}
        <TabsContent value="notices">
          <Card className="p-4">
            <CrudTable<Notice, z.infer<typeof noticeSchema>> entityName="Notice" queryKey={["admin-notices"]} service={noticeCollection} columns={noticeCols} fields={noticeFields} schema={noticeSchema} titleOf={(n) => n.title}
              canCreate canEdit canDelete defaultSort={{ id: "date", dir: "desc" }} formSize="lg" searchText={(n) => `${n.title} ${n.body}`}
              filters={[{ id: "cat", label: "Category", options: ["General", "Academic", "Examination", "Sports", "Cultural", "Emergency"].map((c) => ({ value: c, label: c })), predicate: (n, v) => n.category === v }]}
              exportColumns={[{ header: "Title", value: (n) => n.title }, { header: "Category", value: (n) => n.category }, { header: "Audience", value: (n) => n.audience.join(", ") }, { header: "Posted by", value: (n) => n.postedBy }, { header: "Posted", value: (n) => formatDateTime(n.postedAt) }]}
              toForm={(n) => (n ? { title: n.title, body: n.body, category: n.category, audience: n.audience[0] ?? "All", pinned: !!n.pinned } : { title: "", body: "", category: "General", audience: "All", pinned: false })}
              fromForm={(v, n) => ({ title: v.title, body: v.body, category: v.category, audience: [v.audience], pinned: v.pinned, postedBy: n?.postedBy ?? user?.name ?? "Administration", postedAt: n?.postedAt ?? new Date().toISOString() })}
              view={(n) => [{ label: "Category", value: n.category }, { label: "Audience", value: n.audience.join(", ") }, { label: "Posted", value: `${formatDateTime(n.postedAt)} by ${n.postedBy}` }, { label: "Notice", value: <p className="whitespace-pre-line">{n.body}</p> }]}
              extraActions={(n) => <DropdownMenuItem onSelect={() => pin.mutate(n)}>{n.pinned ? <><PinOff /> Unpin</> : <><Pin /> Pin to top</>}</DropdownMenuItem>} />
          </Card>
        </TabsContent>
        <TabsContent value="templates">
          <Card className="p-4">
            <CrudTable<Template, z.infer<typeof templateSchema>> entityName="Template" queryKey={["templates"]} service={services.admin.collections.templates} titleOf={(t) => t.name} fields={templateFields} schema={templateSchema} canCreate canEdit canDelete formSize="lg"
              columns={[{ id: "name", header: "Template", sortValue: (t) => t.name, cell: (t) => <span><span className="block font-medium">{t.name}</span><span className="line-clamp-1 text-xs text-muted-foreground">{t.body}</span></span> }, { id: "ch", header: "Channel", cell: (t) => <Badge variant="muted">{t.channel}</Badge> }]}
              searchText={(t) => `${t.name} ${t.body}`}
              toForm={(t) => (t ? { name: t.name, channel: t.channel as "SMS", body: t.body } : { name: "", channel: "SMS", body: "" })} fromForm={(v) => v}
              view={(t) => [{ label: "Channel", value: t.channel }, { label: "Message", value: <p className="whitespace-pre-line">{t.body}</p> }]} />
          </Card>
        </TabsContent>
        <TabsContent value="history">
          <Card className="p-4">
            <DataTable data={history.data} loading={history.isPending} columns={histCols} getRowId={(b) => b.id} caption="Broadcast history" searchText={(b) => b.title} defaultSort={{ id: "sent", dir: "desc" }}
              filters={[{ id: "kind", label: "Type", options: [{ value: "e", label: "Emergency" }, { value: "n", label: "Regular" }], predicate: (b, v) => (v === "e") === b.emergency }]}
              exportConfig={{ filename: "broadcasts", title: "Broadcast history", columns: [{ header: "Title", value: (b) => b.title }, { header: "Audience", value: (b) => b.audience.join(", ") }, { header: "Channels", value: (b) => b.channels.join(", ") }, { header: "Sent", value: (b) => formatDateTime(b.sentAt) }, { header: "Recipients", value: (b) => b.recipients }, { header: "Delivered", value: (b) => b.delivered }, { header: "Emergency", value: (b) => (b.emergency ? "Yes" : "No") }] }} />
          </Card>
        </TabsContent>
        <TabsContent value="messages"><MessagesPanel heightClass="h-[calc(100dvh-16rem)]" /></TabsContent>
      </Tabs>
    </>
  );
}
