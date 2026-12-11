import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Minus } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/common/page-header";
import { PageSkeleton, QueryBoundary } from "@/components/common/states";
import { services } from "@/services";
import { cn } from "@/lib/utils";
import type { BillingCycle, SubscriptionPlan } from "@/types";
import { MockServiceNotice } from "./shared";
import { limit, planPrice } from "./helpers";

const ROWS: { label: string; value: (p: SubscriptionPlan) => React.ReactNode }[] = [
  { label: "Students", value: (p) => limit(p.limits.students) },
  { label: "Staff accounts", value: (p) => limit(p.limits.staff) },
  { label: "Storage", value: (p) => limit(p.limits.storageGb, " GB") },
  { label: "AI queries / month", value: (p) => limit(p.limits.aiQueriesPerMonth) },
  { label: "Campuses", value: (p) => limit(p.limits.branches) },
  { label: "Billing", value: (p) => p.billingCycles.join(" or ") },
  { label: "Trial", value: (p) => (p.trialDays ? `${p.trialDays} days` : <Minus className="mx-auto size-4 text-muted-foreground" aria-label="None" />) },
  { label: "Support", value: (p) => p.support },
];

export default function PlansPage() {
  const query = useQuery({ queryKey: ["platform", "plans"], queryFn: () => services.platform.listPlans() });
  const [cycle, setCycle] = React.useState<BillingCycle>("Annual");
  return (
    <div className="space-y-5">
      <PageHeader
        title="Subscription plans"
        description="Plans offered to schools, with prices, limits and renewal terms."
        actions={
          <div className="inline-flex rounded-lg border bg-card p-1" role="group" aria-label="Billing frequency">
            {(["Annual", "Monthly"] as const).map((c) => (
              <button key={c} type="button" aria-pressed={cycle === c} onClick={() => setCycle(c)} className={cn("rounded-md px-3 py-1.5 text-sm font-medium transition", cycle === c ? "bg-primary text-primary-foreground" : "hover:bg-accent")}>
                {c}
              </button>
            ))}
          </div>
        }
      />
      <MockServiceNotice>Sample prices in INR, excluding GST. Plans cannot be purchased here and no payment is processed.</MockServiceNotice>
      <QueryBoundary query={query} skeleton={<PageSkeleton variant="cards" />}>
        {(plans) => (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
              {plans.map((p) => (
                <Card key={p.id} className={cn("flex flex-col", p.highlighted && "ring-2 ring-primary")}>
                  <CardContent className="flex flex-1 flex-col gap-3 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="font-display text-lg font-semibold">{p.name}</h2>
                      {p.highlighted && <Badge>Most chosen</Badge>}
                      <Badge variant="success">Available</Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">{p.tagline}</p>
                    <p className="font-display text-xl font-bold">{p.billingCycles.includes(cycle) || p.priceAnnual === null ? planPrice(p, cycle) : <span className="text-base font-medium text-muted-foreground">{cycle} billing not offered</span>}</p>
                    <ul className="mt-auto space-y-1.5 text-sm">
                      {p.features.map((f) => <li key={f} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />{f}</li>)}
                    </ul>
                  </CardContent>
                </Card>
              ))}
            </div>
            <Card>
              <CardHeaderRow title="Plan comparison" description={`Limits and terms · prices shown ${cycle.toLowerCase()}`} />
              <CardContent className="p-0 sm:p-0">
                <div className="overflow-x-auto">
                  <Table className="min-w-[720px]">
                    <caption className="sr-only">Plan comparison</caption>
                    <TableHeader>
                      <TableRow>
                        <TableHead scope="col">Feature</TableHead>
                        {plans.map((p) => <TableHead key={p.id} scope="col" className="text-center">{p.name}</TableHead>)}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      <TableRow>
                        <TableHead scope="row">Price</TableHead>
                        {plans.map((p) => <TableCell key={p.id} className="text-center font-medium">{p.billingCycles.includes(cycle) || p.priceAnnual === null ? planPrice(p, cycle) : "—"}</TableCell>)}
                      </TableRow>
                      {ROWS.map((r) => (
                        <TableRow key={r.label}>
                          <TableHead scope="row">{r.label}</TableHead>
                          {plans.map((p) => <TableCell key={p.id} className="text-center">{r.value(p)}</TableCell>)}
                        </TableRow>
                      ))}
                      <TableRow>
                        <TableHead scope="row">Renewal</TableHead>
                        {plans.map((p) => <TableCell key={p.id} className="text-center text-xs">{p.id === "trial" ? "Converts to a paid plan or expires" : "Auto-renews unless cancelled 30 days before"}</TableCell>)}
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </QueryBoundary>
    </div>
  );
}
