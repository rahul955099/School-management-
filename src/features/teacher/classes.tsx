import * as React from "react";
import { Link } from "react-router";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowRight, BookOpen, CalendarCheck, Clock, DoorOpen, Megaphone, Star, TrendingUp, Users } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox, Progress } from "@/components/ui/misc";
import { Label } from "@/components/ui/label";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState, PageSkeleton, QueryBoundary } from "@/components/common/states";
import { subjectTone } from "@/components/common/misc";
import { TextAreaField, TextField } from "@/components/forms";
import { useConfirm } from "@/components/common/confirm";
import { useUser } from "@/store/auth-store";
import { services, type TeacherClass } from "@/services";
import { cn } from "@/lib/utils";
import { to12h } from "@/features/student/helpers";
import { useTeacherClasses } from "./helpers";

export function AnnouncementDialog({ classes, open, onClose }: { classes: TeacherClass[]; open: boolean; onClose: () => void }) {
  const user = useUser()!;
  const confirm = useConfirm();
  const [selected, setSelected] = React.useState<string[]>([]);
  const [title, setTitle] = React.useState("");
  const [body, setBody] = React.useState("");
  const [toParents, setToParents] = React.useState(true);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  React.useEffect(() => { if (open) { setSelected(classes.length === 1 ? [classes[0]!.id] : []); setTitle(""); setBody(""); setErrors({}); } }, [open, classes]);
  const send = useMutation({
    mutationFn: () => services.communication.broadcast({ title: title.trim(), body: body.trim(), audience: toParents ? ["Students", "Parents"] : ["Students"], channels: ["App"], category: "Academic", classIds: selected, postedBy: user.name }),
    onSuccess: (r) => { toast.success("Announcement sent", { description: `Delivered to ${r.recipients} recipients.` }); onClose(); },
    onError: (e) => toast.error("Couldn't send the announcement", { description: (e as Error).message }),
  });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!selected.length) errs.classes = "Select at least one class";
    if (title.trim().length < 3) errs.title = "Title must be at least 3 characters";
    if (body.trim().length < 10) errs.body = "Message must be at least 10 characters";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const names = classes.filter((c) => selected.includes(c.id)).map((c) => c.name).join(", ");
    const { confirmed } = await confirm({ title: "Send announcement?", description: `“${title.trim()}” will be sent to students${toParents ? " and parents" : ""} of ${names}.`, confirmLabel: "Send" });
    if (confirmed) send.mutate();
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="md">
        <form onSubmit={submit} noValidate>
          <DialogHeader><DialogTitle>Class announcement</DialogTitle><DialogDescription>Posted to the notice board and sent as an in-app notification.</DialogDescription></DialogHeader>
          <DialogBody className="space-y-4">
            <fieldset>
              <legend className="mb-2 text-sm font-medium">Classes <span className="text-destructive">*</span></legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {classes.map((c) => (
                  <label key={c.id} className="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm">
                    <Checkbox checked={selected.includes(c.id)} onCheckedChange={(v) => setSelected(v ? [...selected, c.id] : selected.filter((x) => x !== c.id))} />
                    {c.name} <span className="text-xs text-muted-foreground">· {c.subject}</span>
                  </label>
                ))}
              </div>
              {errors.classes && <p className="mt-1 text-xs text-destructive" role="alert">{errors.classes}</p>}
            </fieldset>
            <TextField label="Title" required maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} error={errors.title} />
            <TextAreaField label="Message" required maxLength={1000} value={body} onChange={(e) => setBody(e.target.value)} error={errors.body} placeholder="e.g. Unit Test 3 will cover chapters 5–7. Please revise the exercises." />
            <div className="flex items-center gap-2"><Checkbox id="ann-parents" checked={toParents} onCheckedChange={(v) => setToParents(!!v)} /><Label htmlFor="ann-parents">Also notify parents</Label></div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={send.isPending}><Megaphone /> Send announcement</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function TeacherClasses() {
  const query = useTeacherClasses();
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <PageHeader title="My classes" description="Classes and subjects you teach this academic year." actions={<Button onClick={() => setOpen(true)} disabled={!query.data?.length}><Megaphone /> Send announcement</Button>} />
      <QueryBoundary query={query} skeleton={<PageSkeleton variant="cards" stats={0} />}>
        {(list) => list.length === 0 ? <Card><EmptyState icon={BookOpen} title="No classes assigned" description="Contact the academic coordinator to get classes assigned." /></Card> : (
          <>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {list.map((c) => (
                <Card key={`${c.id}-${c.subject}`} className="flex flex-col overflow-hidden">
                  <div className={cn("flex items-start justify-between border-b px-5 py-4", subjectTone(c.subject))}>
                    <div><p className="font-display text-lg font-semibold">{c.name}</p><p className="text-sm opacity-85">{c.subject}</p></div>
                    {c.isClassTeacher && <Badge variant="solid"><Star className="size-3" /> Class teacher</Badge>}
                  </div>
                  <CardContent className="flex flex-1 flex-col gap-4 p-5">
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div><Users className="mx-auto size-4 text-muted-foreground" /><p className="mt-1 font-display font-bold">{c.studentCount}</p><p className="text-[11px] text-muted-foreground">Students</p></div>
                      <div><CalendarCheck className="mx-auto size-4 text-muted-foreground" /><p className="mt-1 font-display font-bold">{c.averageAttendance}%</p><p className="text-[11px] text-muted-foreground">Attendance</p></div>
                      <div><TrendingUp className="mx-auto size-4 text-muted-foreground" /><p className="mt-1 font-display font-bold">{c.averageScore}%</p><p className="text-[11px] text-muted-foreground">Avg. score</p></div>
                    </div>
                    <div><div className="mb-1 flex justify-between text-xs"><span className="text-muted-foreground">Syllabus completed</span><span className="font-semibold">{c.syllabusProgress}%</span></div><Progress value={c.syllabusProgress} aria-label={`${c.name} syllabus progress`} /></div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1"><DoorOpen className="size-3.5" /> {c.room}</span>
                      {c.nextPeriod && <span className="flex items-center gap-1"><Clock className="size-3.5" /> Next: {c.nextPeriod.day.slice(0, 3)} {to12h(c.nextPeriod.start)}</span>}
                    </div>
                    <Button asChild variant="outline" className="mt-auto"><Link to={`/teacher/classes/${c.id}`}>Open class <ArrowRight /></Link></Button>
                  </CardContent>
                </Card>
              ))}
            </div>
            <AnnouncementDialog classes={list} open={open} onClose={() => setOpen(false)} />
          </>
        )}
      </QueryBoundary>
    </>
  );
}
