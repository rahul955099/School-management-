import { differenceInCalendarDays } from "date-fns";
import { Bus } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { KeyValue } from "@/components/common/misc";
import { PageSkeleton, QueryBoundary } from "@/components/common/states";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useDriverProfile } from "./hooks";

function Expiry({ date }: { date: string }) {
  const n = differenceInCalendarDays(new Date(date), new Date());
  return <span className={cn(n < 0 ? "text-destructive" : n <= 30 && "text-[color-mix(in_oklch,var(--warning)_55%,var(--foreground))]")}>{formatDate(date)} <span className="text-xs font-normal text-muted-foreground">({n < 0 ? `expired ${-n} days ago` : `${n} days left`})</span></span>;
}

export default function AssignedBusPage() {
  const q = useDriverProfile();
  return (
    <div className="space-y-5">
      <PageHeader title="Assigned bus" description="The vehicle assigned to you by the transport office." />
      <QueryBoundary query={q} skeleton={<PageSkeleton variant="cards" />}>
        {({ vehicle: v, route }) => (
          <Card>
            <CardHeaderRow title={<span className="flex items-center gap-2"><Bus className="size-5 text-primary" aria-hidden /> {v.regNo}</span>} action={<StatusBadge status={v.status} />} />
            <CardContent>
              <KeyValue
                items={[
                  { label: "Type", value: v.type },
                  { label: "Seating capacity", value: `${v.capacity} seats` },
                  { label: "Route", value: `${route.code} · ${route.name}` },
                  { label: "GPS device", value: v.gpsDeviceId || "—" },
                  { label: "Insurance valid until", value: <Expiry date={v.insuranceExpiry} /> },
                  { label: "Fitness certificate valid until", value: <Expiry date={v.fitnessExpiry} /> },
                ]}
              />
              <p className="mt-5 text-xs text-muted-foreground">Renewals are handled by the transport office. Report any problem with the bus in the vehicle checklist.</p>
            </CardContent>
          </Card>
        )}
      </QueryBoundary>
    </div>
  );
}
