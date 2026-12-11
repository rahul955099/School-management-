import { Flag, MapPin, Route as RouteIcon } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { PageHeader } from "@/components/common/page-header";
import { KeyValue } from "@/components/common/misc";
import { PageSkeleton, QueryBoundary } from "@/components/common/states";
import { useDriverProfile, useTrip } from "./hooks";

export default function MyRoutePage() {
  const profile = useDriverProfile();
  const trip = useTrip();
  return (
    <div className="space-y-5">
      <PageHeader title="My route" description="Stops and timings for your assigned route." />
      <QueryBoundary query={profile} skeleton={<PageSkeleton variant="cards" />}>
        {({ route }) => (
          <div className="grid gap-5 lg:grid-cols-3">
            <Card>
              <CardHeaderRow title={<span className="flex items-center gap-2"><RouteIcon className="size-5 text-primary" aria-hidden /> {route.code}</span>} />
              <CardContent>
                <KeyValue columns={1} items={[
                  { label: "Route", value: route.name },
                  { label: "Distance", value: `${route.distanceKm} km` },
                  { label: "Stops", value: route.stops.length },
                  { label: "Students on route", value: trip.data?.students.length ?? route.studentsCount },
                ]} />
              </CardContent>
            </Card>
            <Card className="lg:col-span-2">
              <CardHeaderRow title="Morning stops" description="Pickup counts only; student details are shown during the trip." />
              <CardContent>
                <ol className="space-y-3">
                  {route.stops.map((s, i) => {
                    const last = i === route.stops.length - 1;
                    const n = trip.data?.students.filter((x) => x.stopName === s.name).length ?? 0;
                    return (
                      <li key={s.name} className="flex items-center gap-3 rounded-lg border p-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">{last ? <Flag className="size-4" aria-label="Final stop" /> : i + 1}</span>
                        <div className="min-w-0 flex-1">
                          <p className="font-medium">{s.name}</p>
                          <p className="text-xs text-muted-foreground">{last ? "Drop-off at school" : `${n} pickup${n === 1 ? "" : "s"}`}</p>
                        </div>
                        <span className="flex items-center gap-1 font-mono text-sm tabular-nums"><MapPin className="size-3.5 text-muted-foreground" aria-hidden />{s.time}</span>
                      </li>
                    );
                  })}
                </ol>
              </CardContent>
            </Card>
          </div>
        )}
      </QueryBoundary>
    </div>
  );
}
