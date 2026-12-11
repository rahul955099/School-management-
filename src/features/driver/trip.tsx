import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Circle, CircleDot, Flag, MapPin, Pause, Play, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { PageSkeleton, QueryBoundary } from "@/components/common/states";
import { useConfirm } from "@/components/common/confirm";
import { services } from "@/services";
import { formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { DRIVER_KEY, tripCounts, useTrip, useTripAction } from "./hooks";
import { SimulatedNotice } from "./shared";

export default function TripPage() {
  const trip = useTrip();
  const confirm = useConfirm();
  const ready = useQuery({ queryKey: [...DRIVER_KEY, "dashboard"], queryFn: () => services.driver.getDashboard() });
  const start = useTripAction(() => services.driver.startTrip(), () => "Trip started. Drive safely.");
  const pause = useTripAction((reason?: string) => services.driver.pauseTrip(reason), () => "Trip paused");
  const resume = useTripAction(() => services.driver.resumeTrip(), () => "Trip resumed");
  const end = useTripAction(() => services.driver.endTrip(), () => "Trip ended. Thank you!");
  const arrive = useTripAction(() => services.driver.arriveAtStop(), (t) => `Arrived at ${t.stops[t.currentStopIndex - 1]?.name}`);
  const busy = start.isPending || pause.isPending || resume.isPending || end.isPending || arrive.isPending;

  return (
    <div className="space-y-5">
      <PageHeader title="Trip management" description="Start, pause, resume and end today's trip. Record each stop as you reach it." />
      <SimulatedNotice>Mock trip service: progress is kept in this browser session only. Parents and the school are not notified.</SimulatedNotice>
      <QueryBoundary query={trip} skeleton={<PageSkeleton variant="cards" />}>
        {(t) => {
          const c = tripCounts(t);
          const next = t.stops[t.currentStopIndex];
          const verified = ready.data?.verification.status === "Verified";
          const checked = !!ready.data?.checklistToday;
          return (
            <>
              <Card>
                <CardContent className="space-y-4 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm text-muted-foreground">{t.shift} · {t.vehicleRegNo}</p>
                      <h2 className="font-display text-xl font-semibold">{t.routeName}</h2>
                    </div>
                    <StatusBadge status={t.status} className="text-sm" />
                  </div>
                  <p className="text-sm" aria-live="polite">
                    {t.status === "Not started" && "The trip has not started."}
                    {t.status === "In progress" && (next ? `Next stop: ${next.name} (scheduled ${next.scheduledTime}).` : "All stops reached. Drop off every student, then end the trip.")}
                    {t.status === "Paused" && `Paused at ${formatTime(t.pauses[t.pauses.length - 1]!.from)}${t.pauses[t.pauses.length - 1]?.reason ? `: ${t.pauses[t.pauses.length - 1]!.reason}` : ""}.`}
                    {t.status === "Completed" && `Completed at ${t.endedAt ? formatTime(t.endedAt) : "—"}.`}
                    {" "}{c.onBoard} on board · {c.waiting} waiting · {c.droppedOff} dropped off · {c.absent} absent.
                  </p>

                  {t.status === "Not started" && (!verified || !checked) && (
                    <ul className="space-y-1 rounded-lg border border-warning/50 bg-warning/10 p-3 text-sm">
                      {!verified && <li>Verify your identity first. <Link className="font-medium text-primary underline" to="/driver/verification">Go to verification</Link></li>}
                      {!checked && <li>Submit today's vehicle checklist. <Link className="font-medium text-primary underline" to="/driver/checklist">Open checklist</Link></li>}
                    </ul>
                  )}

                  <div className="grid gap-3 sm:grid-cols-2">
                    {t.status === "Not started" && (
                      <Button size="lg" variant="success" className="h-14 text-base sm:col-span-2" loading={start.isPending} disabled={busy} onClick={() => start.mutate(undefined)}><Play /> Start trip</Button>
                    )}
                    {t.status === "In progress" && (
                      <>
                        <Button size="lg" className="h-14 text-base" disabled={busy || !next} loading={arrive.isPending} onClick={() => arrive.mutate(undefined)}><MapPin /> {next ? `Arrived at ${next.name}` : "All stops reached"}</Button>
                        <Button size="lg" variant="outline" className="h-14 text-base" disabled={busy} onClick={async () => {
                          const r = await confirm({ title: "Pause the trip?", description: "Use this for breakdowns, traffic stops or other delays. You can't mark students while paused.", confirmLabel: "Pause trip" });
                          if (r.confirmed) pause.mutate(r.reason);
                        }}><Pause /> Pause</Button>
                      </>
                    )}
                    {t.status === "Paused" && <Button size="lg" className="h-14 text-base" loading={resume.isPending} disabled={busy} onClick={() => resume.mutate(undefined)}><Play /> Resume trip</Button>}
                    {(t.status === "In progress" || t.status === "Paused") && (
                      <Button size="lg" variant="destructive" className="h-14 text-base" disabled={busy} onClick={async () => {
                        const r = await confirm({ title: "End today's trip?", description: c.onBoard ? `${c.onBoard} student(s) are still marked on board. Drop them off first.` : "Every student has been dropped off or marked absent.", confirmLabel: "End trip", tone: "destructive" });
                        if (r.confirmed) end.mutate(undefined);
                      }}><Square /> End trip</Button>
                    )}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeaderRow title="Stops" description={`${Math.min(t.currentStopIndex, t.stops.length)} of ${t.stops.length} reached`} />
                <CardContent>
                  <ol className="relative space-y-4 border-l-2 border-border pl-6">
                    {t.stops.map((s, i) => {
                      const done = i < t.currentStopIndex;
                      const current = i === t.currentStopIndex && t.status !== "Not started" && t.status !== "Completed";
                      const pickups = t.students.filter((x) => x.stopName === s.name).length;
                      const Icon = i === t.stops.length - 1 ? Flag : done ? CheckCircle2 : current ? CircleDot : Circle;
                      return (
                        <li key={s.name} className="relative" aria-current={current ? "step" : undefined}>
                          <Icon className={cn("absolute -left-[34px] top-0.5 size-5 rounded-full bg-card", done ? "text-success" : current ? "text-primary" : "text-muted-foreground")} aria-hidden />
                          <p className={cn("font-medium", current && "text-primary")}>{s.name}{current && <span className="sr-only"> (next stop)</span>}</p>
                          <p className="text-xs text-muted-foreground">
                            Scheduled {s.scheduledTime}{s.arrivedAt && ` · arrived ${formatTime(s.arrivedAt)}`}{i < t.stops.length - 1 ? ` · ${pickups} pickup${pickups === 1 ? "" : "s"}` : " · drop-off"}
                          </p>
                        </li>
                      );
                    })}
                  </ol>
                </CardContent>
              </Card>
            </>
          );
        }}
      </QueryBoundary>
    </div>
  );
}
