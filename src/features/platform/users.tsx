import { useQuery } from "@tanstack/react-query";
import { ShieldCheck, ShieldOff } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar } from "@/components/ui/misc";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { ErrorState } from "@/components/common/states";
import { DataTable, type Column } from "@/components/data-display/data-table";
import { services } from "@/services";
import { timeAgo } from "@/lib/format";
import type { PlatformUser } from "@/types";
import { MockServiceNotice } from "./shared";

export default function PlatformUsersPage() {
  const query = useQuery({ queryKey: ["platform", "users"], queryFn: () => services.platform.listPlatformUsers() });
  const columns: Column<PlatformUser>[] = [
    { id: "name", header: "Name", sortValue: (u) => u.name, cell: (u) => <span className="flex items-center gap-3"><Avatar name={u.name} size="sm" /><span className="min-w-0"><span className="block font-medium">{u.name}</span><span className="block truncate text-xs text-muted-foreground">{u.email}</span></span></span> },
    { id: "role", header: "Role", cell: (u) => u.role, sortValue: (u) => u.role, hideBelow: "sm" },
    { id: "status", header: "Status", cell: (u) => <StatusBadge status={u.status} />, sortValue: (u) => u.status },
    { id: "2fa", header: "Two-factor", hideBelow: "md", cell: (u) => (u.twoFactor ? <span className="flex items-center gap-1.5 text-success"><ShieldCheck className="size-4" aria-hidden /> On</span> : <span className="flex items-center gap-1.5 text-destructive"><ShieldOff className="size-4" aria-hidden /> Off</span>) },
    { id: "last", header: "Last sign-in", cell: (u) => (u.lastLogin ? timeAgo(u.lastLogin) : "Never"), sortValue: (u) => u.lastLogin ?? "", hideBelow: "lg" },
  ];
  return (
    <div className="space-y-5">
      <PageHeader title="Platform users" description="The School Management System team who operate the platform. School staff accounts are managed inside each school." />
      <MockServiceNotice>Read-only in this build: inviting and removing platform users arrives with the real backend.</MockServiceNotice>
      {query.isError ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      ) : (
        <Card>
          <CardContent className="p-0 sm:p-0">
            <DataTable caption="Platform users" data={query.data} loading={query.isPending} columns={columns} getRowId={(u) => u.id} searchText={(u) => `${u.name} ${u.email} ${u.role}`} searchPlaceholder="Search team…" />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
