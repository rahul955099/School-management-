import * as React from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, Navigate, useLocation, useNavigate } from "react-router";
import { toast } from "sonner";
import { ArrowLeft, CircleAlert, CircleCheckBig, KeyRound, Mail, MailCheck, ShieldCheck, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FormErrorSummary, PasswordField, PhoneField, TextField } from "@/components/forms";
import { email, passwordPair, phoneWithCountry } from "@/lib/validation";
import { cn } from "@/lib/utils";
import { services, ServiceError, USE_MOCK_API } from "@/services";
import { AuthAlert, AuthHeader } from "./auth-card";

const BackToLogin = () => (
  <Link to="/login" className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
    <ArrowLeft className="size-4" /> Back to sign in
  </Link>
);

// ---------------- Forgot password ----------------
const forgotSchema = z
  .object({ method: z.enum(["email", "phone"]), email: z.string(), phone: z.object({ countryCode: z.string(), number: z.string() }) })
  .superRefine((v, ctx) => {
    const r = v.method === "email" ? email.safeParse(v.email) : phoneWithCountry.safeParse(v.phone);
    if (!r.success) ctx.addIssue({ code: "custom", path: [v.method], message: r.error.issues[0]!.message });
  });

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const { register, handleSubmit, control, watch, setValue, formState } = useForm<z.infer<typeof forgotSchema>>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { method: "email", email: "", phone: { countryCode: "+91", number: "" } },
  });
  const method = watch("method");
  const onSubmit = handleSubmit(async (v) => {
    const identifier = v.method === "email" ? v.email.trim() : `${v.phone.countryCode}${v.phone.number}`;
    try {
      const res = await services.auth.requestPasswordReset(identifier);
      navigate("/verify-otp", { state: { identifier, ...res } });
    } catch (e) {
      toast.error("Couldn't send the code", { description: (e as Error).message });
    }
  });
  return (
    <>
      <AuthHeader icon={KeyRound} title="Forgot your password?" description="Enter the email or mobile number on your account. We'll send a 6-digit verification code." />
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <Tabs value={method} onValueChange={(v) => setValue("method", v as "email" | "phone")}>
          <TabsList className="w-full">
            <TabsTrigger value="email" className="flex-1"><Mail /> Email</TabsTrigger>
            <TabsTrigger value="phone" className="flex-1"><Smartphone /> Mobile</TabsTrigger>
          </TabsList>
        </Tabs>
        {method === "email" ? (
          <TextField label="Email address" type="email" autoComplete="email" required error={formState.errors.email?.message} {...register("email")} />
        ) : (
          <Controller control={control} name="phone" render={({ field, fieldState }) => <PhoneField value={field.value} onChange={field.onChange} onBlur={field.onBlur} required error={fieldState.error?.message} />} />
        )}
        <Button type="submit" size="lg" variant="gradient" className="w-full" loading={formState.isSubmitting}>Send verification code</Button>
      </form>
      <p className="mt-4 text-xs text-muted-foreground">For your security we show the same message whether or not an account exists.</p>
      <BackToLogin />
    </>
  );
}

// ---------------- OTP ----------------
function OtpInput({ value, onChange, invalid, disabled }: { value: string; onChange: (v: string) => void; invalid?: boolean; disabled?: boolean }) {
  const refs = React.useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? "");
  const set = (i: number, d: string) => {
    const arr = [...digits];
    arr[i] = d;
    onChange(arr.join("").slice(0, 6));
  };
  return (
    <div className="flex justify-between gap-2" role="group" aria-label="6-digit verification code">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => { refs.current[i] = el; }}
          value={d}
          disabled={disabled}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          maxLength={1}
          aria-label={`Digit ${i + 1}`}
          aria-invalid={invalid}
          className={cn("size-12 rounded-xl border bg-card text-center font-display text-xl font-semibold shadow-xs outline-none transition focus:border-ring focus:ring-3 focus:ring-ring/20 sm:size-14", invalid && "border-destructive")}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, "");
            if (!v) return set(i, "");
            set(i, v[v.length - 1]!);
            refs.current[i + 1]?.focus();
          }}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && !digits[i]) refs.current[i - 1]?.focus();
            if (e.key === "ArrowLeft") refs.current[i - 1]?.focus();
            if (e.key === "ArrowRight") refs.current[i + 1]?.focus();
          }}
          onPaste={(e) => {
            e.preventDefault();
            const p = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
            onChange(p);
            refs.current[Math.min(p.length, 5)]?.focus();
          }}
        />
      ))}
    </div>
  );
}

export function VerifyOtpPage() {
  const navigate = useNavigate();
  const state = useLocation().state as { identifier: string; maskedDestination: string; channel: string; resendAfterSecs: number } | null;
  const [otp, setOtp] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [cooldown, setCooldown] = React.useState(state?.resendAfterSecs ?? 30);
  React.useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);
  if (!state) return <Navigate to="/forgot-password" replace />;

  const verify = async (code = otp) => {
    if (!/^\d{6}$/.test(code)) return setError("Enter all 6 digits of the code.");
    setBusy(true);
    setError(null);
    try {
      const { resetToken } = await services.auth.verifyOtp(state.identifier, code);
      navigate("/reset-password", { replace: true, state: { resetToken } });
    } catch (e) {
      setError(e instanceof ServiceError ? e.message : "Verification failed. Try again.");
      setOtp("");
    } finally {
      setBusy(false);
    }
  };
  const resend = async () => {
    await services.auth.requestPasswordReset(state.identifier);
    setCooldown(30);
    setOtp("");
    toast.success("A new code has been sent", { description: `Check your ${state.channel === "SMS" ? "messages" : "inbox"}.` });
  };

  return (
    <>
      <AuthHeader icon={MailCheck} title={state.channel === "SMS" ? "Check your messages" : "Check your inbox"} description={<>We sent a 6-digit code by {state.channel} to <strong className="text-foreground">{state.maskedDestination}</strong>. It expires in 10 minutes.</>} />
      {error && <AuthAlert icon={CircleAlert}>{error}</AuthAlert>}
      <form onSubmit={(e) => { e.preventDefault(); verify(); }} className="space-y-5">
        <OtpInput value={otp} onChange={(v) => { setOtp(v); setError(null); if (v.length === 6) verify(v); }} invalid={!!error} disabled={busy} />
        {USE_MOCK_API && <p className="text-center text-xs text-muted-foreground">Development build: use code <code className="rounded bg-muted px-1 font-mono">123456</code></p>}
        <Button type="submit" size="lg" variant="gradient" className="w-full" loading={busy}>Verify code</Button>
      </form>
      <p className="mt-5 text-center text-sm text-muted-foreground">
        Didn't get it?{" "}
        {cooldown > 0 ? <span>Resend in <span className="tabular-nums">0:{String(cooldown).padStart(2, "0")}</span></span> : <button type="button" onClick={resend} className="font-medium text-primary hover:underline">Resend code</button>}
      </p>
      <BackToLogin />
    </>
  );
}

// ---------------- Reset / create password ----------------
function NewPasswordForm({ onSubmit, submitLabel, withCurrent }: { onSubmit: (v: { current?: string; password: string }) => Promise<void>; submitLabel: string; withCurrent?: boolean }) {
  const schema = withCurrent ? passwordPair.and(z.object({ current: z.string().min(1, "Enter the temporary password you received") })) : passwordPair;
  const { register, handleSubmit, watch, formState, setError } = useForm<{ password: string; confirmPassword: string; current?: string }>({
    resolver: zodResolver(schema as never) as never,
    defaultValues: { password: "", confirmPassword: "", current: "" },
    mode: "onTouched",
  });
  const pw = watch("password");
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={handleSubmit(async (v) => {
        try {
          await onSubmit({ current: v.current, password: v.password });
        } catch (e) {
          setError(withCurrent ? "current" : "password", { message: (e as Error).message });
        }
      })}
    >
      {formState.submitCount > 0 && <FormErrorSummary errors={formState.errors} labels={{ current: "Temporary password", password: "New password", confirmPassword: "Confirm password" }} />}
      {withCurrent && <PasswordField label="Temporary password" autoComplete="current-password" required error={formState.errors.current?.message} {...register("current")} />}
      <PasswordField label="New password" autoComplete="new-password" required showStrength strengthValue={pw} error={formState.errors.password?.message} {...register("password")} />
      <PasswordField label="Confirm new password" autoComplete="new-password" required error={formState.errors.confirmPassword?.message} {...register("confirmPassword")} />
      <Button type="submit" size="lg" variant="gradient" className="w-full" loading={formState.isSubmitting}>{submitLabel}</Button>
    </form>
  );
}

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const state = useLocation().state as { resetToken?: string } | null;
  if (!state?.resetToken) return <Navigate to="/forgot-password" replace />;
  return (
    <>
      <AuthHeader icon={ShieldCheck} title="Set a new password" description="Choose a strong password you haven't used before on this account." />
      <NewPasswordForm
        submitLabel="Reset password"
        onSubmit={async ({ password }) => {
          await services.auth.resetPassword(state.resetToken!, password);
          navigate("/password-changed", { replace: true });
        }}
      />
      <BackToLogin />
    </>
  );
}

export function CreatePasswordPage() {
  const navigate = useNavigate();
  return (
    <>
      <AuthHeader icon={KeyRound} title="Create your password" description="Your account was set up with a temporary password. Create your own password to activate it." />
      {USE_MOCK_API && <AuthAlert icon={ShieldCheck} tone="info">Development build: the temporary password is <code className="font-mono">Demo@1234</code>.</AuthAlert>}
      <NewPasswordForm
        withCurrent
        submitLabel="Create password & continue"
        onSubmit={async ({ current, password }) => {
          await services.auth.changePassword(current ?? "", password);
          navigate("/password-changed", { replace: true });
        }}
      />
      <BackToLogin />
    </>
  );
}

export function PasswordChangedPage() {
  const navigate = useNavigate();
  const [n, setN] = React.useState(10);
  React.useEffect(() => {
    if (n <= 0) { navigate("/login", { replace: true }); return; }
    const t = setTimeout(() => setN((x) => x - 1), 1000);
    return () => clearTimeout(t);
  }, [n, navigate]);
  return (
    <div className="text-center">
      <span className="mx-auto mb-6 flex size-20 items-center justify-center rounded-full bg-success/12 text-success animate-slide-up">
        <CircleCheckBig className="size-10" aria-hidden />
      </span>
      <h1 className="font-display text-2xl font-bold">Password updated</h1>
      <p className="mt-2 text-sm text-muted-foreground">Your password was changed successfully. For your security, you've been signed out of other devices.</p>
      <Button asChild size="lg" variant="gradient" className="mt-7 w-full"><Link to="/login" replace>Sign in now</Link></Button>
      <p className="mt-3 text-xs text-muted-foreground" aria-live="polite">Redirecting to sign in in {n}s…</p>
    </div>
  );
}
