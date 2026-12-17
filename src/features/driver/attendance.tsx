import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "sonner";
import { LogIn, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { PageSkeleton, QueryBoundary } from "@/components/common/states";
import { DataTable, type Column } from "@/components/data-display/data-table";
import { services, ServiceError } from "@/services";
import { formatDate } from "@/lib/format";
import type { DriverAttendanceRecord } from "@/types";
import { DRIVER_KEY } from "./hooks";
import { SimulatedNotice } from "./shared";

const columns: Column<DriverAttendanceRecord>[] = [
  { id: "date", header: "Date", cell: (r) => formatDate(r.date, "EEE, dd MMM"), sortValue: (r) => r.date },
  { id: "status", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
  { id: "in", header: "Check-in", cell: (r) => r.checkIn ?? "—", className: "tabular-nums" },
  { id: "out", header: "Check-out", cell: (r) => r.checkOut ?? "—", className: "tabular-nums" },
];

export default function DriverAttendancePage() {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: [...DRIVER_KEY, "attendance"], queryFn: () => services.driver.getAttendance() });
  const opts = {
    onSuccess: () => qc.invalidateQueries({ queryKey: DRIVER_KEY }),
    onError: (e: unknown) => toast.error(e instanceof ServiceError ? e.message : "Could not record attendance."),
  };
  const checkIn = useMutation({ mutationFn: () => services.driver.checkIn(), ...opts, onSuccess: (r) => { opts.onSuccess(); toast.success(`Checked in at ${r.checkIn}`); } });
  const checkOut = useMutation({ mutationFn: () => services.driver.checkOut(), ...opts, onSuccess: (r) => { opts.onSuccess(); toast.success(`Checked out at ${r.checkOut}`); } });
  const today = format(new Date(), "yyyy-MM-dd");
  return (
    <div className="space-y-5">
      <PageHeader title="Driver attendance" description="Check in when you report for duty and check out at the end of the day." />
      <SimulatedNotice>Mock attendance: recorded in this browser session only.</SimulatedNotice>
      <QueryBoundary query={query} skeleton={<PageSkeleton variant="table" />}>
        {(rows) => {
          const t = rows.find((r) => r.date === today);
          const month = rows.filter((r) => r.status !== "Holiday");
          const present = month.filter((r) => r.status === "Present").length;
          return (
            <>
              <Card>
                <CardHeaderRow title="Today" description={format(new Date(), "EEEE, dd MMMM")} action={t && <StatusBadge status={t.status} />} />
                <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <p className="text-sm sm:flex-1">{!t ? "Not checked in yet." : `Checked in at ${t.checkIn}${t.checkOut ? `, out at ${t.checkOut}` : ""}.`}</p>
                  {!t && <Button size="lg" className="h-14 text-base" loading={checkIn.isPending} onClick={() => checkIn.mutate()}><LogIn /> Check in</Button>}
                  {t?.checkIn && !t.checkOut && <Button size="lg" variant="outline" className="h-14 text-base" loading={checkOut.isPending} onClick={() => checkOut.mutate()}><LogOut /> Check out</Button>}
                </CardContent>
              </Card>
              <Card>
                <CardHeaderRow title="Last 30 days" description={`${present} of ${month.length} working days present`} />
                <CardContent className="p-0 sm:p-0">
                  <DataTable caption="Attendance, last 30 days" data={rows} columns={columns} getRowId={(r) => r.date} defaultSort={{ id: "date", dir: "desc" }} />
                </CardContent>
              </Card>
            </>
          );
        }}
      </QueryBoundary>
    </div>
  );
}
