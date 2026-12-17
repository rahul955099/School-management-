import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, CircleAlert, IndianRupee, Timer } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { StatusBadge } from "@/components/common/status-badge";
import { ErrorState } from "@/components/common/states";
import { DataTable, type Column } from "@/components/data-display/data-table";
import { services } from "@/services";
import { formatDate, formatINR, formatINRCompact } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { School } from "@/types";
import { MockServiceNotice } from "./shared";
import { PLAN_NAME, ALERT_STYLE } from "./helpers";

export default function SubscriptionsPage() {
  const schools = useQuery({ queryKey: ["platform", "schools", "All"], queryFn: () => services.platform.listSchools({ status: "All" }) });
  const alerts = useQuery({ queryKey: ["platform", "alerts"], queryFn: () => services.platform.listSubscriptionAlerts() });
  const rows = schools.data ?? [];
  const paid = rows.filter((s) => s.subscription.planId !== "trial" && s.subscription.status !== "Expired" && s.status !== "Inactive");
  const mrr = paid.reduce((n, s) => n + (s.subscription.billingCycle === "Annual" ? s.subscription.amount / 12 : s.subscription.amount), 0);
  const days = (d: string) => Math.round((new Date(d).getTime() - Date.now()) / 86_400_000);

  const columns: Column<School>[] = [
    { id: "school", header: "School", sortValue: (s) => s.name, cell: (s) => <Link to={`/platform/schools/${s.id}`} className="font-medium hover:text-primary hover:underline">{s.name}</Link> },
    { id: "plan", header: "Plan", cell: (s) => PLAN_NAME[s.subscription.planId], sortValue: (s) => s.subscription.planId },
    { id: "status", header: "Status", cell: (s) => <StatusBadge status={s.subscription.status} />, sortValue: (s) => s.subscription.status },
    { id: "billing", header: "Billing", cell: (s) => (s.subscription.amount ? `${formatINR(s.subscription.amount)} · ${s.subscription.billingCycle}` : "—"), sortValue: (s) => s.subscription.amount, hideBelow: "md" },
    {
      id: "renews", header: "Renewal", sortValue: (s) => s.subscription.renewsOn, hideBelow: "sm",
      cell: (s) => {
        const n = days(s.subscription.renewsOn);
        return <span className={cn(n < 0 && "font-medium text-destructive")}>{formatDate(s.subscription.renewsOn, "dd MMM yy")}<span className="block text-xs font-normal text-muted-foreground">{n < 0 ? `${-n}d overdue` : `in ${n}d`}</span></span>;
      },
    },
    { id: "auto", header: "Auto-renew", cell: (s) => (s.subscription.autoRenew ? "On" : "Off"), hideBelow: "lg" },
  ];

  return (
    <div className="space-y-5">
      <PageHeader title="Subscription overview" description="Every school's plan, billing frequency, renewal date and status." />
      <MockServiceNotice>Sample billing figures. No invoices are raised and no payment is collected.</MockServiceNotice>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Monthly revenue (sample)" value={formatINRCompact(Math.round(mrr))} icon={IndianRupee} tone="emerald" hint={`${paid.length} paying schools`} />
        <StatCard label="On trial" value={rows.filter((s) => s.subscription.status === "Trialing").length} icon={Timer} tone="cyan" />
        <StatCard label="Grace period" value={rows.filter((s) => s.subscription.status === "Grace period").length} icon={CalendarClock} tone="amber" />
        <StatCard label="Expired" value={rows.filter((s) => s.subscription.status === "Expired").length} icon={CircleAlert} tone="rose" />
      </div>
      <Card>
        <CardHeaderRow title="Alerts" description="Trials ending, renewals without auto-renew, grace periods and expiries" />
        <CardContent className="grid gap-2.5 md:grid-cols-2">
          {alerts.isError && <ErrorState error={alerts.error} onRetry={() => alerts.refetch()} />}
          {alerts.data?.length === 0 && <p className="text-sm text-muted-foreground">No subscription needs attention.</p>}
          {alerts.data?.map((a) => {
            const S = ALERT_STYLE[a.severity];
            return (
              <div key={a.id} className={cn("flex gap-3 rounded-lg border p-3 text-sm", S.cls)}>
                <S.icon className="mt-0.5 size-4 shrink-0" aria-hidden />
                <div className="min-w-0">
                  <p className="font-semibold"><span className="sr-only">{a.severity}: </span>{a.kind} · {a.schoolName}</p>
                  <p className="text-xs text-foreground/80">{a.detail} Due {formatDate(a.dueOn)}.</p>
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
      {schools.isError ? (
        <ErrorState error={schools.error} onRetry={() => schools.refetch()} />
      ) : (
        <Card>
          <CardContent className="p-0 sm:p-0">
            <DataTable
              caption="Subscriptions by school"
              data={schools.data}
              loading={schools.isPending}
              columns={columns}
              getRowId={(s) => s.id}
              searchText={(s) => s.name}
              searchPlaceholder="Search school…"
              filters={[
                { id: "status", label: "Status", options: ["Trialing", "Active", "Grace period", "Expired"].map((v) => ({ value: v, label: v })), predicate: (s, v) => s.subscription.status === v },
                { id: "plan", label: "Plan", options: Object.entries(PLAN_NAME).map(([value, label]) => ({ value, label })), predicate: (s, v) => s.subscription.planId === v },
              ]}
              defaultSort={{ id: "renews", dir: "asc" }}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
