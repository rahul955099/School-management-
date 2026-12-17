import { Link, useParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Building2, GraduationCap, Mail, Phone, Power, PowerOff, ShieldCheck, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { StatCard } from "@/components/common/stat-card";
import { KeyValue } from "@/components/common/misc";
import { PageSkeleton, QueryBoundary } from "@/components/common/states";
import { services } from "@/services";
import { formatDate, formatDateTime, formatINR, formatNumber, formatPhone, timeAgo } from "@/lib/format";
import { MockServiceNotice } from "./shared";
import { PLAN_NAME, useSchoolStatusAction } from "./helpers";

export default function SchoolDetailPage() {
  const { schoolId = "" } = useParams();
  const query = useQuery({ queryKey: ["platform", "school", schoolId], queryFn: () => services.platform.getSchool(schoolId) });
  const action = useSchoolStatusAction();
  return (
    <QueryBoundary query={query} skeleton={<PageSkeleton variant="cards" />} errorTitle="School not found">
      {(s) => (
        <div className="space-y-6">
          <Button asChild variant="ghost" size="sm" className="-ml-2"><Link to="/platform/schools"><ArrowLeft /> All schools</Link></Button>
          <PageHeader
            eyebrow={s.code}
            title={<span className="flex flex-wrap items-center gap-3">{s.name} <StatusBadge status={s.status} /></span>}
            description={`${s.board} · ${s.city}, ${s.state} · registered ${formatDate(s.registeredOn)} · last active ${timeAgo(s.lastActiveAt)}`}
            actions={
              <Button variant={s.status === "Inactive" ? "default" : "outline"} disabled={action.pending} onClick={() => action.run(s)}>
                {s.status === "Inactive" ? <><Power /> Activate school</> : <><PowerOff /> Deactivate school</>}
              </Button>
            }
          />
          <MockServiceNotice />
          {s.statusReason && <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm"><strong>Inactive:</strong> {s.statusReason}</p>}

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Students" value={formatNumber(s.counts.students)} icon={GraduationCap} tone="indigo" hint="Count reported by the school" />
            <StatCard label="Teachers" value={formatNumber(s.counts.teachers)} icon={Users} tone="violet" />
            <StatCard label="Other staff" value={formatNumber(s.counts.staff)} icon={Building2} tone="cyan" />
            <StatCard label="Parents" value={formatNumber(s.counts.parents)} icon={Users} tone="emerald" />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeaderRow title="Subscription" />
              <CardContent>
                <KeyValue
                  items={[
                    { label: "Plan", value: PLAN_NAME[s.subscription.planId] },
                    { label: "Status", value: <StatusBadge status={s.subscription.status} /> },
                    { label: "Billing", value: s.subscription.amount ? `${formatINR(s.subscription.amount)} · ${s.subscription.billingCycle}` : "No charge (trial)" },
                    { label: "Auto-renew", value: s.subscription.autoRenew ? "On" : "Off" },
                    { label: "Started", value: formatDate(s.subscription.startedOn) },
                    { label: s.subscription.status === "Trialing" ? "Trial ends" : "Renews", value: formatDate(s.subscription.renewsOn) },
                  ]}
                />
              </CardContent>
            </Card>
            <Card>
              <CardHeaderRow title="Registered administrator" description="School Owner / Super Admin for this workspace" />
              <CardContent className="space-y-2 text-sm">
                <p className="font-semibold">{s.admin.name}</p>
                <p className="flex items-center gap-2 text-muted-foreground"><Mail className="size-4" aria-hidden /> {s.admin.email}</p>
                <p className="flex items-center gap-2 text-muted-foreground"><Phone className="size-4" aria-hidden /> {formatPhone(s.admin.phone)}</p>
              </CardContent>
            </Card>
            <Card className="lg:col-span-2">
              <CardHeaderRow title="Configuration summary" />
              <CardContent className="space-y-4">
                <KeyValue
                  columns={3}
                  items={[
                    { label: "Academic year", value: s.config.academicYear },
                    { label: "Campuses", value: s.config.branches },
                    { label: "Languages", value: s.config.languages.join(", ") },
                    { label: "SMS notifications", value: s.config.smsEnabled ? "Enabled" : "Disabled" },
                    { label: "AI features", value: s.config.aiEnabled ? "Enabled" : "Disabled" },
                    { label: "Data region", value: s.config.dataRegion },
                  ]}
                />
                <div>
                  <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Modules</p>
                  <div className="flex flex-wrap gap-1.5">{s.config.modules.map((m) => <Badge key={m} variant="secondary">{m}</Badge>)}</div>
                </div>
              </CardContent>
            </Card>
          </div>
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="size-4" aria-hidden /> Platform staff see aggregate counts only. Individual student, parent and staff records are available only inside the school's own workspace. Last refreshed {formatDateTime(new Date())}.
          </p>
        </div>
      )}
    </QueryBoundary>
  );
}
