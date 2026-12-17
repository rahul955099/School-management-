import { Link, useNavigate, useSearchParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { Eye, MoreHorizontal, Power, PowerOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { ErrorState } from "@/components/common/states";
import { DataTable, type Column } from "@/components/data-display/data-table";
import { services } from "@/services";
import { formatDate, formatNumber } from "@/lib/format";
import type { School, SchoolStatus } from "@/types";
import { MockServiceNotice } from "./shared";
import { PLAN_NAME, useSchoolStatusAction } from "./helpers";

const STATUSES: (SchoolStatus | "All")[] = ["All", "Active", "Inactive", "Trial"];


export default function SchoolsPage() {
  const [params, setParams] = useSearchParams();
  const status = (STATUSES.find((s) => s === params.get("status")) ?? "All") as SchoolStatus | "All";
  const navigate = useNavigate();
  const query = useQuery({ queryKey: ["platform", "schools", status], queryFn: () => services.platform.listSchools({ status }) });
  const action = useSchoolStatusAction();

  const columns: Column<School>[] = [
    {
      id: "name", header: "School", sortValue: (s) => s.name,
      cell: (s) => (
        <div className="min-w-0">
          <Link to={`/platform/schools/${s.id}`} className="font-medium hover:text-primary hover:underline">{s.name}</Link>
          <p className="text-xs text-muted-foreground">{s.code} · {s.city}, {s.state}</p>
        </div>
      ),
    },
    { id: "board", header: "Board", cell: (s) => s.board, sortValue: (s) => s.board, hideBelow: "lg" },
    { id: "status", header: "Status", cell: (s) => <StatusBadge status={s.status} />, sortValue: (s) => s.status },
    { id: "plan", header: "Plan", cell: (s) => <span>{PLAN_NAME[s.subscription.planId]}<span className="block text-xs text-muted-foreground">{s.subscription.status}</span></span>, sortValue: (s) => s.subscription.planId, hideBelow: "md" },
    { id: "students", header: "Students", cell: (s) => formatNumber(s.counts.students), sortValue: (s) => s.counts.students, hideBelow: "md", className: "tabular-nums" },
    { id: "admin", header: "Registered admin", cell: (s) => <span>{s.admin.name}<span className="block text-xs text-muted-foreground">{s.admin.email}</span></span>, hideBelow: "xl" },
    { id: "renews", header: "Renews", cell: (s) => formatDate(s.subscription.renewsOn, "dd MMM yy"), sortValue: (s) => s.subscription.renewsOn, hideBelow: "lg" },
  ];

  return (
    <div className="space-y-5">
      <PageHeader title="School management" description="Every school workspace on the platform: status, subscription and registered administrator." />
      <MockServiceNotice />
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by status">
        {STATUSES.map((s) => (
          <Button key={s} size="sm" variant={status === s ? "default" : "outline"} aria-pressed={status === s} onClick={() => setParams(s === "All" ? {} : { status: s }, { replace: true })}>
            {s}
          </Button>
        ))}
      </div>
      {query.isError ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      ) : (
        <Card>
          <CardContent className="p-0 sm:p-0">
            <DataTable
              caption="Schools"
              data={query.data}
              loading={query.isPending}
              columns={columns}
              getRowId={(s) => s.id}
              searchText={(s) => `${s.name} ${s.code} ${s.city} ${s.state} ${s.admin.name}`}
              searchPlaceholder="Search school, city or admin…"
              filters={[{ id: "plan", label: "Plan", options: Object.entries(PLAN_NAME).map(([value, label]) => ({ value, label })), predicate: (s, v) => s.subscription.planId === v }]}
              defaultSort={{ id: "name", dir: "asc" }}
              rowActions={(s) => (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" aria-label={`Actions for ${s.name}`}><MoreHorizontal /></Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent>
                    <DropdownMenuItem onSelect={() => navigate(`/platform/schools/${s.id}`)}><Eye /> View details</DropdownMenuItem>
                    <DropdownMenuItem disabled={action.pending} onSelect={() => action.run(s)}>
                      {s.status === "Inactive" ? <><Power /> Activate</> : <><PowerOff /> Deactivate</>}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            />
          </CardContent>
        </Card>
      )}
      <p className="sr-only" aria-live="polite">{query.data ? `${query.data.length} schools` : ""}</p>
    </div>
  );
}
