import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Droplet, Eye, HeartPulse, MessageSquare, Phone, Printer, Ruler, ShieldAlert, Stethoscope, Weight } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { EmptyState, PageSkeleton, QueryBoundary } from "@/components/common/states";
import { KeyValue } from "@/components/common/misc";
import { LineTrend } from "@/components/charts";
import { services } from "@/services";
import { exportToPdf } from "@/lib/export";
import { formatDate, formatPhone } from "@/lib/format";
import type { Student } from "@/types";
import { ChildTabs, WithChild } from "./helpers";

function HealthDetail({ student }: { student: Student }) {
  const query = useQuery({ queryKey: ["health", student.id], queryFn: () => services.students.getHealth(student.id) });
  return (
    <QueryBoundary query={query} skeleton={<PageSkeleton />}>
      {(h) => {
        if (!h) return <Card><EmptyState icon={HeartPulse} title="No health record on file" description="The school nurse will add details after the next health check-up." /></Card>;
        const bmi = h.weightKg / (h.heightCm / 100) ** 2;
        const print = () => {
          const ok = exportToPdf(
            `Health card — ${student.name}`,
            [
              { k: "Blood group", v: h.bloodGroup }, { k: "Height", v: `${h.heightCm} cm` }, { k: "Weight", v: `${h.weightKg} kg` },
              { k: "Vision", v: h.vision }, { k: "Allergies", v: h.allergies.join(", ") || "None known" }, { k: "Medical conditions", v: h.conditions.join(", ") || "None" },
              { k: "Emergency contact", v: `${h.emergencyContact.name} (${h.emergencyContact.relation}) ${formatPhone(h.emergencyContact.phone)}` },
              { k: "Family doctor", v: `${h.familyDoctor.name} ${formatPhone(h.familyDoctor.phone)}` }, { k: "Last check-up", v: formatDate(h.lastCheckup) },
            ],
            [{ header: "Field", value: (r) => r.k }, { header: "Details", value: (r) => r.v }],
            `Grade ${student.grade}-${student.section} · Adm. ${student.admissionNo} · Confidential`,
          );
          if (!ok) toast.error("Pop-up blocked", { description: "Allow pop-ups to print the health card." });
        };
        return (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
              <StatCard label="Height" value={`${h.heightCm} cm`} icon={Ruler} tone="indigo" />
              <StatCard label="Weight" value={`${h.weightKg} kg`} icon={Weight} tone="cyan" hint={`BMI ${bmi.toFixed(1)}`} />
              <StatCard label="Blood group" value={h.bloodGroup} icon={Droplet} tone="rose" />
              <StatCard label="Vision" value={h.vision} icon={Eye} tone="violet" hint={`Checked ${formatDate(h.lastCheckup, "dd MMM yyyy")}`} />
            </div>
            <div className="grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
              <Card>
                <CardHeaderRow title="Growth record" description="Height (cm) and weight (kg) from school check-ups" />
                <CardContent className="grid gap-6 md:grid-cols-2">
                  <LineTrend data={h.growth} xKey="month" series={[{ key: "heightCm", label: "Height (cm)" }]} height={200} label="Height over time" formatter={(v) => `${v} cm`} />
                  <LineTrend data={h.growth} xKey="month" series={[{ key: "weightKg", label: "Weight (kg)", color: "var(--chart-2)" }]} height={200} label="Weight over time" formatter={(v) => `${v} kg`} />
                </CardContent>
              </Card>
              <Card>
                <CardHeaderRow title="Medical information" action={<ShieldAlert className="size-4 text-muted-foreground" />} />
                <CardContent className="space-y-4">
                  <div>
                    <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Allergies</p>
                    <div className="flex flex-wrap gap-1.5">{h.allergies.length ? h.allergies.map((a) => <Badge key={a} variant="destructive">{a}</Badge>) : <span className="text-sm text-muted-foreground">None known</span>}</div>
                  </div>
                  <div>
                    <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Conditions</p>
                    <div className="flex flex-wrap gap-1.5">{h.conditions.length ? h.conditions.map((a) => <Badge key={a} variant="warning">{a}</Badge>) : <span className="text-sm text-muted-foreground">None reported</span>}</div>
                  </div>
                  <KeyValue columns={1} items={[
                    { label: "Emergency contact", value: <span className="flex items-center gap-1.5"><Phone className="size-3.5" />{h.emergencyContact.name} ({h.emergencyContact.relation}) · {formatPhone(h.emergencyContact.phone)}</span> },
                    { label: "Family doctor", value: <span className="flex items-center gap-1.5"><Stethoscope className="size-3.5" />{h.familyDoctor.name} · {formatPhone(h.familyDoctor.phone)}</span> },
                  ]} />
                  <div className="flex flex-wrap gap-2 border-t pt-4">
                    <Button size="sm" variant="outline" onClick={print}><Printer /> Print health card</Button>
                    <Button size="sm" variant="outline" asChild><Link to="/parent/messages"><MessageSquare /> Update details via class teacher</Link></Button>
                  </div>
                  <p className="text-xs text-muted-foreground">Health information is confidential and visible only to you, the class teacher and the school nurse.</p>
                </CardContent>
              </Card>
            </div>
          </div>
        );
      }}
    </QueryBoundary>
  );
}

export default function ParentHealth() {
  return (
    <>
      <PageHeader title="Health & wellbeing" description="Health records, growth and emergency information." actions={<ChildTabs />} />
      <WithChild>{(child) => <HealthDetail key={child.id} student={child} />}</WithChild>
    </>
  );
}
