import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CircleCheck, Printer, Search, TriangleAlert, UserCheck } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Avatar } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState, QueryBoundary, TableSkeleton } from "@/components/common/states";
import { subjectTone } from "@/components/common/misc";
import { SelectField, TextField } from "@/components/forms";
import { useConfirm } from "@/components/common/confirm";
import { useCan } from "@/hooks";
import { services } from "@/services";
import { cn } from "@/lib/utils";
import { WEEKDAYS } from "@/constants";
import type { TimetableSlot, Weekday } from "@/types";
import { to12h } from "@/features/student/helpers";

const PERIODS = [
  { period: 1, start: "08:30", end: "09:15" }, { period: 2, start: "09:15", end: "10:00" }, { period: 3, start: "10:00", end: "10:45" }, { period: 4, start: "11:05", end: "11:50" },
  { period: 5, start: "11:50", end: "12:35" }, { period: 6, start: "13:15", end: "14:00" }, { period: 7, start: "14:00", end: "14:45" }, { period: 8, start: "14:45", end: "15:30" },
];

function SlotDialog({ slot, onClose, classId, grade }: { slot: TimetableSlot | null; onClose: () => void; classId: string; grade: number }) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const subjects = useQuery({ queryKey: ["subjects"], queryFn: () => services.admin.collections.subjects.list() });
  const teachers = useQuery({ queryKey: ["admin-teachers"], queryFn: () => services.admin.collections.teachers.list() });
  const [subject, setSubject] = React.useState("");
  const [teacherId, setTeacherId] = React.useState("");
  const [room, setRoom] = React.useState("");
  React.useEffect(() => { if (slot) { setSubject(slot.subject); setTeacherId(slot.teacherId); setRoom(slot.room); } }, [slot]);
  const subjectOpts = (subjects.data ?? []).filter((s) => s.grades.includes(grade)).map((s) => ({ value: s.name, label: s.name }));
  const teacherOpts = (teachers.data ?? []).filter((t) => t.status === "Active" && t.subjects.includes(subject)).map((t) => ({ value: t.id, label: t.name }));
  const save = useMutation({
    mutationFn: (s: TimetableSlot) => services.admin.saveTimetableSlot(s),
    onSuccess: async ({ slot: saved, conflicts }) => {
      qc.invalidateQueries({ queryKey: ["admin-timetable", classId] });
      qc.invalidateQueries({ queryKey: ["timetable-conflicts", classId] });
      if (conflicts.length && slot && slot.teacherId) {
        const c = conflicts[0]!;
        const { confirmed } = await confirm({ title: "Clash detected", description: `${c.teacherId === saved.teacherId ? `${saved.teacherName} is already teaching` : `${saved.room} is already used by`} ${c.className ?? c.classId} (${c.subject}) on ${c.day}, period ${c.period}. Keep this change anyway?`, confirmLabel: "Keep change", cancelLabel: "Undo change", tone: "destructive" });
        if (!confirmed) {
          await services.admin.saveTimetableSlot(slot);
          qc.invalidateQueries({ queryKey: ["admin-timetable", classId] });
          qc.invalidateQueries({ queryKey: ["timetable-conflicts", classId] });
          toast.info("Change undone");
          return onClose();
        }
      }
      toast.success("Timetable updated", { description: `${saved.day} · Period ${saved.period} · ${saved.subject}` });
      onClose();
    },
    onError: (e) => toast.error("Couldn't save the period", { description: (e as Error).message }),
  });
  if (!slot) return null;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">
        <DialogHeader><DialogTitle>{slot.day} · Period {slot.period}</DialogTitle><DialogDescription>{to12h(slot.start)} – {to12h(slot.end)}</DialogDescription></DialogHeader>
        <DialogBody className="space-y-4">
          <SelectField label="Subject" required placeholder="Select subject" options={subjectOpts} value={subject} onChange={(e) => { setSubject(e.target.value); setTeacherId(""); }} />
          <SelectField label="Teacher" required placeholder={teacherOpts.length ? "Select teacher" : "No teacher for this subject"} options={teacherOpts} value={teacherId} onChange={(e) => setTeacherId(e.target.value)} />
          <TextField label="Room" required value={room} onChange={(e) => setRoom(e.target.value)} maxLength={40} />
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button loading={save.isPending} disabled={!subject || !teacherId || !room.trim()} onClick={() => save.mutate({ ...slot, subject, teacherId, room: room.trim(), teacherName: "" })}>Save period</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Substitutes() {
  const [day, setDay] = React.useState<Weekday>((WEEKDAYS[new Date().getDay() - 1] ?? "Monday") as Weekday);
  const [period, setPeriod] = React.useState("1");
  const query = useQuery({ queryKey: ["substitutes", day, period], queryFn: () => services.admin.availableSubstitutes(day, Number(period)) });
  return (
    <Card>
      <CardHeaderRow title="Substitute finder" description="Teachers who are free in the selected period" action={
        <div className="flex gap-2">
          <Select aria-label="Day" value={day} onValueChange={(v) => setDay(v as Weekday)} options={WEEKDAYS.map((d) => ({ value: d, label: d }))} />
          <Select aria-label="Period" value={period} onValueChange={setPeriod} options={PERIODS.map((p) => ({ value: String(p.period), label: `P${p.period} · ${to12h(p.start)}` }))} />
        </div>
      } />
      <CardContent>
        <QueryBoundary query={query}>
          {(list) => list.length === 0 ? <EmptyState icon={Search} title="No free teachers in this period" /> : (
            <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {list.map((t) => (
                <li key={t.id} className="flex items-center gap-3 rounded-lg border p-3">
                  <Avatar name={t.name} size="sm" />
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{t.name}</p><p className="truncate text-xs text-muted-foreground">{t.subjects.join(", ")} · {t.classIds.length} classes</p></div>
                  <UserCheck className="size-4 text-success" aria-label="Available" />
                </li>
              ))}
            </ul>
          )}
        </QueryBoundary>
        <p className="mt-3 text-xs text-muted-foreground">To assign a substitute, open the class timetable and change the teacher for that period.</p>
      </CardContent>
    </Card>
  );
}

export default function AdminTimetable() {
  const can = useCan();
  const classesQ = useQuery({ queryKey: ["classes"], queryFn: () => services.admin.collections.classes.list() });
  const classes = [...(classesQ.data ?? [])].sort((a, b) => a.grade - b.grade || a.section.localeCompare(b.section));
  const [classId, setClassId] = React.useState("");
  const cid = classId || classes.find((c) => c.id === "cls_8_A")?.id || classes[0]?.id || "";
  const cls = classes.find((c) => c.id === cid);
  const tt = useQuery({ queryKey: ["admin-timetable", cid], queryFn: () => services.admin.getTimetable(cid), enabled: !!cid });
  const conflicts = useQuery({ queryKey: ["timetable-conflicts", cid], queryFn: () => services.admin.findConflicts(cid), enabled: !!cid });
  const [editing, setEditing] = React.useState<TimetableSlot | null>(null);
  const conflictIds = new Set((conflicts.data ?? []).map((c) => c.slotId));
  return (
    <>
      <PageHeader title="Timetable" description="Edit class timetables, detect teacher clashes and find substitutes." actions={<Button variant="outline" onClick={() => window.print()}><Printer /> Print</Button>} />
      <Tabs defaultValue="editor">
        <TabsList className="mb-4"><TabsTrigger value="editor">Class timetable</TabsTrigger><TabsTrigger value="subs">Substitutes</TabsTrigger></TabsList>
        <TabsContent value="editor" className="space-y-4">
          <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
            <div className="space-y-1.5"><Label htmlFor="tt-class">Class</Label><Select id="tt-class" value={cid} onValueChange={setClassId} options={classes.map((c) => ({ value: c.id, label: c.name }))} className="w-full sm:w-56" /></div>
            {conflicts.data && (conflicts.data.length ? <Badge variant="destructive" className="sm:mb-2"><TriangleAlert className="size-3" /> {conflicts.data.length} clash{conflicts.data.length > 1 ? "es" : ""}</Badge> : <Badge variant="success" className="sm:mb-2"><CircleCheck className="size-3" /> No clashes</Badge>)}
            {can("timetable.manage") && <p className="text-xs text-muted-foreground sm:mb-2 sm:ml-auto">Click any period to edit it.</p>}
          </Card>
          {conflicts.data && conflicts.data.length > 0 && (
            <Card className="border-destructive/40 bg-destructive/5 p-4 text-sm">
              <ul className="space-y-1">{conflicts.data.map((c) => <li key={c.slotId + c.with.id}>• {c.with.day}, period {c.with.period}: clashes with {c.with.className ?? c.with.classId} — {c.with.subject}, {c.with.teacherName}, {c.with.room}</li>)}</ul>
            </Card>
          )}
          <Card>
            <CardContent className="overflow-x-auto p-4">
              {tt.isPending ? <TableSkeleton /> : (
                <table className="w-full min-w-[860px] border-separate border-spacing-1.5 text-sm">
                  <caption className="sr-only">Timetable for {cls?.name}</caption>
                  <thead><tr><th className="w-20 text-left text-xs text-muted-foreground">Period</th>{WEEKDAYS.map((d) => <th key={d} className="rounded-lg bg-muted py-2 text-xs font-semibold text-muted-foreground">{d}</th>)}</tr></thead>
                  <tbody>
                    {PERIODS.map((p) => (
                      <tr key={p.period}>
                        <th className="text-left align-top text-xs font-medium text-muted-foreground"><span className="block font-semibold text-foreground">P{p.period}</span>{to12h(p.start)}</th>
                        {WEEKDAYS.map((d) => {
                          const s = tt.data?.find((x) => x.day === d && x.period === p.period);
                          const clash = s && conflictIds.has(s.id);
                          const empty: TimetableSlot = { id: `tt_${cid}_${d}_${p.period}`, classId: cid, className: cls?.name, day: d as Weekday, period: p.period, start: p.start, end: p.end, subject: "", teacherId: "", teacherName: "", room: cls?.room ?? "" };
                          const body = s ? (
                            <div className={cn("h-full rounded-lg border px-2.5 py-2 text-left", subjectTone(s.subject), clash && "ring-2 ring-destructive")}>
                              <p className="truncate text-xs font-semibold">{s.subject}</p><p className="truncate text-[11px] opacity-80">{s.teacherName}</p><p className="truncate text-[11px] opacity-70">{s.room}</p>
                            </div>
                          ) : <div className="rounded-lg border border-dashed py-4 text-center text-[11px] text-muted-foreground">{can("timetable.manage") ? "+ Add" : "—"}</div>;
                          return <td key={d} className="align-top">{can("timetable.manage") ? <button type="button" className="block w-full rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={`Edit ${d} period ${p.period}${s ? `: ${s.subject}` : ""}`} onClick={() => setEditing(s ?? empty)}>{body}</button> : body}</td>;
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="subs"><Substitutes /></TabsContent>
      </Tabs>
      {cls && <SlotDialog slot={editing} onClose={() => setEditing(null)} classId={cid} grade={cls.grade} />}
    </>
  );
}
