import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { ArrowDownToLine, ArrowRight, ArrowUpFromLine, Bus, ClipboardCheck, Navigation, Phone, Route as RouteIcon, ScanFace, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Avatar } from "@/components/ui/misc";
import { StatCard } from "@/components/common/stat-card";
import { StatusBadge } from "@/components/common/status-badge";
import { PageSkeleton, QueryBoundary } from "@/components/common/states";
import { services } from "@/services";
import { formatDate, formatPhone, formatTime } from "@/lib/format";
import { DRIVER_KEY, tripCounts } from "./hooks";

export default function DriverDashboard() {
  const query = useQuery({ queryKey: [...DRIVER_KEY, "dashboard"], queryFn: () => services.driver.getDashboard() });
  return (
    <QueryBoundary query={query} skeleton={<PageSkeleton />}>
      {(d) => {
        const c = tripCounts(d.trip);
        const nextStop = d.trip.stops[d.trip.currentStopIndex];
        const ready = d.verification.status === "Verified" && !!d.checklistToday;
        return (
          <div className="space-y-5">
            <div className="flex items-center gap-4">
              <Avatar name={d.profile.driver.name} size="lg" />
              <div className="min-w-0">
                <p className="text-sm text-muted-foreground">{format(new Date(), "EEEE, dd MMM")} · {d.profile.employeeId}</p>
                <h1 className="font-display text-2xl font-bold">Hello, {d.profile.driver.name.split(" ")[0]}</h1>
                <p className="truncate text-sm text-muted-foreground">{d.profile.schoolName}</p>
              </div>
            </div>

            <Card className="overflow-hidden">
              <div className="brand-gradient px-5 py-4 text-white">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="flex items-center gap-2 text-sm font-medium"><Bus className="size-4" aria-hidden /> {d.profile.vehicle.regNo} · {d.profile.vehicle.type}</p>
                  <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-semibold">{d.trip.shift} trip: {d.trip.status}</span>
                </div>
                <p className="mt-1 flex items-center gap-2 font-display text-lg font-semibold"><RouteIcon className="size-5" aria-hidden /> {d.profile.route.code} · {d.profile.route.name}</p>
                <p className="mt-1 text-sm text-white/85">
                  {d.trip.status === "Not started" ? `First stop ${d.trip.stops[0]?.name} at ${d.trip.stops[0]?.scheduledTime}` : d.trip.status === "Completed" ? `Completed at ${d.trip.endedAt ? formatTime(d.trip.endedAt) : "—"}` : nextStop ? `Next stop: ${nextStop.name} (${nextStop.scheduledTime})` : "All stops reached"}
                </p>
              </div>
              <CardContent className="grid gap-3 p-4 sm:grid-cols-3">
                <Button asChild size="lg" className="h-14 w-full text-base"><Link to="/driver/trip"><Navigation /> {d.trip.status === "Not started" ? "Start trip" : "Manage trip"}</Link></Button>
                <Button asChild size="lg" variant="outline" className="h-14 w-full text-base"><Link to="/driver/pickup"><ArrowUpFromLine /> Pickup</Link></Button>
                <Button asChild size="lg" variant="outline" className="h-14 w-full text-base"><Link to="/driver/drop-off"><ArrowDownToLine /> Drop-off</Link></Button>
              </CardContent>
            </Card>

            {!ready && d.trip.status === "Not started" && (
              <Card>
                <CardHeaderRow title="Before you start" description="Both steps are needed before the trip can begin." />
                <CardContent className="grid gap-3 sm:grid-cols-2">
                  <Link to="/driver/verification" className="flex items-center justify-between gap-3 rounded-xl border p-4 transition hover:border-primary/40 hover:bg-accent/40">
                    <span className="flex items-center gap-3"><ScanFace className="size-5 text-primary" aria-hidden /><span className="font-medium">Identity verification</span></span>
                    <StatusBadge status={d.verification.status} />
                  </Link>
                  <Link to="/driver/checklist" className="flex items-center justify-between gap-3 rounded-xl border p-4 transition hover:border-primary/40 hover:bg-accent/40">
                    <span className="flex items-center gap-3"><ClipboardCheck className="size-5 text-primary" aria-hidden /><span className="font-medium">Vehicle checklist</span></span>
                    <StatusBadge status={d.checklistToday ? "Submitted" : "Pending"} />
                  </Link>
                </CardContent>
              </Card>
            )}

            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              <StatCard label="Students on route" value={c.total} icon={Users} tone="indigo" />
              <StatCard label="Picked up" value={c.onBoard + c.droppedOff} icon={ArrowUpFromLine} tone="sky" hint={`${c.waiting} waiting · ${c.absent} absent`} />
              <StatCard label="On board now" value={c.onBoard} icon={Bus} tone="amber" />
              <StatCard label="Dropped off" value={c.droppedOff} icon={ArrowDownToLine} tone="emerald" />
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              <Card>
                <CardHeaderRow title="Emergency contacts" action={<Button asChild variant="ghost" size="sm"><Link to="/driver/emergency">More <ArrowRight /></Link></Button>} />
                <CardContent className="grid gap-2 sm:grid-cols-2">
                  {d.profile.emergencyContacts.map((e) => (
                    <a key={e.id} href={`tel:${e.phone}`} className="flex min-h-12 items-center gap-3 rounded-lg border px-3 py-2 transition hover:border-primary/40 hover:bg-accent/40">
                      <Phone className="size-4 shrink-0 text-primary" aria-hidden />
                      <span className="min-w-0"><span className="block text-sm font-medium">{e.label}</span><span className="block truncate text-xs text-muted-foreground">Call {e.phone.length > 4 ? formatPhone(e.phone) : e.phone}</span></span>
                    </a>
                  ))}
                </CardContent>
              </Card>
              <Card>
                <CardHeaderRow title="Recent trips" action={<Button asChild variant="ghost" size="sm"><Link to="/driver/history">History <ArrowRight /></Link></Button>} />
                <CardContent>
                  <ul className="divide-y">
                    {d.recentTrips.map((t) => (
                      <li key={t.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                        <span>{formatDate(t.date, "EEE dd MMM")} · {t.shift}<span className="block text-xs text-muted-foreground">{t.startedAt}–{t.endedAt} · {t.pickedUp} students · {t.distanceKm} km</span></span>
                        <StatusBadge status={t.status} />
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            </div>
          </div>
        );
      }}
    </QueryBoundary>
  );
}
