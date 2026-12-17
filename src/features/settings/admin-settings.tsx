import * as React from "react";
import { useBlocker } from "react-router";
import { z } from "zod";
import { toast } from "sonner";
import { Bot, CalendarCog, Info, IndianRupee, Lock, RotateCcw, Save, ShieldCheck, UserRound } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/misc";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/common/page-header";
import { useConfirm } from "@/components/common/confirm";
import { SelectField, TextField } from "@/components/forms";
import { useCan } from "@/hooks";
import { useAuthStore } from "@/store/auth-store";
import { DEFAULT_SYSTEM_SETTINGS, useSystemSettings, type SystemSettings } from "@/store/system-settings-store";
import { formatDateTime } from "@/lib/format";
import { intInRange } from "@/lib/validation";
import { PersonalSettingsTabs } from "./settings-page";

const schema = z.object({
  attendanceThreshold: intInRange("Attendance threshold", 50, 100),
  lateAfter: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a time"),
  workingSaturdays: z.enum(["none", "alternate", "all"]),
  lateFeePercent: z.coerce.number<number>().min(0, "Cannot be negative").max(10, "Late fee above 10% per month is not allowed"),
  graceDays: intInRange("Grace period", 0, 60),
  receiptPrefix: z.string().trim().toUpperCase().regex(/^[A-Z]{2,6}$/, "2–6 letters"),
  sessionTimeoutMins: intInRange("Session timeout", 5, 240),
  maxLoginAttempts: intInRange("Login attempts", 3, 10),
  minPasswordLength: intInRange("Minimum password length", 8, 64),
  require2faForAdmins: z.boolean(),
  aiForStudents: z.boolean(),
  aiForParents: z.boolean(),
  aiChatRetentionDays: intInRange("Retention", 7, 365),
  dateFormat: z.enum(["dd MMM yyyy", "dd/MM/yyyy"]),
});

function Section({ icon: Icon, title, description, children }: { icon: LucideIcon; title: string; description: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeaderRow title={<span className="inline-flex items-center gap-2"><Icon className="size-4 text-primary" /> {title}</span>} description={description} />
      <CardContent className="grid gap-4 sm:grid-cols-2">{children}</CardContent>
    </Card>
  );
}
function ToggleRow({ id, label, hint, checked, onChange, disabled }: { id: string; label: string; hint?: string; checked: boolean; onChange?: (v: boolean) => void; disabled?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-md border p-3 sm:col-span-2">
      <label htmlFor={id} className="text-sm"><span className="font-medium">{label}</span>{hint && <span className="mt-0.5 block text-xs text-muted-foreground">{hint}</span>}</label>
      <Switch id={id} checked={checked} onCheckedChange={onChange} disabled={disabled} />
    </div>
  );
}

function SystemSettingsForm() {
  const confirm = useConfirm();
  const user = useAuthStore((s) => s.session?.user);
  const { settings, save, updatedAt, updatedBy } = useSystemSettings();
  const [v, setV] = React.useState<SystemSettings>(settings);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const dirty = JSON.stringify(v) !== JSON.stringify(settings);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname);
  React.useEffect(() => {
    if (blocker.state !== "blocked") return;
    void confirm({ title: "Discard unsaved settings?", description: "Your changes to system settings have not been saved.", confirmLabel: "Discard", cancelLabel: "Keep editing", tone: "destructive" }).then(({ confirmed }) => (confirmed ? blocker.proceed() : blocker.reset()));
  }, [blocker, confirm]);
  const set = <K extends keyof SystemSettings>(k: K, val: SystemSettings[K]) => setV((x) => ({ ...x, [k]: val }));
  const num = (k: keyof SystemSettings) => (e: React.ChangeEvent<HTMLInputElement>) => set(k, (e.target.value === "" ? "" : Number(e.target.value)) as never);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = schema.safeParse(v);
    if (!r.success) {
      const errs: Record<string, string> = {};
      for (const i of r.error.issues) errs[String(i.path[0])] ??= i.message;
      setErrors(errs);
      toast.error("Fix the highlighted settings");
      return;
    }
    setErrors({});
    const weakened = r.data.sessionTimeoutMins > settings.sessionTimeoutMins || r.data.maxLoginAttempts > settings.maxLoginAttempts || r.data.minPasswordLength < settings.minPasswordLength || (!r.data.require2faForAdmins && settings.require2faForAdmins);
    if (weakened) {
      const { confirmed } = await confirm({ title: "Relax the security policy?", description: "These changes make accounts easier to compromise. The change is recorded in the audit trail with your reason.", confirmLabel: "Save anyway", tone: "destructive", requireReason: true });
      if (!confirmed) return;
    }
    save(r.data, user?.name ?? "Administrator");
    setV(r.data);
    toast.success("System settings saved");
  };
  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <div role="note" className="flex gap-3 rounded-lg border border-info/40 bg-info/5 p-3 text-sm">
        <Info className="mt-0.5 size-4 shrink-0 text-info" />
        <p><strong>Development mode:</strong> these settings are saved in this browser only. In production they are stored and <em>enforced by the server</em> — security limits set here are not a substitute for server-side checks.</p>
      </div>
      <Section icon={CalendarCog} title="Academic & attendance" description="Applies to every class and the attendance reports.">
        <TextField label="Minimum attendance (%)" type="number" min={50} max={100} value={v.attendanceThreshold} onChange={num("attendanceThreshold")} error={errors.attendanceThreshold} hint="Students below this are flagged to teachers and parents" />
        <TextField label="Mark late after" type="time" value={v.lateAfter} onChange={(e) => set("lateAfter", e.target.value)} error={errors.lateAfter} />
        <SelectField label="Working Saturdays" value={v.workingSaturdays} onChange={(e) => set("workingSaturdays", e.target.value as SystemSettings["workingSaturdays"])} options={[{ value: "none", label: "None" }, { value: "alternate", label: "2nd & 4th Saturday off" }, { value: "all", label: "All Saturdays" }]} />
        <SelectField label="Date format" value={v.dateFormat} onChange={(e) => set("dateFormat", e.target.value as SystemSettings["dateFormat"])} options={[{ value: "dd MMM yyyy", label: "09 Dec 2026" }, { value: "dd/MM/yyyy", label: "09/12/2026" }]} />
      </Section>
      <Section icon={IndianRupee} title="Fees" description="Currency is Indian Rupee (₹). Changes apply to new invoices only.">
        <TextField label="Late fee (% per month)" type="number" step={0.5} min={0} max={10} value={v.lateFeePercent} onChange={num("lateFeePercent")} error={errors.lateFeePercent} />
        <TextField label="Grace period (days)" type="number" min={0} max={60} value={v.graceDays} onChange={num("graceDays")} error={errors.graceDays} />
        <TextField label="Receipt number prefix" value={v.receiptPrefix} onChange={(e) => set("receiptPrefix", e.target.value.toUpperCase())} maxLength={6} error={errors.receiptPrefix} hint={`Example: ${v.receiptPrefix || "RCPT"}-2026-000123`} />
      </Section>
      <Section icon={Lock} title="Security policy" description="Account protection for all portals.">
        <TextField label="Idle session timeout (minutes)" type="number" min={5} max={240} value={v.sessionTimeoutMins} onChange={num("sessionTimeoutMins")} error={errors.sessionTimeoutMins} />
        <TextField label="Failed sign-ins before lockout" type="number" min={3} max={10} value={v.maxLoginAttempts} onChange={num("maxLoginAttempts")} error={errors.maxLoginAttempts} />
        <TextField label="Minimum password length" type="number" min={8} max={64} value={v.minPasswordLength} onChange={num("minPasswordLength")} error={errors.minPasswordLength} hint="Never below 8. Passwords also need upper, lower, number and symbol." />
        <ToggleRow id="2fa" label="Require two-factor sign-in for administrative roles" hint="Principal, accountant, admin and IT roles" checked={v.require2faForAdmins} onChange={(c) => set("require2faForAdmins", c)} />
      </Section>
      <Section icon={Bot} title="Assistant (demo)" description="Controls for the role-aware assistant. Demo only: no AI model is connected.">
        <ToggleRow id="ai-s" label="Enable the demo study assistant for students" checked={v.aiForStudents} onChange={(c) => set("aiForStudents", c)} />
        <ToggleRow id="ai-p" label="Enable the demo assistant for parents" checked={v.aiForParents} onChange={(c) => set("aiForParents", c)} />
        <ToggleRow id="ai-r" label="Teachers must review assistant-generated academic content before it is published" hint="Always on — this safeguard cannot be disabled." checked disabled />
        <TextField label="Keep assistant conversations for (days)" type="number" min={7} max={365} value={v.aiChatRetentionDays} onChange={num("aiChatRetentionDays")} error={errors.aiChatRetentionDays} />
        <p className="flex items-start gap-2 self-center text-xs text-muted-foreground"><ShieldCheck className="mt-0.5 size-3.5 shrink-0" /> The assistant only answers from data the signed-in user is allowed to see. Predictions are shown as estimates and never trigger automatic decisions about a child.</p>
      </Section>
      <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-background/95 p-3 backdrop-blur">
        <p className="text-xs text-muted-foreground">{dirty ? "You have unsaved changes." : updatedAt ? `Last saved ${formatDateTime(updatedAt)} by ${updatedBy}` : "Using default settings."}</p>
        <div className="flex gap-2">
          <Button type="button" variant="ghost" onClick={async () => { const { confirmed } = await confirm({ title: "Restore default settings?", description: "The form is reset to the recommended defaults. Nothing is saved until you click Save.", confirmLabel: "Restore defaults" }); if (confirmed) { setV(DEFAULT_SYSTEM_SETTINGS); setErrors({}); } }}><RotateCcw /> Defaults</Button>
          <Button type="button" variant="outline" disabled={!dirty} onClick={() => { setV(settings); setErrors({}); }}>Discard</Button>
          <Button type="submit" disabled={!dirty}><Save /> Save settings</Button>
        </div>
      </div>
    </form>
  );
}

export default function AdminSettings() {
  const can = useCan();
  if (!can("settings.manage")) {
    return (<><PageHeader title="Settings" description="Manage your profile, security, notifications and privacy." /><PersonalSettingsTabs /></>);
  }
  return (
    <>
      <PageHeader title="Settings" description="Your account, and school-wide system configuration." />
      <Tabs defaultValue="system">
        <TabsList className="mb-4"><TabsTrigger value="system"><CalendarCog className="size-4" /> System</TabsTrigger><TabsTrigger value="account"><UserRound className="size-4" /> My account</TabsTrigger></TabsList>
        <TabsContent value="system"><div className="max-w-4xl"><SystemSettingsForm /></div></TabsContent>
        <TabsContent value="account"><PersonalSettingsTabs /></TabsContent>
      </Tabs>
    </>
  );
}
