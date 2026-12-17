import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { toast } from "sonner";
import { BookOpen, CalendarPlus, CalendarRange, Clock, MapPin } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select } from "@/components/ui/select";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState, PageSkeleton, QueryBoundary } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { subjectDot } from "@/components/common/misc";
import { services } from "@/services";
import { downloadTextFile } from "@/lib/export";
import { formatDate } from "@/lib/format";
import { cn, groupBy } from "@/lib/utils";
import type { CalendarEvent, Exam, Student } from "@/types";
import { ChildTabs, WithChild } from "./helpers";
import { to12h } from "@/features/student/helpers";

const EVENT_VARIANT: Record<CalendarEvent["category"], "default" | "success" | "warning" | "violet" | "cyan" | "muted" | "destructive" | "info"> = {
  Exam: "destructive", Holiday: "success", Sports: "cyan", Cultural: "violet", Meeting: "info", Academic: "default", PTM: "warning", Class: "muted",
};

const icsDate = (iso: string, time?: string) => `${iso.slice(0, 10).replace(/-/g, "")}${time ? `T${time.replace(":", "")}00` : ""}`;
const icsEscape = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, "\\n");

/** Downloads a standards-compliant .ics file the user can import into any calendar. */
export function addToCalendar(item: { id: string; title: string; date: string; time?: string; durationMins?: number; description?: string; location?: string }) {
  const start = icsDate(item.date, item.time);
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//School Management System//School Calendar//EN", "BEGIN:VEVENT",
    `UID:${item.id}@springdale.example`, `DTSTAMP:${format(new Date(), "yyyyMMdd'T'HHmmss")}`,
    item.time ? `DTSTART:${start}` : `DTSTART;VALUE=DATE:${start}`,
    ...(item.time && item.durationMins ? [`DURATION:PT${item.durationMins}M`] : []),
    `SUMMARY:${icsEscape(item.title)}`,
    ...(item.description ? [`DESCRIPTION:${icsEscape(item.description)}`] : []),
    ...(item.location ? [`LOCATION:${icsEscape(item.location)}`] : []),
    "END:VEVENT", "END:VCALENDAR",
  ];
  downloadTextFile(`${item.title.replace(/[^\w]+/g, "-").toLowerCase()}.ics`, lines.join("\r\n"), "text/calendar");
  toast.success("Calendar file downloaded", { description: "Open it to add the event to your calendar." });
}

function ExamRow({ e }: { e: Exam }) {
  const days = differenceInCalendarDays(parseISO(e.date), new Date());
  return (
    <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
      <div className="flex size-14 shrink-0 flex-col items-center justify-center rounded-xl bg-primary/10 text-primary">
        <span className="text-[10px] font-semibold uppercase">{formatDate(e.date, "MMM")}</span>
        <span className="font-display text-xl font-bold leading-none">{formatDate(e.date, "dd")}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 font-medium"><span className={cn("size-2 rounded-full", subjectDot(e.subject))} />{e.subject} <span className="text-muted-foreground">· {e.name}</span></p>
        <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1"><Clock className="size-3" /> {to12h(e.startTime)} · {e.durationMins} min</span>
          <span className="flex items-center gap-1"><MapPin className="size-3" /> {e.room}</span>
          <span>{e.maxMarks} marks</span>
        </p>
        {e.syllabus.length > 0 && <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">Syllabus: {e.syllabus.join(", ")}</p>}
      </div>
      <div className="flex items-center gap-2">
        {days >= 0 && e.status === "Scheduled" && <Badge variant={days <= 3 ? "warning" : "muted"}>{days === 0 ? "Today" : `In ${days} day${days === 1 ? "" : "s"}`}</Badge>}
        <StatusBadge status={e.status} />
        {days >= 0 && <Button size="icon-sm" variant="ghost" aria-label={`Add ${e.subject} exam to calendar`} onClick={() => addToCalendar({ id: e.id, title: `${e.subject} — ${e.name}`, date: e.date, time: e.startTime, durationMins: e.durationMins, location: e.room, description: `Syllabus: ${e.syllabus.join(", ")}` })}><CalendarPlus /></Button>}
      </div>
    </li>
  );
}

function ExamsAndEvents({ student }: { student: Student }) {
  const exams = useQuery({ queryKey: ["student-exams", student.id], queryFn: () => services.students.getExams(student.id) });
  const events = useQuery({ queryKey: ["events"], queryFn: () => services.admin.collections.events.list() });
  const [cat, setCat] = React.useState("all");
  const todayIso = format(new Date(), "yyyy-MM-dd");
  return (
    <Tabs defaultValue="exams">
      <TabsList className="mb-5"><TabsTrigger value="exams"><BookOpen /> Exams</TabsTrigger><TabsTrigger value="events"><CalendarRange /> School calendar</TabsTrigger></TabsList>
      <TabsContent value="exams">
        <QueryBoundary query={exams} skeleton={<PageSkeleton variant="table" stats={0} />}>
          {(list) => {
            const upcoming = list.filter((e) => e.date.slice(0, 10) >= todayIso);
            const past = list.filter((e) => e.date.slice(0, 10) < todayIso).reverse();
            return (
              <div className="space-y-6">
                <section>
                  <h2 className="mb-3 font-display text-lg font-semibold">Upcoming ({upcoming.length})</h2>
                  <Card>{upcoming.length ? <ul className="divide-y">{upcoming.map((e) => <ExamRow key={e.id} e={e} />)}</ul> : <EmptyState icon={BookOpen} title="No upcoming exams" />}</Card>
                </section>
                <section>
                  <h2 className="mb-3 font-display text-lg font-semibold">Completed ({past.length})</h2>
                  <Card>{past.length ? <ul className="divide-y">{past.map((e) => <ExamRow key={e.id} e={e} />)}</ul> : <EmptyState icon={BookOpen} title="No completed exams yet" />}</Card>
                </section>
              </div>
            );
          }}
        </QueryBoundary>
      </TabsContent>
      <TabsContent value="events">
        <QueryBoundary query={events} skeleton={<PageSkeleton variant="table" stats={0} />}>
          {(list) => {
            const cats = [...new Set(list.map((e) => e.category))];
            const upcoming = list.filter((e) => (e.endDate ?? e.date).slice(0, 10) >= todayIso && (cat === "all" || e.category === cat)).sort((a, b) => a.date.localeCompare(b.date));
            const byMonth = groupBy(upcoming, (e) => format(parseISO(e.date), "MMMM yyyy"));
            return (
              <>
                <div className="mb-4 flex justify-end"><Select aria-label="Event category" value={cat} onValueChange={setCat} options={[{ value: "all", label: "All categories" }, ...cats.map((c) => ({ value: c, label: c }))]} /></div>
                {upcoming.length === 0 ? <Card><EmptyState icon={CalendarRange} title="No upcoming events" /></Card> : (
                  <div className="space-y-6">
                    {Object.entries(byMonth).map(([month, evs]) => (
                      <section key={month}>
                        <h2 className="mb-3 font-display text-lg font-semibold">{month}</h2>
                        <div className="grid gap-3 md:grid-cols-2">
                          {evs.map((e) => (
                            <Card key={e.id}>
                              <CardContent className="flex gap-3 p-4">
                                <div className="flex size-12 shrink-0 flex-col items-center justify-center rounded-lg border">
                                  <span className="text-[10px] font-semibold uppercase text-muted-foreground">{formatDate(e.date, "EEE")}</span>
                                  <span className="font-display text-lg font-bold leading-none">{formatDate(e.date, "dd")}</span>
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-start gap-2"><p className="flex-1 font-medium">{e.title}</p><Badge variant={EVENT_VARIANT[e.category]}>{e.category}</Badge></div>
                                  {e.description && <p className="mt-0.5 text-sm text-muted-foreground">{e.description}</p>}
                                  <p className="mt-1 text-xs text-muted-foreground">{e.endDate && e.endDate !== e.date ? `Until ${formatDate(e.endDate, "dd MMM")} · ` : ""}{e.time ? `${to12h(e.time)} · ` : ""}{e.location ?? ""}</p>
                                  <Button size="sm" variant="ghost" className="-ml-2 mt-1" onClick={() => addToCalendar({ id: e.id, title: e.title, date: e.date, time: e.time, durationMins: 60, description: e.description, location: e.location })}><CalendarPlus /> Add to calendar</Button>
                                </div>
                              </CardContent>
                            </Card>
                          ))}
                        </div>
                      </section>
                    ))}
                  </div>
                )}
              </>
            );
          }}
        </QueryBoundary>
      </TabsContent>
    </Tabs>
  );
}

export default function ParentExamsEvents() {
  return (
    <>
      <PageHeader title="Exams & events" description="Exam timetable, syllabus and the school calendar." actions={<ChildTabs />} />
      <WithChild>{(child) => <ExamsAndEvents key={child.id} student={child} />}</WithChild>
    </>
  );
}
