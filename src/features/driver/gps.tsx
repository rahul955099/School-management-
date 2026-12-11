import { useQuery } from "@tanstack/react-query";
import { LocateFixed, Navigation } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { PageSkeleton, QueryBoundary } from "@/components/common/states";
import { services } from "@/services";
import { formatTime } from "@/lib/format";
import { DRIVER_KEY, useTrip } from "./hooks";
import { SimulatedNotice } from "./shared";

export default function GpsPage() {
  const trip = useTrip();
  const running = trip.data?.status === "In progress";
  const track = useQuery({ queryKey: [...DRIVER_KEY, "gps"], queryFn: () => services.driver.getGpsTrack(), refetchInterval: running ? 10_000 : false });
  return (
    <div className="space-y-5">
      <PageHeader title="GPS tracking" description="Where the bus is on today's route." />
      <SimulatedNotice>Simulated positions generated from the route. Your device location is not read or shared in this build.</SimulatedNotice>
      <QueryBoundary query={track} skeleton={<PageSkeleton variant="cards" />}>
        {(g) => {
          const stops = trip.data?.stops ?? [];
          const current = g.pings[g.pings.length - 1];
          const reached = g.pings.length;
          const w = 600, h = 120, pad = 30;
          const x = (i: number) => pad + (stops.length > 1 ? (i * (w - 2 * pad)) / (stops.length - 1) : 0);
          return (
            <div className="grid gap-5 lg:grid-cols-3">
              <Card>
                <CardHeaderRow title={<span className="flex items-center gap-2"><LocateFixed className="size-5 text-primary" aria-hidden /> Last position</span>} action={trip.data && <StatusBadge status={trip.data.status} />} />
                <CardContent className="space-y-2 text-sm">
                  {trip.data?.status === "Not started" || !current ? (
                    <p className="text-muted-foreground">Tracking starts with the trip.</p>
                  ) : (
                    <>
                      <p className="font-medium">Near {current.near}</p>
                      <p className="font-mono text-xs text-muted-foreground">{current.lat.toFixed(4)}, {current.lng.toFixed(4)}</p>
                      <p>{current.speedKmph} km/h</p>
                    </>
                  )}
                  <p className="text-xs text-muted-foreground">Updated {formatTime(g.lastUpdated)}{running && " · refreshes every 10 s"}</p>
                </CardContent>
              </Card>
              <Card className="lg:col-span-2">
                <CardHeaderRow title="Route progress" description={`${Math.max(0, reached - (trip.data?.status === "Not started" ? reached : 0))} of ${stops.length} stops on the track`} />
                <CardContent>
                  <svg viewBox={`0 0 ${w} ${h}`} className="h-auto w-full" role="img" aria-label={`Route diagram: ${stops.map((s) => s.name).join(", ")}. ${current && trip.data?.status !== "Not started" ? `Bus near ${current.near}.` : "Trip not started."}`}>
                    <line x1={x(0)} y1={50} x2={x(stops.length - 1)} y2={50} stroke="var(--border)" strokeWidth={4} strokeLinecap="round" />
                    {trip.data?.status !== "Not started" && reached > 1 && <line x1={x(0)} y1={50} x2={x(reached - 1)} y2={50} stroke="var(--primary)" strokeWidth={4} strokeLinecap="round" />}
                    {stops.map((s, i) => (
                      <g key={s.name}>
                        <circle cx={x(i)} cy={50} r={8} fill={i < reached && trip.data?.status !== "Not started" ? "var(--primary)" : "var(--card)"} stroke="var(--primary)" strokeWidth={2} />
                        <text x={x(i)} y={85} textAnchor="middle" fontSize={11} fill="var(--muted-foreground)">{s.name.length > 14 ? `${s.name.slice(0, 13)}…` : s.name}</text>
                      </g>
                    ))}
                    {current && trip.data?.status !== "Not started" && <g transform={`translate(${x(reached - 1) - 9}, 14)`}><Navigation width={18} height={18} color="var(--primary)" /></g>}
                  </svg>
                  {g.pings.length > 0 && trip.data?.status !== "Not started" && (
                    <ul className="mt-4 divide-y text-sm">
                      {[...g.pings].reverse().map((p, i) => (
                        <li key={i} className="flex justify-between gap-3 py-2"><span>{p.near}</span><span className="font-mono text-xs text-muted-foreground">{formatTime(p.at)}</span></li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </div>
          );
        }}
      </QueryBoundary>
    </div>
  );
}
