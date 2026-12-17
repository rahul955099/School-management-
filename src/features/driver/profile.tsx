import { Link } from "react-router";
import { IdCard, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Avatar } from "@/components/ui/misc";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { KeyValue } from "@/components/common/misc";
import { PageSkeleton, QueryBoundary } from "@/components/common/states";
import { formatDate, formatPhone } from "@/lib/format";
import { useDriverProfile } from "./hooks";

export default function DriverProfilePage() {
  const q = useDriverProfile();
  return (
    <div className="space-y-5">
      <PageHeader title="My profile" description="Your details as recorded by the transport office." actions={<Button asChild variant="outline"><Link to="/driver/settings">Account settings</Link></Button>} />
      <QueryBoundary query={q} skeleton={<PageSkeleton variant="cards" />}>
        {(p) => (
          <div className="grid gap-5 lg:grid-cols-3">
            <Card>
              <CardContent className="flex flex-col items-center gap-3 p-6 text-center">
                <Avatar name={p.driver.name} size="xl" />
                <div>
                  <p className="font-display text-lg font-semibold">{p.driver.name}</p>
                  <p className="text-sm text-muted-foreground">Bus Driver · {p.employeeId}</p>
                </div>
                <StatusBadge status={p.driver.status} />
              </CardContent>
            </Card>
            <Card className="lg:col-span-2">
              <CardHeaderRow title={<span className="flex items-center gap-2"><IdCard className="size-5 text-primary" aria-hidden /> Details</span>} />
              <CardContent>
                <KeyValue items={[
                  { label: "Mobile", value: formatPhone(p.driver.phone) },
                  { label: "School", value: p.schoolName },
                  { label: "Driving licence", value: p.driver.licenseNo },
                  { label: "Licence valid until", value: formatDate(p.driver.licenseExpiry) },
                  { label: "Experience", value: `${p.driver.experienceYears} years` },
                  { label: "Joined", value: formatDate(p.joinedOn) },
                  { label: "Assigned bus", value: p.vehicle.regNo },
                  { label: "Route", value: `${p.route.code} · ${p.route.name}` },
                ]} />
                <p className="mt-5 text-xs text-muted-foreground">To correct any detail, contact the transport office.</p>
              </CardContent>
            </Card>
            <Card className="lg:col-span-3">
              <CardHeaderRow title="Emergency contacts" />
              <CardContent className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {p.emergencyContacts.map((e) => (
                  <a key={e.id} href={`tel:${e.phone}`} className="flex min-h-12 items-center gap-3 rounded-lg border px-3 py-2 hover:bg-accent/40">
                    <Phone className="size-4 text-primary" aria-hidden />
                    <span><span className="block text-sm font-medium">{e.label}</span><span className="block text-xs text-muted-foreground">{e.phone}</span></span>
                  </a>
                ))}
              </CardContent>
            </Card>
          </div>
        )}
      </QueryBoundary>
    </div>
  );
}
