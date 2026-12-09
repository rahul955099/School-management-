import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { differenceInCalendarDays, parseISO } from "date-fns";
import { toast } from "sonner";
import { CalendarDays, CalendarOff, CalendarPlus, Printer, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState, QueryBoundary, TableSkeleton } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { subjectTone } from "@/components/common/misc";
import { useConfirm } from "@/components/common/confirm";
import { SelectField, TextAreaField, TextField } from "@/components/forms";
import { useUser } from "@/store/auth-store";
import { services } from "@/services";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { WEEKDAYS } from "@/constants";
import type { LeaveRequest } from "@/types";
import { addToCalendar } from "@/features/parent/exams-events";
import { to12h } from "@/features/student/helpers";
import { useTeacherId } from "./helpers";

function WeeklySchedule() {
  const id = useTeacherId();
  const query = useQuery({ queryKey: ["teacher-schedule", id], queryFn: () => services.teachers.getSchedule(id) });
  const today = WEEKDAYS[new Date().getDay() - 1];
  return (
    <QueryBoundary query={query} skeleton={<TableSkeleton />}>
      {(slots) => {
        const periods = [...new Set(slots.map((s) => s.period))].sort((a, b) => a - b);
        return slots.length === 0 ? <Card><EmptyState icon={CalendarDays} title="No periods assigned" /></Card> : (
          <Card>
            <CardHeaderRow title="Weekly teaching schedule" description={`${slots.length} periods per week`} action={<Button size="sm" variant="outline" onClick={() => window.print()}><Printer /> Print</Button>} />
            <CardContent className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-separate border-spacing-1.5 text-sm">
                <caption className="sr-only">Weekly teaching schedule</caption>
                <thead><tr><th className="w-16 text-left text-xs text-muted-foreground">Period</th>{WEEKDAYS.map((d) => <th key={d} className={cn("rounded-lg py-2 text-xs font-semibold", d === today ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>{d}</th>)}</tr></thead>
                <tbody>
                  {periods.map((p) => {
                    const any = slots.find((s) => s.period === p)!;
                    return (
                      <tr key={p}>
                        <th className="text-left align-top text-xs font-medium text-muted-foreground"><span className="block font-semibold text-foreground">P{p}</span>{to12h(any.start)}</th>
                        {WEEKDAYS.map((d) => {
                          const s = slots.find((x) => x.day === d && x.period === p);
                          return <td key={d} className="align-top">{s ? <div className={cn("rounded-lg border px-2.5 py-2", subjectTone(s.subject))}><p className="truncate text-xs font-semibold">{s.className ?? s.classId}</p><p className="truncate text-[11px] opacity-80">{s.subject} · {s.room}</p></div> : <div className="rounded-lg border border-dashed py-3 text-center text-[11px] text-muted-foreground">Free</div>}</td>;
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </CardContent>
          </Card>
        );
      }}
    </QueryBoundary>
  );
}

function Events() {
  const id = useTeacherId();
  const query = useQuery({ queryKey: ["teacher-calendar", id], queryFn: () => services.teachers.getCalendar(id) });
  const todayIso = new Date().toISOString().slice(0, 10);
  return (
    <QueryBoundary query={query} skeleton={<TableSkeleton />}>
      {(events) => {
        const upcoming = events.filter((e) => (e.endDate ?? e.date).slice(0, 10) >= todayIso).sort((a, b) => a.date.localeCompare(b.date));
        return upcoming.length === 0 ? <Card><EmptyState icon={CalendarDays} title="No upcoming events" /></Card> : (
          <Card>
            <ul className="divide-y">
              {upcoming.map((e) => (
                <li key={e.id} className="flex items-center gap-4 p-4">
                  <div className="flex size-12 shrink-0 flex-col items-center justify-center rounded-lg bg-primary/10 text-primary"><span className="text-[10px] font-semibold uppercase">{formatDate(e.date, "MMM")}</span><span className="font-display text-lg font-bold leading-none">{formatDate(e.date, "dd")}</span></div>
                  <div className="min-w-0 flex-1"><p className="font-medium">{e.title}</p><p className="text-xs text-muted-foreground">{e.description ?? ""}{e.time ? ` · ${to12h(e.time)}` : ""}{e.location ? ` · ${e.location}` : ""}</p></div>
                  <Badge variant="muted">{e.category}</Badge>
                  <Button size="icon-sm" variant="ghost" aria-label={`Add ${e.title} to calendar`} onClick={() => addToCalendar({ id: e.id, title: e.title, date: e.date, time: e.time, durationMins: 60, description: e.description, location: e.location })}><CalendarPlus /></Button>
                </li>
              ))}
            </ul>
          </Card>
        );
      }}
    </QueryBoundary>
  );
}

function Leave() {
  const id = useTeacherId();
  const user = useUser()!;
  const qc = useQueryClient();
  const confirm = useConfirm();
  const query = useQuery({ queryKey: ["leaves"], queryFn: () => services.admin.collections.leaves.list() });
  const [open, setOpen] = React.useState(false);
  const [form, setForm] = React.useState({ type: "Casual" as LeaveRequest["type"], from: "", to: "", reason: "" });
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const todayIso = new Date().toISOString().slice(0, 10);
  const create = useMutation({
    mutationFn: () => services.admin.collections.leaves.create({ staffId: id, staffName: user.name, type: form.type, from: form.from, to: form.to, days: differenceInCalendarDays(parseISO(form.to), parseISO(form.from)) + 1, reason: form.reason.trim(), status: "Pending", appliedOn: todayIso }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["leaves"] }); toast.success("Leave request submitted", { description: "You'll be notified once the principal reviews it." }); setOpen(false); },
    onError: (e) => toast.error("Couldn't submit the request", { description: (e as Error).message }),
  });
  const withdraw = useMutation({
    mutationFn: (lid: string) => services.admin.collections.leaves.remove(lid),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["leaves"] }); toast.success("Leave request withdrawn"); },
  });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!form.from) errs.from = "Select a start date";
    else if (form.from < todayIso) errs.from = "Start date cannot be in the past";
    if (!form.to) errs.to = "Select an end date";
    else if (form.from && form.to < form.from) errs.to = "End date must be on or after the start date";
    if (form.reason.trim().length < 10) errs.reason = "Please give a reason (at least 10 characters)";
    setErrors(errs);
    if (!Object.keys(errs).length) create.mutate();
  };
  return (
    <>
      <QueryBoundary query={query} skeleton={<TableSkeleton />}>
        {(all) => {
          const mine = all.filter((l) => l.staffId === id).sort((a, b) => b.appliedOn.localeCompare(a.appliedOn));
          const used = mine.filter((l) => l.status === "Approved").reduce((s, l) => s + l.days, 0);
          return (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-4">
                {[["Casual leave", 12], ["Sick leave", 10], ["Earned leave", 15]].map(([label, total]) => {
                  const type = String(label).split(" ")[0] as LeaveRequest["type"];
                  const taken = mine.filter((l) => l.type === type && l.status === "Approved").reduce((s, l) => s + l.days, 0);
                  return <Card key={label} className="p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="font-display text-2xl font-bold">{Number(total) - taken}<span className="text-sm font-normal text-muted-foreground"> / {total} left</span></p></Card>;
                })}
                <Card className="flex items-center justify-between gap-2 p-4"><div><p className="text-xs text-muted-foreground">Days taken</p><p className="font-display text-2xl font-bold">{used}</p></div><Button size="sm" onClick={() => { setForm({ type: "Casual", from: "", to: "", reason: "" }); setErrors({}); setOpen(true); }}><CalendarOff /> Apply</Button></Card>
              </div>
              <Card>
                {mine.length === 0 ? <EmptyState icon={CalendarOff} title="No leave requests" /> : (
                  <ul className="divide-y">
                    {mine.map((l) => (
                      <li key={l.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center">
                        <div className="min-w-0 flex-1"><p className="font-medium">{l.type} leave · {l.days} day{l.days > 1 ? "s" : ""}</p><p className="text-xs text-muted-foreground">{formatDate(l.from)} – {formatDate(l.to)} · {l.reason}</p></div>
                        <StatusBadge status={l.status} />
                        {l.status === "Pending" && <Button size="sm" variant="ghost" onClick={async () => { const { confirmed } = await confirm({ title: "Withdraw this leave request?", confirmLabel: "Withdraw", tone: "destructive" }); if (confirmed) withdraw.mutate(l.id); }}><Trash2 /> Withdraw</Button>}
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          );
        }}
      </QueryBoundary>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent size="md">
          <form onSubmit={submit} noValidate>
            <DialogHeader><DialogTitle>Apply for leave</DialogTitle><DialogDescription>Your request goes to the principal for approval. Arrange a substitute for your classes if possible.</DialogDescription></DialogHeader>
            <DialogBody className="space-y-4">
              <SelectField label="Leave type" options={["Casual", "Sick", "Earned", "On Duty"].map((t) => ({ value: t, label: `${t}${t === "On Duty" ? "" : " leave"}` }))} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as LeaveRequest["type"] })} />
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField label="From" type="date" required min={todayIso} value={form.from} onChange={(e) => setForm({ ...form, from: e.target.value })} error={errors.from} />
                <TextField label="To" type="date" required min={form.from || todayIso} value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })} error={errors.to} />
              </div>
              <TextAreaField label="Reason" required maxLength={500} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} error={errors.reason} />
            </DialogBody>
            <DialogFooter><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={create.isPending}>Submit request</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default function TeacherCalendar() {
  return (
    <>
      <PageHeader title="Calendar & leave" description="Your teaching schedule, school events and leave requests." />
      <Tabs defaultValue="schedule">
        <TabsList className="mb-4"><TabsTrigger value="schedule">Weekly schedule</TabsTrigger><TabsTrigger value="events">Events</TabsTrigger><TabsTrigger value="leave">Leave</TabsTrigger></TabsList>
        <TabsContent value="schedule"><WeeklySchedule /></TabsContent>
        <TabsContent value="events"><Events /></TabsContent>
        <TabsContent value="leave"><Leave /></TabsContent>
      </Tabs>
    </>
  );
}
