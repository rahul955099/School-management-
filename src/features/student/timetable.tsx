import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, Coffee, LayoutList, MapPin, Printer, Table2, UserRound } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState, PageSkeleton, QueryBoundary } from "@/components/common/states";
import { subjectTone } from "@/components/common/misc";
import { services } from "@/services";
import { WEEKDAYS } from "@/constants";
import { cn } from "@/lib/utils";
import type { TimetableSlot, Weekday } from "@/types";
import { slotStatus, to12h, useNow, useStudentId } from "./helpers";

const BREAKS = [{ after: 3, label: "Short break", time: "10:45 – 11:05" }, { after: 5, label: "Lunch break", time: "12:35 – 1:15" }];

export function TimetableView({ slots, title, showTeacher = true }: { slots: TimetableSlot[]; title?: string; showTeacher?: boolean }) {
  const now = useNow();
  const todayIdx = now.getDay() - 1;
  const today = (todayIdx >= 0 && todayIdx < 6 ? WEEKDAYS[todayIdx] : "Monday") as Weekday;
  const [day, setDay] = React.useState<Weekday>(today);
  const [view, setView] = React.useState<"daily" | "weekly">("daily");
  const daySlots = slots.filter((s) => s.day === day).sort((a, b) => a.period - b.period);
  const periods = [...new Set(slots.map((s) => s.period))].sort((a, b) => a - b);
  return (
    <>
      <PageHeader
        title={title ?? "Timetable"}
        description="Your weekly class schedule. The highlighted class is in session right now."
        actions={
          <>
            <Tabs value={view} onValueChange={(v) => setView(v as "daily" | "weekly")}>
              <TabsList><TabsTrigger value="daily"><LayoutList /> Daily</TabsTrigger><TabsTrigger value="weekly"><Table2 /> Weekly</TabsTrigger></TabsList>
            </Tabs>
            <Button variant="outline" onClick={() => window.print()}><Printer /> Print</Button>
          </>
        }
      />
      {view === "daily" ? (
        <>
          <Tabs value={day} onValueChange={(v) => setDay(v as Weekday)} className="mb-5">
            <TabsList className="w-full justify-start sm:w-auto">
              {WEEKDAYS.map((d) => <TabsTrigger key={d} value={d} className="gap-1.5"><span className="sm:hidden">{d.slice(0, 3)}</span><span className="hidden sm:inline">{d}</span>{d === today && <span className="size-1.5 rounded-full bg-primary" aria-label="today" />}</TabsTrigger>)}
            </TabsList>
          </Tabs>
          {daySlots.length === 0 ? <Card><EmptyState icon={CalendarDays} title="No classes" description={`There are no classes on ${day}.`} /></Card> : (
            <ol className="space-y-3">
              {daySlots.map((s) => {
                const st = slotStatus(s, now, day === today);
                const brk = BREAKS.find((b) => b.after === s.period);
                return (
                  <React.Fragment key={s.id}>
                    <li className={cn("flex flex-col gap-3 rounded-xl border p-4 shadow-xs transition sm:flex-row sm:items-center", subjectTone(s.subject), st === "live" && "ring-2 ring-primary ring-offset-2 ring-offset-background", st === "done" && "opacity-60")}>
                      <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white/70 font-display text-lg font-bold dark:bg-black/20" aria-label={`Period ${s.period}`}>{s.period}</div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-display text-base font-semibold">{s.subject}</p>
                          {st === "live" && <Badge variant="solid">● Currently in session</Badge>}
                        </div>
                        <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm opacity-85">
                          {showTeacher && <span className="flex items-center gap-1"><UserRound className="size-3.5" /> {s.teacherName}</span>}
                          <span className="flex items-center gap-1"><MapPin className="size-3.5" /> {s.room}</span>
                        </p>
                      </div>
                      <p className="shrink-0 font-semibold tabular-nums sm:text-right">{to12h(s.start)} – {to12h(s.end)}</p>
                    </li>
                    {brk && day !== "Saturday" && (
                      <li className="flex items-center gap-3 px-4 py-1 text-xs font-medium text-muted-foreground"><Coffee className="size-4" /> {brk.label} · {brk.time}<span className="h-px flex-1 bg-border" /></li>
                    )}
                  </React.Fragment>
                );
              })}
            </ol>
          )}
        </>
      ) : (
        <Card>
          <CardContent className="overflow-x-auto p-4">
            <table className="w-full min-w-[820px] border-separate border-spacing-1.5 text-sm">
              <caption className="sr-only">Weekly timetable</caption>
              <thead>
                <tr>
                  <th className="w-20 text-left text-xs font-semibold text-muted-foreground">Period</th>
                  {WEEKDAYS.map((d) => <th key={d} className={cn("rounded-lg py-2 text-xs font-semibold", d === today ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>{d}</th>)}
                </tr>
              </thead>
              <tbody>
                {periods.map((p) => {
                  const any = slots.find((s) => s.period === p)!;
                  return (
                    <tr key={p}>
                      <th className="text-left align-top text-xs font-medium text-muted-foreground"><span className="block font-semibold text-foreground">P{p}</span>{to12h(any.start)}</th>
                      {WEEKDAYS.map((d) => {
                        const s = slots.find((x) => x.day === d && x.period === p);
                        const live = s && d === today && slotStatus(s, now, true) === "live";
                        return (
                          <td key={d} className="align-top">
                            {s ? (
                              <div className={cn("h-full rounded-lg border px-2.5 py-2", subjectTone(s.subject), live && "ring-2 ring-primary")}>
                                <p className="truncate text-xs font-semibold">{s.subject}</p>
                                {showTeacher && <p className="truncate text-[11px] opacity-80">{s.teacherName}</p>}
                                <p className="truncate text-[11px] opacity-70">{s.room}</p>
                              </div>
                            ) : <div className="rounded-lg border border-dashed py-4 text-center text-[11px] text-muted-foreground">—</div>}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </>
  );
}

export default function StudentTimetable() {
  const id = useStudentId();
  const student = useQuery({ queryKey: ["student", id], queryFn: () => services.students.get(id) });
  const tt = useQuery({ queryKey: ["timetable", student.data?.classId], queryFn: () => services.students.getTimetable(student.data!.classId), enabled: !!student.data });
  return <QueryBoundary query={tt} skeleton={<PageSkeleton variant="cards" stats={0} />}>{(slots) => <TimetableView slots={slots} title={`Timetable · Grade ${student.data?.grade}-${student.data?.section}`} />}</QueryBoundary>;
}
