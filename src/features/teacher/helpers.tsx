import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SelectField, TextAreaField, TextField } from "@/components/forms";
import { useUser } from "@/store/auth-store";
import { services } from "@/services";
import type { Student } from "@/types";

export type MeetingTarget = { student: Student; className: string; subject: string };

export function useTeacherId() {
  return useUser()?.profileId ?? "";
}

export function useTeacherClasses() {
  const id = useTeacherId();
  return useQuery({ queryKey: ["teacher-classes", id], queryFn: () => services.teachers.getClasses(id), enabled: !!id });
}

const SLOTS = ["8:00 – 8:30 AM", "1:15 – 1:45 PM", "3:30 – 4:00 PM", "4:00 – 4:30 PM", "4:30 – 5:00 PM"];

/**
 * Teacher-initiated parent meeting. AI only *suggests* students who may need
 * support; the teacher reviews and decides whether to invite the parent.
 */
export function ScheduleMeetingDialog({ target, onClose }: { target: MeetingTarget | null; onClose: () => void }) {
  const user = useUser()!;
  const qc = useQueryClient();
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const [date, setDate] = React.useState(tomorrow);
  const [slot, setSlot] = React.useState(SLOTS[2]!);
  const [mode, setMode] = React.useState<"In person" | "Video call" | "Phone">("In person");
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState<string>();
  React.useEffect(() => {
    if (target) {
      setReason(`Discuss ${target.student.name.split(" ")[0]}'s progress in ${target.subject} and plan support at home.`);
      setDate(tomorrow);
      setError(undefined);
    }
  }, [target]);
  const create = useMutation({
    mutationFn: () => {
      const g = target!.student.guardians[0];
      return services.communication.requestMeeting({
        parentName: g?.name ?? "Parent", studentId: target!.student.id, studentName: target!.student.name, teacherId: user.profileId!, teacherName: user.name,
        subject: target!.subject, reason: reason.trim(), preferredDate: date, preferredSlot: slot, mode, initiatedBy: "Teacher",
      });
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["meetings"] }); qc.invalidateQueries({ queryKey: ["teacher-dashboard"] }); toast.success("Meeting invitation sent", { description: `${target!.student.guardians[0]?.name ?? "The parent"} will be asked to confirm.` }); onClose(); },
    onError: (e) => toast.error("Couldn't schedule the meeting", { description: (e as Error).message }),
  });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!date || date < new Date().toISOString().slice(0, 10)) return setError("Choose today or a future date");
    if (reason.trim().length < 10) return setError("Add a short reason (at least 10 characters)");
    create.mutate();
  };
  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="md">
        {target && (
          <form onSubmit={submit} noValidate>
            <DialogHeader>
              <DialogTitle>Invite parent to a meeting</DialogTitle>
              <DialogDescription>{target.student.name} · {target.className} · Parent: {target.student.guardians[0]?.name ?? "—"}</DialogDescription>
            </DialogHeader>
            <DialogBody className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField label="Date" type="date" required min={new Date().toISOString().slice(0, 10)} value={date} onChange={(e) => setDate(e.target.value)} />
                <SelectField label="Time slot" options={SLOTS.map((s) => ({ value: s, label: s }))} value={slot} onChange={(e) => setSlot(e.target.value)} />
              </div>
              <SelectField label="Mode" options={["In person", "Video call", "Phone"].map((m) => ({ value: m, label: m }))} value={mode} onChange={(e) => setMode(e.target.value as typeof mode)} />
              <TextAreaField label="Message to parent" required maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} error={error} />
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
              <Button type="submit" loading={create.isPending}><CalendarPlus /> Send invitation</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
