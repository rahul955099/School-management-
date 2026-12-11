import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Switch } from "@/components/ui/misc";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/common/page-header";
import { PageSkeleton, QueryBoundary } from "@/components/common/states";
import { TextField } from "@/components/forms";
import { services, ServiceError } from "@/services";
import type { PlatformSettings } from "@/types";
import { MockServiceNotice } from "./shared";

export default function PlatformSettingsPage() {
  const query = useQuery({ queryKey: ["platform", "settings"], queryFn: () => services.platform.getSettings() });
  return (
    <div className="space-y-5">
      <PageHeader title="Platform settings" description="Defaults that apply to every school: trials, renewals, registration and maintenance." />
      <MockServiceNotice>Changes apply to this browser session only.</MockServiceNotice>
      <QueryBoundary query={query} skeleton={<PageSkeleton variant="cards" />}>{(s) => <SettingsForm initial={s} />}</QueryBoundary>
    </div>
  );
}

function SettingsForm({ initial }: { initial: PlatformSettings }) {
  const qc = useQueryClient();
  const [v, setV] = React.useState(initial);
  const [errors, setErrors] = React.useState<Partial<Record<keyof PlatformSettings, string>>>({});
  const save = useMutation({
    mutationFn: () => services.platform.updateSettings({ ...v }),
    onSuccess: (s) => {
      setV(s);
      qc.invalidateQueries({ queryKey: ["platform"] });
      toast.success("Platform settings saved", { description: "Mock change, recorded in the audit log." });
    },
    onError: (e) => toast.error(e instanceof ServiceError ? e.message : "Could not save settings."),
  });
  const set = <K extends keyof PlatformSettings>(k: K, val: PlatformSettings[K]) => { setV((p) => ({ ...p, [k]: val })); setErrors((e) => ({ ...e, [k]: undefined })); };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!v.platformName.trim()) next.platformName = "Enter a name";
    if (!/^\S+@\S+\.\S+$/.test(v.supportEmail)) next.supportEmail = "Enter a valid email address";
    if (!Number.isInteger(v.defaultTrialDays) || v.defaultTrialDays < 7 || v.defaultTrialDays > 90) next.defaultTrialDays = "Between 7 and 90 days";
    if (!Number.isInteger(v.gracePeriodDays) || v.gracePeriodDays < 0 || v.gracePeriodDays > 60) next.gracePeriodDays = "Between 0 and 60 days";
    setErrors(next);
    if (Object.keys(next).length === 0) save.mutate();
  };
  const toggles: { key: "allowSelfRegistration" | "requireManualApproval" | "maintenanceMode"; label: string; hint: string }[] = [
    { key: "allowSelfRegistration", label: "Allow schools to register themselves", hint: "Shows the registration form on the public site." },
    { key: "requireManualApproval", label: "Review every registration manually", hint: "New schools wait for platform approval before a workspace is created." },
    { key: "maintenanceMode", label: "Maintenance mode", hint: "Shows a maintenance banner to every school. Sign-in stays available." },
  ];
  return (
    <form onSubmit={submit} noValidate className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeaderRow title="General" />
        <CardContent className="space-y-4">
          <TextField label="Platform name" required value={v.platformName} onChange={(e) => set("platformName", e.target.value)} error={errors.platformName} />
          <TextField label="Support email" type="email" required value={v.supportEmail} onChange={(e) => set("supportEmail", e.target.value)} error={errors.supportEmail} />
          <TextField label="Support phone" inputMode="tel" value={v.supportPhone} onChange={(e) => set("supportPhone", e.target.value.replace(/[^\d+ ]/g, ""))} />
          <TextField label="Data region" value={v.dataRegion} readOnly hint="Fixed for this deployment." />
        </CardContent>
      </Card>
      <Card>
        <CardHeaderRow title="Subscriptions" />
        <CardContent className="space-y-4">
          <TextField label="Free trial length (days)" type="number" min={7} max={90} required value={v.defaultTrialDays} onChange={(e) => set("defaultTrialDays", Number(e.target.value))} error={errors.defaultTrialDays} />
          <TextField label="Grace period after renewal date (days)" type="number" min={0} max={60} required value={v.gracePeriodDays} onChange={(e) => set("gracePeriodDays", Number(e.target.value))} error={errors.gracePeriodDays} />
          <p className="text-sm text-muted-foreground">Renewal reminders go out {v.renewalReminderDays.join(", ")} days before renewal (not sent in this build).</p>
        </CardContent>
      </Card>
      <Card className="lg:col-span-2">
        <CardHeaderRow title="Registration and availability" />
        <CardContent className="divide-y">
          {toggles.map((t) => (
            <div key={t.key} className="flex items-center justify-between gap-4 py-3">
              <div>
                <Label htmlFor={`ps-${t.key}`}>{t.label}</Label>
                <p className="text-xs text-muted-foreground">{t.hint}</p>
              </div>
              <Switch id={`ps-${t.key}`} checked={v[t.key]} onCheckedChange={(c) => set(t.key, c)} />
            </div>
          ))}
        </CardContent>
      </Card>
      <div className="lg:col-span-2">
        <Button type="submit" loading={save.isPending}>{!save.isPending && <Save />} Save settings</Button>
      </div>
    </form>
  );
}
