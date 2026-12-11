import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { ErrorState } from "@/components/common/states";
import { DataTable, type Column } from "@/components/data-display/data-table";
import { services } from "@/services";
import { formatDate } from "@/lib/format";
import type { TripHistoryItem } from "@/types";
import { DRIVER_KEY } from "./hooks";

const columns: Column<TripHistoryItem>[] = [
  { id: "date", header: "Trip", sortValue: (t) => `${t.date}${t.shift === "Morning" ? "0" : "1"}`, cell: (t) => <span className="font-medium">{formatDate(t.date, "EEE dd MMM")}<span className="block text-xs font-normal text-muted-foreground">{t.shift}</span></span> },
  { id: "time", header: "Time", cell: (t) => `${t.startedAt}–${t.endedAt}`, className: "tabular-nums", hideBelow: "sm" },
  { id: "students", header: "Students", cell: (t) => t.pickedUp, sortValue: (t) => t.pickedUp, className: "tabular-nums" },
  { id: "km", header: "Distance", cell: (t) => `${t.distanceKm} km`, sortValue: (t) => t.distanceKm, hideBelow: "md" },
  { id: "incidents", header: "Incidents", cell: (t) => t.incidents, hideBelow: "md" },
  { id: "status", header: "Status", cell: (t) => <StatusBadge status={t.status} /> },
];

export default function TripHistoryPage() {
  const q = useQuery({ queryKey: [...DRIVER_KEY, "history"], queryFn: () => services.driver.getTripHistory() });
  return (
    <div className="space-y-5">
      <PageHeader title="Trip history" description="Your completed trips on this route." />
      {q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : (
        <Card>
          <CardContent className="p-0 sm:p-0">
            <DataTable caption="Trip history" data={q.data} loading={q.isPending} columns={columns} getRowId={(t) => t.id} defaultSort={{ id: "date", dir: "desc" }} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
