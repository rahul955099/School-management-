import * as React from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Phone, Siren } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { PageHeader } from "@/components/common/page-header";
import { PageSkeleton, QueryBoundary } from "@/components/common/states";
import { SelectField, TextAreaField } from "@/components/forms";
import { services, ServiceError, USE_MOCK_API, type EmergencyKind } from "@/services";
import { formatTime } from "@/lib/format";
import { useDriverProfile } from "./hooks";
import { SimulatedNotice } from "./shared";

const KINDS: EmergencyKind[] = ["Breakdown", "Accident", "Medical", "Traffic delay", "Other"];

export default function EmergencyPage() {
  const profile = useDriverProfile();
  const [kind, setKind] = React.useState<EmergencyKind>("Breakdown");
  const [note, setNote] = React.useState("");
  const raise = useMutation({
    mutationFn: () => services.driver.raiseEmergency({ kind, note }),
    onSuccess: () => setNote(""),
    onError: (e) => toast.error(e instanceof ServiceError ? e.message : "Could not send the alert. Call the school office."),
  });
  return (
    <div className="space-y-5">
      <PageHeader title="Emergency support" description="Call for help, or alert the transport office." />
      <div className="rounded-xl border-2 border-destructive/50 bg-destructive/5 p-4">
        <p className="font-semibold text-destructive">In a life-threatening emergency, call 112 first.</p>
        <a href="tel:112" className="mt-3 flex h-14 items-center justify-center gap-2 rounded-lg bg-destructive text-lg font-semibold text-destructive-foreground"><Phone className="size-5" aria-hidden /> Call 112</a>
      </div>
      <QueryBoundary query={profile} skeleton={<PageSkeleton variant="cards" />}>
        {(p) => (
          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeaderRow title="Call" />
              <CardContent className="grid gap-2">
                {p.emergencyContacts.map((e) => (
                  <a key={e.id} href={`tel:${e.phone}`} className="flex min-h-14 items-center justify-between gap-3 rounded-lg border px-4 py-2 hover:bg-accent/40">
                    <span><span className="block font-medium">{e.label}</span><span className="block text-xs text-muted-foreground">{e.name}</span></span>
                    <span className="flex items-center gap-2 font-mono text-sm"><Phone className="size-4 text-primary" aria-hidden />{e.phone}</span>
                  </a>
                ))}
              </CardContent>
            </Card>
            <Card>
              <CardHeaderRow title={<span className="flex items-center gap-2"><Siren className="size-5 text-destructive" aria-hidden /> Alert the transport office</span>} description="Sends your bus, route and note to the transport desk." />
              <CardContent className="space-y-3">
                <SimulatedNotice>{USE_MOCK_API ? "Simulated alert: nobody is actually notified in this build. Always phone as well." : "Phone the transport office as well."}</SimulatedNotice>
                {raise.data ? (
                  <div className="rounded-lg border border-success/40 bg-success/5 p-3 text-sm" role="status">
                    Alert recorded at {formatTime(raise.data.at)}. Reference <strong className="font-mono">{raise.data.reference}</strong>.
                    <Button variant="link" className="ml-1" onClick={() => raise.reset()}>Send another</Button>
                  </div>
                ) : (
                  <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); raise.mutate(); }}>
                    <SelectField label="What happened?" value={kind} onChange={(e) => setKind(e.target.value as EmergencyKind)} options={KINDS.map((k) => ({ value: k, label: k }))} />
                    <TextAreaField label="Details (optional)" rows={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Where are you? Is anyone hurt?" />
                    <Button type="submit" variant="destructive" size="lg" className="h-14 w-full text-base" loading={raise.isPending}><Siren /> Send alert</Button>
                  </form>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </QueryBoundary>
    </div>
  );
}
