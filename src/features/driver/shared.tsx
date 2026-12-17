import { Link } from "react-router";
import { FlaskConical, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { USE_MOCK_API } from "@/services";
import { cn } from "@/lib/utils";
import type { DriverTrip } from "@/types";

/** Labels anything the driver portal simulates in this build. */
export function SimulatedNotice({ children, className }: { children: React.ReactNode; className?: string }) {
  if (!USE_MOCK_API) return null;
  return (
    <p className={cn("flex items-start gap-2 rounded-lg border border-dashed border-warning/60 bg-warning/10 px-3 py-2 text-xs text-[color-mix(in_oklch,var(--warning)_45%,var(--foreground))]", className)}>
      <FlaskConical className="mt-px size-3.5 shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  );
}

/** Shown on boarding pages when the trip is not running. */
export function TripNotRunning({ trip }: { trip: DriverTrip }) {
  const text =
    trip.status === "Not started" ? "Start today's trip to mark students." : trip.status === "Paused" ? "The trip is paused. Resume it to mark students." : "Today's trip is complete.";
  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
      <p className="flex items-center gap-2"><Info className="size-4 shrink-0 text-info" aria-hidden />{text}</p>
      {trip.status !== "Completed" && <Button asChild size="lg" className="w-full sm:w-auto"><Link to="/driver/trip">Go to trip management</Link></Button>}
    </div>
  );
}
