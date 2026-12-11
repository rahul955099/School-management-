import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, ClipboardCheck, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { PageHeader } from "@/components/common/page-header";
import { PageSkeleton, QueryBoundary } from "@/components/common/states";
import { SelectField, TextField } from "@/components/forms";
import { services, ServiceError, type ChecklistInput } from "@/services";
import { formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ChecklistItemId, VehicleChecklist } from "@/types";
import { DRIVER_KEY } from "./hooks";
import { SimulatedNotice } from "./shared";

const CHECK_ITEMS: { id: ChecklistItemId; label: string; hint: string; critical?: boolean }[] = [
  { id: "brakes", label: "Brakes", hint: "Pedal firm, handbrake holds", critical: true },
  { id: "tyres", label: "Tyres", hint: "Pressure, tread and no visible damage", critical: true },
  { id: "lights", label: "Lights & indicators", hint: "Headlights, brake lights, indicators, hazard", critical: true },
  { id: "fuel", label: "Fuel", hint: "Enough for the full trip" },
  { id: "firstAid", label: "First aid kit", hint: "Present, sealed and in date" },
  { id: "emergencyEquipment", label: "Emergency equipment", hint: "Fire extinguisher, emergency exit, hammer" },
  { id: "generalCondition", label: "General condition", hint: "Seats, belts, doors, windows, cleanliness" },
];
const FUEL: VehicleChecklist["fuelLevel"][] = ["Full", "Three quarters", "Half", "Quarter", "Low"];

export default function ChecklistPage() {
  const query = useQuery({ queryKey: [...DRIVER_KEY, "checklist"], queryFn: () => services.driver.getChecklist() });
  return (
    <div className="space-y-5">
      <PageHeader title="Vehicle checklist" description="Check the bus before every trip. The trip can't start until today's checklist is submitted." />
      <SimulatedNotice>Mock submission: the result is kept in this browser session and is not sent to the transport office.</SimulatedNotice>
      <QueryBoundary query={query} skeleton={<PageSkeleton variant="cards" />}>{(c) => (c ? <Submitted c={c} /> : <ChecklistForm />)}</QueryBoundary>
    </div>
  );
}

function Submitted({ c }: { c: VehicleChecklist }) {
  return (
    <Card>
      <CardHeaderRow title={<span className="flex items-center gap-2"><CheckCircle2 className="size-5 text-success" aria-hidden /> Submitted at {formatTime(c.submittedAt)}</span>} description={`${c.vehicleRegNo} · fuel ${c.fuelLevel.toLowerCase()} · odometer ${c.odometerKm.toLocaleString("en-IN")} km`} />
      <CardContent>
        <ul className="divide-y">
          {CHECK_ITEMS.map((i) => {
            const r = c.items[i.id];
            return (
              <li key={i.id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
                <span>{i.label}{r.note && <span className="block text-xs text-muted-foreground">{r.note}</span>}</span>
                <span className={cn("flex items-center gap-1.5 font-medium", r.ok ? "text-success" : "text-destructive")}>
                  {r.ok ? <CheckCircle2 className="size-4" aria-hidden /> : <TriangleAlert className="size-4" aria-hidden />} {r.ok ? "OK" : "Issue"}
                </span>
              </li>
            );
          })}
        </ul>
        {c.issues > 0 && <p className="mt-3 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">{c.issues} issue(s) reported. Tell the transport office before driving.</p>}
      </CardContent>
    </Card>
  );
}

function ChecklistForm() {
  const qc = useQueryClient();
  const [items, setItems] = React.useState<Record<ChecklistItemId, { ok: boolean | null; note: string }>>(
    () => Object.fromEntries(CHECK_ITEMS.map((i) => [i.id, { ok: null, note: "" }])) as Record<ChecklistItemId, { ok: boolean | null; note: string }>,
  );
  const [fuel, setFuel] = React.useState<VehicleChecklist["fuelLevel"]>("Full");
  const [odometer, setOdometer] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const submit = useMutation({
    mutationFn: (input: ChecklistInput) => services.driver.submitChecklist(input),
    onSuccess: (c) => {
      qc.setQueryData([...DRIVER_KEY, "checklist"], c);
      qc.invalidateQueries({ queryKey: DRIVER_KEY });
      toast.success("Checklist submitted", { description: c.issues ? `${c.issues} issue(s) reported` : "All items OK" });
    },
    onError: (e) => toast.error(e instanceof ServiceError ? e.message : "Could not submit the checklist."),
  });
  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    for (const i of CHECK_ITEMS) {
      if (items[i.id].ok === null) next[i.id] = `Mark ${i.label.toLowerCase()} as OK or Issue`;
      else if (items[i.id].ok === false && items[i.id].note.trim().length < 3) next[i.id] = "Describe the issue";
    }
    const km = Number(odometer);
    if (!odometer || !Number.isInteger(km) || km <= 0 || km > 2_000_000) next.odometer = "Enter the odometer reading in km";
    setErrors(next);
    if (Object.keys(next).length) {
      document.getElementById(`chk-${Object.keys(next)[0]}`)?.focus();
      return;
    }
    submit.mutate({
      items: Object.fromEntries(CHECK_ITEMS.map((i) => [i.id, { ok: items[i.id].ok === true, note: items[i.id].note.trim() || undefined }])) as ChecklistInput["items"],
      fuelLevel: fuel,
      odometerKm: km,
    });
  };
  const set = (id: ChecklistItemId, patch: Partial<{ ok: boolean; note: string }>) => {
    setItems((p) => ({ ...p, [id]: { ...p[id], ...patch } }));
    setErrors((e) => ({ ...e, [id]: "" }));
  };
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <Card>
        <CardHeaderRow title={<span className="flex items-center gap-2"><ClipboardCheck className="size-5 text-primary" aria-hidden /> Today's checks</span>} description="Brakes, tyres and lights must be OK for the trip to start." />
        <CardContent className="divide-y">
          {CHECK_ITEMS.map((i) => {
            const v = items[i.id];
            const err = errors[i.id];
            return (
              <fieldset key={i.id} className="py-3" aria-describedby={err ? `chk-${i.id}-err` : undefined}>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <legend className="float-left">
                    <span className="font-medium">{i.label}</span>{i.critical && <span className="ml-1.5 text-xs text-destructive">required OK</span>}
                    <span className="block text-xs text-muted-foreground">{i.hint}</span>
                  </legend>
                  <div className="flex gap-2" role="radiogroup" aria-label={i.label}>
                    <Button id={`chk-${i.id}`} type="button" role="radio" aria-checked={v.ok === true} size="lg" variant={v.ok === true ? "success" : "outline"} className="h-11 min-w-24" onClick={() => set(i.id, { ok: true })}>OK</Button>
                    <Button type="button" role="radio" aria-checked={v.ok === false} size="lg" variant={v.ok === false ? "destructive" : "outline"} className="h-11 min-w-24" onClick={() => set(i.id, { ok: false })}>Issue</Button>
                  </div>
                </div>
                {v.ok === false && <TextField className="mt-3" label={`Describe the ${i.label.toLowerCase()} issue`} value={v.note} onChange={(e) => set(i.id, { note: e.target.value })} maxLength={200} />}
                {err && <p id={`chk-${i.id}-err`} className="mt-2 text-sm text-destructive" role="alert">{err}</p>}
              </fieldset>
            );
          })}
        </CardContent>
      </Card>
      <Card>
        <CardContent className="grid gap-4 p-5 sm:grid-cols-2">
          <SelectField label="Fuel level" value={fuel} onChange={(e) => setFuel(e.target.value as VehicleChecklist["fuelLevel"])} options={FUEL.map((f) => ({ value: f, label: f }))} />
          <TextField id="chk-odometer" label="Odometer (km)" inputMode="numeric" required value={odometer} onChange={(e) => { setOdometer(e.target.value.replace(/\D/g, "")); setErrors((x) => ({ ...x, odometer: "" })); }} error={errors.odometer || undefined} />
        </CardContent>
      </Card>
      <Button type="submit" size="lg" className="h-14 w-full text-base sm:w-auto" loading={submit.isPending}>Submit checklist</Button>
    </form>
  );
}
