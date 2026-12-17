import * as React from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useLocation, useNavigate } from "react-router";
import { toast } from "sonner";
import { BookOpenCheck, Briefcase, Bus, ChevronDown, CircleAlert, FlaskConical, GraduationCap, LogIn, Mail, ShieldCheck, Smartphone, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/misc";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PasswordField, PhoneField, SelectField, TextField } from "@/components/forms";
import { ROLES, PORTAL_HOME, portalForRole, rolesInFamily, type RoleFamily } from "@/constants/roles";
import { PRODUCT_NAME } from "@/constants";
import { email, phoneWithCountry } from "@/lib/validation";
import { cn } from "@/lib/utils";
import { services, ServiceError, USE_MOCK_API, type LoginResult, type SchoolChoice, type SecondFactorChallenge } from "@/services";
import { useAuthStore } from "@/store/auth-store";
import type { Role } from "@/types";
import { AuthAlert, AuthHeader } from "./auth-card";
import { SchoolPickerStep, SecondFactorStep } from "./login-steps";

/** Phase 3: sign-in steps after the password (school choice, platform second factor). */
type Step = { kind: "school"; schools: SchoolChoice[]; remember: boolean } | { kind: "second-factor"; challenge: SecondFactorChallenge; remember: boolean };

type Audience = "student" | "parent" | "teacher" | "staff" | "driver" | "platform";
/** One button per role family (see ROLE_FAMILIES). School Staff covers the nine staff roles, picked below. */
const AUDIENCES: { id: Audience; label: RoleFamily; icon: typeof GraduationCap; hint: string }[] = [
  { id: "student", label: "Student", icon: GraduationCap, hint: "Classes & results" },
  { id: "parent", label: "Parent", icon: Users, hint: "Your child's progress" },
  { id: "teacher", label: "Teacher", icon: BookOpenCheck, hint: "Classes & marking" },
  { id: "staff", label: "School Staff", icon: Briefcase, hint: "Administration" },
  { id: "driver", label: "Bus Driver", icon: Bus, hint: "Route & pickups" },
  { id: "platform", label: "Platform Admin", icon: ShieldCheck, hint: "All schools" },
];
const STAFF_ROLES = rolesInFamily("School Staff");

/** The single role behind each non-staff audience. */
const AUDIENCE_ROLE: Record<Exclude<Audience, "staff">, Role> = { student: "student", parent: "parent", teacher: "teacher", driver: "bus_driver", platform: "platform_super_admin" };
const audienceFor = (r: Role): Audience => {
  const p = ROLES[r].portal;
  return p === "admin" ? "staff" : p;
};

const schema = z
  .object({
    method: z.enum(["email", "phone"]),
    email: z.string(),
    phone: z.object({ countryCode: z.string(), number: z.string() }),
    password: z.string().min(1, "Enter your password"),
    remember: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.method === "email") {
      const r = email.safeParse(v.email);
      if (!r.success) ctx.addIssue({ code: "custom", path: ["email"], message: r.error.issues[0]!.message });
    } else {
      const r = phoneWithCountry.safeParse(v.phone);
      if (!r.success) ctx.addIssue({ code: "custom", path: ["phone"], message: r.error.issues[0]!.message });
    }
  });
type FormValues = z.infer<typeof schema>;

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const setSession = useAuthStore((s) => s.setSession);
  const [audience, setAudience] = React.useState<Audience>("student");
  const [staffRole, setStaffRole] = React.useState<Role>("school_admin");
  const [error, setError] = React.useState<{ message: string; actualRole?: Role; attemptsLeft?: number; disabled?: boolean } | null>(null);
  const [demoOpen, setDemoOpen] = React.useState(false);
  const [step, setStep] = React.useState<Step | null>(null);
  const role: Role = audience === "staff" ? staffRole : AUDIENCE_ROLE[audience];
  const radios = React.useRef<(HTMLButtonElement | null)[]>([]);
  const chooseAudience = (a: Audience) => { setAudience(a); setError(null); };
  // Radio-group keyboard pattern: arrow keys move and select, one tab stop for the group.
  const onRadioKey = (e: React.KeyboardEvent, i: number) => {
    const delta = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!delta) return;
    e.preventDefault();
    const next = (i + delta + AUDIENCES.length) % AUDIENCES.length;
    chooseAudience(AUDIENCES[next]!.id);
    radios.current[next]?.focus();
  };

  const { register, handleSubmit, control, watch, setValue, formState, setFocus } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { method: "email", email: "", phone: { countryCode: "+91", number: "" }, password: "", remember: false },
    mode: "onTouched",
  });
  const method = watch("method");

  const onSubmit = handleSubmit(async (v) => {
    setError(null);
    const identifier = v.method === "email" ? v.email.trim() : `${v.phone.countryCode}${v.phone.number}`;
    try {
      const result = await services.auth.login({ identifier, password: v.password, role, remember: v.remember });
      setValue("password", "");
      // Nothing is stored until every step is done: a pending result grants no access.
      if (result.secondFactor) return setStep({ kind: "second-factor", challenge: result.secondFactor, remember: v.remember });
      if (result.requiresSchoolSelection) return setStep({ kind: "school", schools: result.schools ?? [], remember: v.remember });
      finish(result, v.remember);
    } catch (e) {
      setValue("password", "");
      if (e instanceof ServiceError) {
        if (e.code === "ACCOUNT_LOCKED") return navigate("/account-locked", { state: { identifier } });
        setError({ message: e.message, actualRole: e.details?.actualRole as Role | undefined, attemptsLeft: e.details?.attemptsLeft as number | undefined, disabled: e.code === "ACCOUNT_DISABLED" });
      } else setError({ message: "Something went wrong. Please try again." });
      setFocus("password");
    }
  });

  function finish(result: LoginResult, remember: boolean) {
    setSession(result, remember);
    setStep(null);
    toast.success(`Welcome back, ${result.user.name.split(" ")[0]}!`, { description: `Signed in as ${ROLES[result.user.role].label}${result.user.schoolName ? ` · ${result.user.schoolName}` : ""}` });
    const from = (location.state as { from?: string } | null)?.from;
    const home = PORTAL_HOME[portalForRole(result.user.role)];
    navigate(from && from.startsWith(home) ? from : home, { replace: true });
  }
  const cancelStep = () => {
    setStep(null);
    void services.auth.logout().catch(() => undefined);
  };

  const fillDemo = (acc: { role: Role; identifier: string; password: string }) => {
    setAudience(audienceFor(acc.role));
    if (ROLES[acc.role].portal === "admin") setStaffRole(acc.role);
    setValue("method", "email");
    setValue("email", acc.identifier, { shouldValidate: true });
    setValue("password", acc.password, { shouldValidate: true });
    setError(null);
    toast.info(`Demo ${ROLES[acc.role].label} filled in`, { description: "Press Sign in to continue." });
  };

  if (step?.kind === "school") {
    return <SchoolPickerStep schools={step.schools} onPicked={(r) => finish(r, step.remember)} onCancel={cancelStep} />;
  }
  if (step?.kind === "second-factor") {
    return <SecondFactorStep challenge={step.challenge} onDone={(r) => finish(r, step.remember)} onCancel={cancelStep} />;
  }

  return (
    <>
      <AuthHeader title="Welcome back 👋" description={`Sign in to ${PRODUCT_NAME} to continue.`} />

      <fieldset className="mb-6">
        <legend className="mb-2.5 text-sm font-medium">I am a…</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="I am a">
          {AUDIENCES.map((a, i) => (
            <button
              key={a.id}
              ref={(el) => { radios.current[i] = el; }}
              type="button"
              role="radio"
              aria-checked={audience === a.id}
              tabIndex={audience === a.id ? 0 : -1}
              onKeyDown={(e) => onRadioKey(e, i)}
              onClick={() => chooseAudience(a.id)}
              className={cn(
                "flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-center transition",
                audience === a.id ? "border-primary bg-primary/5 text-primary shadow-sm ring-1 ring-primary" : "hover:border-primary/40 hover:bg-accent/50",
              )}
            >
              <a.icon className="size-5" aria-hidden />
              <span className="text-xs font-semibold">{a.label}</span>
              <span className="hidden text-[10px] text-muted-foreground sm:block">{a.hint}</span>
            </button>
          ))}
        </div>
        {audience === "staff" && (
          <SelectField
            className="mt-3 animate-fade-in"
            label="Staff role"
            value={staffRole}
            onChange={(e) => setStaffRole(e.target.value as Role)}
            options={STAFF_ROLES.map((r) => ({ value: r.role, label: r.label }))}
            hint={ROLES[staffRole].description}
          />
        )}
      </fieldset>

      {error && (
        <AuthAlert icon={CircleAlert}>
          <p className="font-semibold">{error.disabled ? "Account deactivated" : error.actualRole ? "Wrong role selected" : "Sign-in failed"}</p>
          <p className="mt-0.5 text-destructive/90">{error.message}{error.attemptsLeft !== undefined && ` ${error.attemptsLeft} attempt${error.attemptsLeft === 1 ? "" : "s"} left before the account is locked.`}</p>
          {error.actualRole && (
            <button type="button" className="mt-2 font-semibold underline underline-offset-2" onClick={() => {
              setAudience(audienceFor(error.actualRole!));
              if (ROLES[error.actualRole!].portal === "admin") setStaffRole(error.actualRole!);
              setError(null);
            }}>
              Switch to {ROLES[error.actualRole].label}
            </button>
          )}
        </AuthAlert>
      )}

      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <Tabs value={method} onValueChange={(v) => setValue("method", v as FormValues["method"])}>
          <TabsList className="w-full">
            <TabsTrigger value="email" className="flex-1"><Mail /> Email</TabsTrigger>
            <TabsTrigger value="phone" className="flex-1"><Smartphone /> Mobile number</TabsTrigger>
          </TabsList>
        </Tabs>

        {method === "email" ? (
          <TextField label="Email address" type="email" autoComplete="username" placeholder="you@springdale.example" error={formState.errors.email?.message} required {...register("email")} />
        ) : (
          <Controller
            control={control}
            name="phone"
            render={({ field, fieldState }) => (
              <PhoneField value={field.value} onChange={field.onChange} onBlur={field.onBlur} required error={fieldState.error?.message ?? (fieldState.error as unknown as { number?: { message?: string } })?.number?.message} />
            )}
          />
        )}

        <PasswordField
          autoComplete="current-password"
          placeholder="Enter your password"
          required
          error={formState.errors.password?.message}
          labelAction={<Link to="/forgot-password" className="text-xs font-medium text-primary hover:underline">Forgot password?</Link>}
          {...register("password")}
        />

        <Controller
          control={control}
          name="remember"
          render={({ field }) => (
            <div className="flex items-center gap-2.5">
              <Checkbox id="remember" checked={field.value} onCheckedChange={(c) => field.onChange(c === true)} />
              <Label htmlFor="remember" className="font-normal text-muted-foreground">Keep me signed in for 7 days on this device</Label>
            </div>
          )}
        />

        <Button type="submit" variant="gradient" size="lg" className="w-full" loading={formState.isSubmitting}>
          {!formState.isSubmitting && <LogIn />} {formState.isSubmitting ? "Signing in…" : `Sign in as ${ROLES[role].label}`}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        New to the school? <a href="mailto:admissions@springdale.example" className="font-medium text-primary hover:underline">Contact admissions</a>
      </p>

      {USE_MOCK_API && (
        <div className="mt-6 rounded-xl border border-dashed border-warning/60 bg-warning/5">
          <button type="button" onClick={() => setDemoOpen((o) => !o)} aria-expanded={demoOpen} className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-semibold">
            <FlaskConical className="size-4 text-warning" aria-hidden />
            Development only: demo accounts
            <ChevronDown className={cn("ml-auto size-4 transition", demoOpen && "rotate-180")} />
          </button>
          {demoOpen && (
            <div className="border-t border-dashed border-warning/50 px-4 pb-4 pt-3 text-xs animate-fade-in">
              <p className="mb-3 text-muted-foreground">
                Sign-in is <strong className="text-foreground">simulated in the browser</strong> and is not secure. Every demo password is <code className="rounded bg-muted px-1 font-mono">Demo@1234</code>. Reset-password codes are <code className="rounded bg-muted px-1 font-mono">123456</code>. Five wrong passwords lock an account; <code className="font-mono">locked@springdale.example</code> starts locked and <code className="font-mono">inactive@springdale.example</code> is deactivated. Driver identity checks are simulated too (code <code className="rounded bg-muted px-1 font-mono">123456</code>).
              </p>
              <ul className="grid gap-1.5 sm:grid-cols-2">
                {services.auth.getDemoAccounts().map((a) => (
                  <li key={a.identifier}>
                    <button type="button" onClick={() => fillDemo(a)} className="w-full rounded-lg border bg-card px-2.5 py-2 text-left transition hover:border-primary/50 hover:bg-accent">
                      <span className="block font-semibold text-foreground">{ROLES[a.role].label}{a.identifier.startsWith("locked") && " (locked)"}{a.identifier.startsWith("inactive") && " (deactivated)"}</span>
                      <span className="block truncate text-muted-foreground">{a.identifier}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </>
  );
}
