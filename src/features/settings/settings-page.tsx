import * as React from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Camera, Download, Laptop, LogOut, Monitor, Moon, Palette, ShieldCheck, Smartphone, Sun, Trash2, UserRound, Bell, Lock, EyeOff } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar, Switch } from "@/components/ui/misc";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/common/page-header";
import { FormErrorSummary, PasswordField, PhoneField, SelectField, TextAreaField, TextField } from "@/components/forms";
import { useConfirm } from "@/components/common/confirm";
import { NotificationPreferencesCard } from "@/features/notifications/notifications-page";
import { StudentSecurityTab } from "@/features/student/security-tab";
import { StudentDataExportCard } from "@/features/student/data-export-card";
import { StudentAppearanceView, StudentProfileView, ViewOnlyNotice } from "@/features/student/settings-readonly";
import { services } from "@/services";
import { useAuthStore, useUser } from "@/store/auth-store";
import { useUIStore, type Theme } from "@/store/ui-store";
import { ROLES } from "@/constants/roles";
import { ALLOWED_IMAGE_EXTENSIONS } from "@/constants";
import { email, passwordPair, personName, phoneWithCountry, validateFile } from "@/lib/validation";
import { downloadTextFile } from "@/lib/export";
import { cn } from "@/lib/utils";

const profileSchema = z.object({ name: personName("Full name"), email, phone: phoneWithCountry, address: z.string().max(200, "Address must be 200 characters or fewer") });

function ProfileTab() {
  const user = useUser()!;
  const updateUser = useAuthStore((s) => s.updateUser);
  const [avatar, setAvatar] = React.useState<string | undefined>(user.avatarUrl);
  const [avatarError, setAvatarError] = React.useState<string | null>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const { register, handleSubmit, control, formState, reset } = useForm<z.infer<typeof profileSchema>>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: user.name, email: user.email, phone: { countryCode: "+91", number: user.phone.replace(/\D/g, "").slice(-10) }, address: "" },
    mode: "onTouched",
  });
  const save = useMutation({
    mutationFn: (v: z.infer<typeof profileSchema>) => services.profile.updateProfile(user, { name: v.name, email: v.email, phone: v.phone.number, address: v.address, avatarUrl: avatar }),
    onSuccess: (u) => { updateUser(u); reset(undefined, { keepValues: true }); toast.success("Profile updated"); },
    onError: (e) => toast.error("Couldn't update profile", { description: (e as Error).message }),
  });
  const pickAvatar = (f?: File) => {
    if (!f) return;
    const err = validateFile(f, ALLOWED_IMAGE_EXTENSIONS, 2);
    if (err) return setAvatarError(err);
    setAvatarError(null);
    const reader = new FileReader();
    reader.onload = () => setAvatar(String(reader.result));
    reader.readAsDataURL(f);
  };
  return (
    <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
      <Card>
        <CardContent className="flex flex-col items-center p-6 text-center">
          <div className="relative">
            <Avatar name={user.name} src={avatar} size="xl" className="size-24 text-3xl" />
            <button type="button" onClick={() => fileRef.current?.click()} className="absolute bottom-0 right-0 flex size-9 items-center justify-center rounded-full border-2 border-card bg-primary text-primary-foreground shadow-md hover:bg-primary/90" aria-label="Upload profile photo">
              <Camera className="size-4" />
            </button>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" tabIndex={-1} onChange={(e) => { pickAvatar(e.target.files?.[0]); e.target.value = ""; }} />
          </div>
          <p className="mt-4 font-semibold">{user.name}</p>
          <Badge variant="default" className="mt-1">{ROLES[user.role].label}</Badge>
          <p className="mt-4 text-xs text-muted-foreground">JPG, PNG or WEBP · max 2 MB · square images work best</p>
          {avatarError && <p className="mt-2 text-xs font-medium text-destructive" role="alert">{avatarError}</p>}
          {avatar && <Button variant="ghost" size="sm" className="mt-2" onClick={() => setAvatar(undefined)}><Trash2 /> Remove photo</Button>}
        </CardContent>
      </Card>
      <Card>
        <CardHeaderRow title="Personal information" description="Keep your contact details up to date so the school can reach you." />
        <CardContent>
          <form noValidate onSubmit={handleSubmit((v) => save.mutate(v))} className="space-y-4">
            {formState.submitCount > 0 && <FormErrorSummary errors={formState.errors} labels={{ name: "Full name", email: "Email", phone: "Mobile number", address: "Address" }} />}
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="Full name" required error={formState.errors.name?.message} {...register("name")} />
              <TextField label="Email" type="email" required error={formState.errors.email?.message} {...register("email")} />
              <Controller control={control} name="phone" render={({ field, fieldState }) => <PhoneField value={field.value} onChange={field.onChange} onBlur={field.onBlur} required error={fieldState.error?.message ?? (fieldState.error as { number?: { message?: string } } | undefined)?.number?.message} />} />
              <TextField label="Role" value={ROLES[user.role].label} disabled readOnly hint="Your role is managed by the school administrator." />
              <TextAreaField label="Address" className="sm:col-span-2" placeholder="House no., street, area, city, PIN" error={formState.errors.address?.message} {...register("address")} />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => { reset(); setAvatar(user.avatarUrl); }} disabled={!formState.isDirty && avatar === user.avatarUrl}>Discard</Button>
              <Button type="submit" loading={save.isPending} disabled={!formState.isDirty && avatar === user.avatarUrl}>Save changes</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

const pwSchema = passwordPair.and(z.object({ current: z.string().min(1, "Enter your current password") }));
function ChangePasswordCard() {
  const { register, handleSubmit, watch, formState, reset, setError } = useForm<{ current: string; password: string; confirmPassword: string }>({ resolver: zodResolver(pwSchema as never) as never, defaultValues: { current: "", password: "", confirmPassword: "" }, mode: "onTouched" });
  const pw = watch("password");
  return (
    <Card>
      <CardHeaderRow title="Change password" description="Use at least 8 characters with a mix of letters, numbers and symbols." />
      <CardContent>
        <form noValidate className="space-y-4" onSubmit={handleSubmit(async (v) => {
          try {
            await services.auth.changePassword(v.current, v.password);
            reset();
            toast.success("Password changed", { description: "Other devices have been signed out." });
          } catch (e) {
            setError("current", { message: (e as Error).message });
          }
        })}>
          <PasswordField label="Current password" autoComplete="current-password" required error={formState.errors.current?.message} {...register("current")} />
          <PasswordField label="New password" autoComplete="new-password" required showStrength strengthValue={pw} error={formState.errors.password?.message} {...register("password")} />
          <PasswordField label="Confirm new password" autoComplete="new-password" required error={formState.errors.confirmPassword?.message} {...register("confirmPassword")} />
          <div className="flex justify-end"><Button type="submit" loading={formState.isSubmitting}>Update password</Button></div>
        </form>
      </CardContent>
    </Card>
  );
}

function SecurityTab() {
  const confirm = useConfirm();
  const [twoFactor, setTwoFactor] = React.useState(false);
  const [sessions, setSessions] = React.useState([
    { id: "s1", device: "Chrome on Windows", location: "Hyderabad, IN", current: true, icon: Laptop, last: "Active now" },
    { id: "s2", device: "School Management System app on Android", location: "Hyderabad, IN", current: false, icon: Smartphone, last: "2 hours ago" },
    { id: "s3", device: "Safari on iPad", location: "Secunderabad, IN", current: false, icon: Monitor, last: "3 days ago" },
  ]);
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <ChangePasswordCard />
      <div className="space-y-6">
        <Card>
          <CardHeaderRow title="Two-step verification" description="Require a one-time code from your phone when signing in on a new device." action={<Switch checked={twoFactor} onCheckedChange={(v) => { setTwoFactor(v); toast.success(v ? "Two-step verification turned on" : "Two-step verification turned off", { description: v ? "Codes will be sent to your registered mobile." : undefined }); }} aria-label="Two-step verification" />} />
          <CardContent><p className="flex items-center gap-2 text-sm text-muted-foreground"><ShieldCheck className={cn("size-4", twoFactor ? "text-success" : "")} /> {twoFactor ? "Enabled via SMS to your registered mobile" : "Not enabled"}</p></CardContent>
        </Card>
        <Card>
          <CardHeaderRow title="Active sessions" description="Devices currently signed in to your account." action={
            <Button variant="outline" size="sm" disabled={sessions.length < 2} onClick={async () => {
              const { confirmed } = await confirm({ title: "Sign out all other devices?", description: "Everyone using your account on other devices will be signed out immediately.", confirmLabel: "Sign out others", tone: "destructive" });
              if (confirmed) { setSessions((s) => s.filter((x) => x.current)); toast.success("Signed out of other devices"); }
            }}><LogOut /> Sign out others</Button>
          } />
          <CardContent>
            <ul className="divide-y">
              {sessions.map((s) => (
                <li key={s.id} className="flex items-center gap-3 py-3">
                  <span className="flex size-10 items-center justify-center rounded-lg bg-muted"><s.icon className="size-5 text-muted-foreground" /></span>
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{s.device}</p><p className="text-xs text-muted-foreground">{s.location} · {s.last}</p></div>
                  {s.current ? <Badge variant="success">This device</Badge> : <Button variant="ghost" size="sm" onClick={() => { setSessions((x) => x.filter((y) => y.id !== s.id)); toast.success(`Signed out of ${s.device}`); }}>Sign out</Button>}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function PrivacyTab() {
  const user = useUser()!;
  const [prefs, setPrefs] = React.useState({ directory: true, aiPersonalisation: true, analytics: true, photo: false });
  const items: { k: keyof typeof prefs; title: string; desc: string }[] = [
    { k: "directory", title: "Show my profile in the school directory", desc: "Teachers and classmates can see your name and class." },
    { k: "aiPersonalisation", title: "Personalised suggestions (demo)", desc: "Allow the demo assistant to use your academic records to tailor study suggestions. Your data never leaves the school's tenant." },
    { k: "analytics", title: "Anonymous usage analytics", desc: "Help improve the product with anonymised usage data." },
    { k: "photo", title: "Use my photo in school publications", desc: "Newsletters, website and social media (requires guardian consent for minors)." },
  ];
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeaderRow title="Privacy preferences" description="Control how your information is used." />
        <CardContent className="space-y-4">
          {items.map((i) => (
            <div key={i.k} className="flex items-start justify-between gap-4">
              <div><Label htmlFor={`pv-${i.k}`}>{i.title}</Label><p className="mt-0.5 text-xs text-muted-foreground">{i.desc}</p></div>
              <Switch id={`pv-${i.k}`} checked={prefs[i.k]} onCheckedChange={(v) => { setPrefs((p) => ({ ...p, [i.k]: v })); toast.success("Privacy preference updated"); }} />
            </div>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardHeaderRow title="Your data" description="Download a copy of your account information." />
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">The export includes your profile, preferences and role. Academic records are issued by the school office on request.</p>
          <Button variant="outline" onClick={() => { downloadTextFile(`sms-my-data-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ profile: { name: user.name, email: user.email, phone: user.phone, role: user.role }, privacy: prefs, exportedAt: new Date().toISOString(), note: "Development sample data" }, null, 2), "application/json"); toast.success("Your data export has been downloaded"); }}>
            <Download /> Download my data (JSON)
          </Button>
          <div className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground"><EyeOff className="mb-1 size-4" /> School Management System never shares your personal information with other families or schools.</div>
        </CardContent>
      </Card>
    </div>
  );
}

export function AppearanceCard() {
  const { theme, setTheme, density, setDensity, language, setLanguage } = useUIStore();
  const opts: { v: Theme; label: string; icon: typeof Sun }[] = [{ v: "light", label: "Light", icon: Sun }, { v: "dark", label: "Dark", icon: Moon }, { v: "system", label: "System", icon: Monitor }];
  return (
    <Card>
      <CardHeaderRow title="Appearance & language" description="Personalise how School Management System looks on this device." />
      <CardContent className="space-y-6">
        <div>
          <p className="mb-2 text-sm font-medium">Theme</p>
          <div className="grid grid-cols-3 gap-3" role="radiogroup" aria-label="Theme">
            {opts.map((o) => (
              <button key={o.v} type="button" role="radio" aria-checked={theme === o.v} onClick={() => setTheme(o.v)} className={cn("flex flex-col items-center gap-2 rounded-xl border p-4 text-sm transition", theme === o.v ? "border-primary bg-primary/5 text-primary ring-1 ring-primary" : "hover:bg-accent")}>
                <o.icon className="size-5" /> {o.label}
              </button>
            ))}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Density" value={density} onChange={(e) => { setDensity(e.target.value as "comfortable" | "compact"); toast.success("Display density updated"); }} options={[{ value: "comfortable", label: "Comfortable" }, { value: "compact", label: "Compact" }]} />
          <SelectField label="Language" value={language} onChange={(e) => { setLanguage(e.target.value as "en" | "hi" | "te"); toast.success("Language preference saved", { description: "Translations for Hindi and Telugu arrive in a later release." }); }} options={[{ value: "en", label: "English" }, { value: "hi", label: "हिन्दी (Hindi)" }, { value: "te", label: "తెలుగు (Telugu)" }]} />
        </div>
      </CardContent>
    </Card>
  );
}

export function PersonalSettingsTabs() {
  // Students: Settings are view only (no forms, switches, save or delete), there is no Privacy tab,
  // and the data export from that tab is on Profile. The mock services also refuse student writes;
  // the real API must enforce the same rule. Tabs are local state, not URLs, so a removed tab
  // cannot be opened by address. Every other role keeps the editable settings unchanged.
  const isStudent = useUser()?.role === "student";
  return (
    <>
    {isStudent && <ViewOnlyNotice />}
    <Tabs defaultValue="profile">
      <TabsList>
        <TabsTrigger value="profile"><UserRound /> Profile</TabsTrigger>
        <TabsTrigger value="security"><Lock /> Security</TabsTrigger>
        <TabsTrigger value="notifications"><Bell /> Notifications</TabsTrigger>
        {!isStudent && <TabsTrigger value="privacy"><ShieldCheck /> Privacy</TabsTrigger>}
        <TabsTrigger value="appearance"><Palette /> Appearance</TabsTrigger>
      </TabsList>
      <TabsContent value="profile">{isStudent ? <><StudentProfileView /><StudentDataExportCard /></> : <ProfileTab />}</TabsContent>
      <TabsContent value="security">{isStudent ? <StudentSecurityTab /> : <SecurityTab />}</TabsContent>
      <TabsContent value="notifications"><div className="max-w-2xl"><NotificationPreferencesCard readOnly={isStudent} /></div></TabsContent>
      {!isStudent && <TabsContent value="privacy"><PrivacyTab /></TabsContent>}
      <TabsContent value="appearance"><div className="max-w-2xl">{isStudent ? <StudentAppearanceView /> : <AppearanceCard />}</div></TabsContent>
    </Tabs>
    </>
  );
}

export default function SettingsPage() {
  const isStudent = useUser()?.role === "student";
  return (
    <>
      <PageHeader title="Settings" description={isStudent ? "View your profile, account, notification and display settings." : "Manage your profile, security, notifications and privacy."} />
      <PersonalSettingsTabs />
    </>
  );
}
