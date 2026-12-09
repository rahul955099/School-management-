import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { CalendarClock, CalendarPlus, Check, MessagesSquare, Phone, UserRound, Users, Video, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState, QueryBoundary } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { useConfirm } from "@/components/common/confirm";
import { SelectField, TextAreaField, TextField } from "@/components/forms";
import { MessagesPanel } from "@/features/communication/messages-page";
import { useSelectedChild } from "@/hooks";
import { useUser } from "@/store/auth-store";
import { services } from "@/services";
import { formatDate, timeAgo } from "@/lib/format";
import { futureDate, requiredText } from "@/lib/validation";
import type { MeetingRequest } from "@/types";
import { addToCalendar } from "./exams-events";

const SLOTS = ["8:00 – 8:30 AM", "1:15 – 1:45 PM", "3:30 – 4:00 PM", "4:00 – 4:30 PM", "4:30 – 5:00 PM"];
const MODE_ICON = { "In person": Users, "Video call": Video, Phone: Phone } as const;

const schema = z.object({
  studentId: z.string().min(1, "Select a child"),
  teacherId: z.string().min(1, "Select a teacher"),
  reason: requiredText("Reason", 500).refine((v) => v.length >= 10, "Please describe the reason in at least 10 characters"),
  preferredDate: futureDate("Preferred date"),
  preferredSlot: z.string().min(1, "Select a time slot"),
  mode: z.enum(["In person", "Video call", "Phone"]),
});
type Values = z.infer<typeof schema>;

function RequestMeetingDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const user = useUser()!;
  const qc = useQueryClient();
  const { children, childId } = useSelectedChild();
  const contacts = useQuery({ queryKey: ["contacts", user.id], queryFn: () => services.communication.listContacts(user), enabled: open });
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { studentId: childId ?? "", teacherId: "", reason: "", preferredDate: "", preferredSlot: SLOTS[2], mode: "In person" } });
  const { errors } = form.formState;
  React.useEffect(() => { if (open) form.reset({ ...form.getValues(), studentId: childId ?? "", teacherId: "", reason: "", preferredDate: "" }); }, [open]);
  const studentId = form.watch("studentId");
  const child = children.find((c) => c.id === studentId);
  const teachers = (contacts.data ?? []).filter((c) => c.role === "Teacher" && (!child || c.subtitle.includes(child.name.split(" ")[0]!)));
  const request = useMutation({
    mutationFn: (v: Values) => {
      const t = contacts.data!.find((c) => c.id === v.teacherId)!;
      return services.communication.requestMeeting({ ...v, parentName: user.name, studentName: child!.name, teacherName: t.name, subject: t.subtitle.split(" · ")[0] ?? "", initiatedBy: "Parent" });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["meetings"] });
      toast.success("Meeting requested", { description: "The teacher will confirm a time. You'll get a notification." });
      onClose();
    },
    onError: (e) => toast.error("Couldn't send the request", { description: (e as Error).message }),
  });
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="md">
        <form onSubmit={form.handleSubmit((v) => request.mutate(v))} noValidate>
          <DialogHeader><DialogTitle>Request a meeting</DialogTitle><DialogDescription>Choose a teacher and a preferred time. The teacher will confirm or suggest another slot.</DialogDescription></DialogHeader>
          <DialogBody className="space-y-4">
            {children.length > 1 && <SelectField label="Child" required options={children.map((c) => ({ value: c.id, label: `${c.name} (${c.grade}-${c.section})` }))} error={errors.studentId?.message} {...form.register("studentId", { onChange: () => form.setValue("teacherId", "") })} />}
            <SelectField label="Teacher" required placeholder={contacts.isPending ? "Loading teachers…" : "Select a teacher"} options={teachers.map((t) => ({ value: t.id, label: `${t.name} — ${t.subtitle.split(" · ")[0]}` }))} error={errors.teacherId?.message} {...form.register("teacherId")} />
            <TextAreaField label="Reason for meeting" required placeholder="e.g. Discuss Aarav's progress in algebra and how we can help at home" maxLength={500} error={errors.reason?.message} {...form.register("reason")} />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="Preferred date" type="date" required min={new Date().toISOString().slice(0, 10)} error={errors.preferredDate?.message} {...form.register("preferredDate")} />
              <SelectField label="Time slot" required options={SLOTS.map((s) => ({ value: s, label: s }))} error={errors.preferredSlot?.message} {...form.register("preferredSlot")} />
            </div>
            <SelectField label="Meeting mode" required options={(["In person", "Video call", "Phone"] as const).map((m) => ({ value: m, label: m }))} {...form.register("mode")} />
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={request.isPending}><CalendarPlus /> Send request</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function MeetingCard({ m }: { m: MeetingRequest }) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const update = useMutation({
    mutationFn: (status: MeetingRequest["status"]) => services.communication.updateMeeting(m.id, { status }),
    onSuccess: (r) => { qc.invalidateQueries({ queryKey: ["meetings"] }); toast.success(r.status === "Confirmed" ? "Meeting confirmed" : "Meeting declined"); },
    onError: (e) => toast.error("Couldn't update the meeting", { description: (e as Error).message }),
  });
  const Icon = MODE_ICON[m.mode];
  const needsResponse = m.status === "Requested" && m.initiatedBy !== "Parent";
  return (
    <Card className="p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Icon className="size-5" /></div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-medium">{m.teacherName}</p>
            <span className="text-xs text-muted-foreground">{m.subject}</span>
            <StatusBadge status={m.status} />
            {m.initiatedBy !== "Parent" && <Badge variant={m.initiatedBy === "System" ? "violet" : "info"}>{m.initiatedBy === "System" ? "Suggested by school" : "Teacher request"}</Badge>}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{m.reason}</p>
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="flex items-center gap-1"><CalendarClock className="size-3.5" /> {formatDate(m.preferredDate, "EEE, dd MMM yyyy")} · {m.preferredSlot}</span>
            <span className="flex items-center gap-1"><UserRound className="size-3.5" /> For {m.studentName}</span>
            <span>Requested {timeAgo(m.createdAt)}</span>
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          {needsResponse && (
            <>
              <Button size="sm" variant="outline" disabled={update.isPending} onClick={async () => { const { confirmed } = await confirm({ title: "Decline this meeting?", description: "The teacher will be notified. You can request another time later.", confirmLabel: "Decline", tone: "destructive" }); if (confirmed) update.mutate("Declined"); }}><X /> Decline</Button>
              <Button size="sm" loading={update.isPending} onClick={() => update.mutate("Confirmed")}><Check /> Accept</Button>
            </>
          )}
          {m.status === "Confirmed" && <Button size="sm" variant="outline" onClick={() => addToCalendar({ id: m.id, title: `Meeting with ${m.teacherName}`, date: m.preferredDate, description: m.reason })}><CalendarPlus /> Add to calendar</Button>}
        </div>
      </div>
    </Card>
  );
}

function Meetings() {
  const user = useUser()!;
  const [open, setOpen] = React.useState(false);
  const query = useQuery({ queryKey: ["meetings", "parent", user.id], queryFn: () => services.communication.listMeetings({ studentIds: user.childIds ?? [] }) });
  return (
    <>
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">Parent–teacher meetings for your children. Meetings suggested by the school are based on attendance or performance alerts and always need your confirmation.</p>
        <Button onClick={() => setOpen(true)} className="shrink-0"><CalendarPlus /> Request meeting</Button>
      </div>
      <QueryBoundary query={query}>
        {(list) => list.length === 0 ? <Card><EmptyState icon={CalendarClock} title="No meetings yet" description="Request a meeting with any of your child's teachers." /></Card> : (
          <div className="space-y-6">
            {(["Requested", "Confirmed", "Completed", "Declined"] as const).map((s) => {
              const items = list.filter((m) => m.status === s);
              if (!items.length) return null;
              return (
                <section key={s}>
                  <h2 className="mb-2 text-sm font-semibold text-muted-foreground">{s === "Requested" ? "Awaiting confirmation" : s} ({items.length})</h2>
                  <div className="space-y-3">{items.map((m) => <MeetingCard key={m.id} m={m} />)}</div>
                </section>
              );
            })}
          </div>
        )}
      </QueryBoundary>
      <RequestMeetingDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}

export default function ParentMessagesMeetings() {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "meetings" ? "meetings" : "messages";
  return (
    <>
      <PageHeader title="Messages & meetings" description="Talk to teachers and schedule parent–teacher meetings." className="mb-4" />
      <Tabs value={tab} onValueChange={(v) => setParams(v === "meetings" ? { tab: "meetings" } : {})}>
        <TabsList className="mb-4"><TabsTrigger value="messages"><MessagesSquare /> Messages</TabsTrigger><TabsTrigger value="meetings"><CalendarClock /> Meetings</TabsTrigger></TabsList>
        <TabsContent value="messages"><MessagesPanel heightClass="h-[calc(100dvh-16rem)]" /></TabsContent>
        <TabsContent value="meetings"><Meetings /></TabsContent>
      </Tabs>
    </>
  );
}
