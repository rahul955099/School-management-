import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CircleCheck, Headset, Inbox, Loader } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { StatusBadge } from "@/components/common/status-badge";
import { ErrorState } from "@/components/common/states";
import { DataTable, type Column } from "@/components/data-display/data-table";
import { services, ServiceError } from "@/services";
import { timeAgo } from "@/lib/format";
import type { SupportTicket } from "@/types";
import { MockServiceNotice } from "./shared";

const STATUSES: SupportTicket["status"][] = ["Open", "In progress", "Waiting on school", "Resolved"];

export default function SupportPage() {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ["platform", "tickets"], queryFn: () => services.platform.listSupportTickets() });
  const update = useMutation({
    mutationFn: (v: { id: string; status: SupportTicket["status"] }) => services.platform.updateTicket(v.id, { status: v.status }),
    onSuccess: (t) => {
      qc.invalidateQueries({ queryKey: ["platform"] });
      toast.success(`${t.ticketNo} → ${t.status}`, { description: "Mock update. The school is not notified." });
    },
    onError: (e) => toast.error(e instanceof ServiceError ? e.message : "Could not update the ticket."),
  });
  const rows = query.data ?? [];
  const columns: Column<SupportTicket>[] = [
    { id: "subject", header: "Ticket", sortValue: (t) => t.ticketNo, cell: (t) => <span className="font-medium">{t.subject}<span className="block text-xs font-normal text-muted-foreground">{t.ticketNo} · {t.schoolName}</span></span> },
    { id: "category", header: "Category", cell: (t) => t.category, hideBelow: "lg" },
    { id: "priority", header: "Priority", cell: (t) => <StatusBadge status={t.priority} />, sortValue: (t) => ["Urgent", "High", "Medium", "Low"].indexOf(t.priority) },
    { id: "assignee", header: "Assignee", cell: (t) => t.assignee ?? <span className="text-muted-foreground">Unassigned</span>, hideBelow: "xl" },
    { id: "updated", header: "Updated", cell: (t) => timeAgo(t.updatedAt), sortValue: (t) => t.updatedAt, hideBelow: "md" },
    {
      id: "status", header: "Status", sortValue: (t) => t.status,
      cell: (t) => <Select aria-label={`Status of ${t.ticketNo}`} className="h-9 min-w-40" value={t.status} disabled={update.isPending} onValueChange={(v) => update.mutate({ id: t.id, status: v as SupportTicket["status"] })} options={STATUSES.map((s) => ({ value: s, label: s }))} />,
    },
  ];
  return (
    <div className="space-y-5">
      <PageHeader title="Support management" description="Tickets raised by schools. Update status as work progresses." />
      <MockServiceNotice />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Open" value={rows.filter((t) => t.status === "Open").length} icon={Inbox} tone="sky" />
        <StatCard label="In progress" value={rows.filter((t) => t.status === "In progress").length} icon={Loader} tone="indigo" />
        <StatCard label="Urgent or high" value={rows.filter((t) => t.status !== "Resolved" && (t.priority === "Urgent" || t.priority === "High")).length} icon={Headset} tone="rose" />
        <StatCard label="Resolved" value={rows.filter((t) => t.status === "Resolved").length} icon={CircleCheck} tone="emerald" />
      </div>
      {query.isError ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      ) : (
        <Card>
          <CardContent className="p-0 sm:p-0">
            <DataTable
              caption="Support tickets"
              data={query.data}
              loading={query.isPending}
              columns={columns}
              getRowId={(t) => t.id}
              searchText={(t) => `${t.subject} ${t.ticketNo} ${t.schoolName}`}
              searchPlaceholder="Search tickets…"
              filters={[{ id: "st", label: "Status", options: STATUSES.map((s) => ({ value: s, label: s })), predicate: (t, v) => t.status === v }]}
              defaultSort={{ id: "priority", dir: "asc" }}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
