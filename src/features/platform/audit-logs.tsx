import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/common/page-header";
import { ErrorState } from "@/components/common/states";
import { DataTable, type Column } from "@/components/data-display/data-table";
import { services } from "@/services";
import { formatDateTime } from "@/lib/format";
import type { AuditLog } from "@/types";
import { MockServiceNotice } from "./shared";

export default function PlatformAuditLogsPage() {
  const query = useQuery({ queryKey: ["platform", "audit"], queryFn: () => services.platform.listAuditLogs() });
  const columns: Column<AuditLog>[] = [
    { id: "at", header: "When", cell: (l) => formatDateTime(l.at), sortValue: (l) => l.at, className: "whitespace-nowrap" },
    { id: "actor", header: "Who", cell: (l) => <span>{l.actor}<span className="block text-xs text-muted-foreground">{l.actorRole}</span></span>, sortValue: (l) => l.actor },
    { id: "action", header: "Action", cell: (l) => <span className="font-medium">{l.action}<span className="block text-xs font-normal text-muted-foreground">{l.details}</span></span> },
    { id: "entity", header: "Area", cell: (l) => l.entity, hideBelow: "md" },
    { id: "ip", header: "IP", cell: (l) => <span className="font-mono text-xs">{l.ip}</span>, hideBelow: "lg" },
  ];
  return (
    <div className="space-y-5">
      <PageHeader title="Audit logs" description="Platform-level actions: school status changes, registration decisions, settings and support updates." />
      <MockServiceNotice>Entries made in this session are kept in memory only. A production audit log is append-only and stored on the server.</MockServiceNotice>
      {query.isError ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      ) : (
        <Card>
          <CardContent className="p-0 sm:p-0">
            <DataTable
              caption="Platform audit log"
              data={query.data}
              loading={query.isPending}
              columns={columns}
              getRowId={(l) => l.id}
              searchText={(l) => `${l.actor} ${l.action} ${l.details} ${l.entity}`}
              searchPlaceholder="Search actions…"
              defaultSort={{ id: "at", dir: "desc" }}
              exportConfig={{ filename: "platform-audit-log", title: "Platform audit log", columns: [{ header: "When", value: (l) => formatDateTime(l.at) }, { header: "Who", value: (l) => l.actor }, { header: "Role", value: (l) => l.actorRole }, { header: "Action", value: (l) => l.action }, { header: "Details", value: (l) => l.details }] }}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
