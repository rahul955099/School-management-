import * as React from "react";
import { ArrowLeft, Building2, CircleAlert, KeyRound, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/forms";
import { cn } from "@/lib/utils";
import { services, ServiceError, type LoginResult, type SchoolChoice, type SecondFactorChallenge } from "@/services";
import { AuthAlert, AuthHeader } from "./auth-card";

const messageOf = (e: unknown) => (e instanceof ServiceError ? e.message : "Something went wrong. Please try again.");

/**
 * Phase 3 school picker: shown when the account can use more than one school with the chosen
 * role. The choice is only a request: the server re-checks the membership and rotates the session.
 */
export function SchoolPickerStep({ schools, onPicked, onCancel }: { schools: SchoolChoice[]; onPicked: (r: LoginResult) => void; onCancel: () => void }) {
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const pick = async (id: string) => {
    setBusy(id);
    setError(null);
    try {
      onPicked(await services.auth.selectSchool(id));
    } catch (e) {
      setError(messageOf(e));
      setBusy(null);
    }
  };
  return (
    <>
      <AuthHeader icon={Building2} title="Choose a school" description="Your account is linked to more than one school. Which one do you want to open?" />
      {error && (
        <AuthAlert icon={CircleAlert}>
          <p>{error}</p>
        </AuthAlert>
      )}
      <ul className="space-y-2" aria-label="Your schools">
        {schools.map((s) => (
          <li key={s.id}>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => pick(s.id)}
              className={cn("flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left transition hover:border-primary/50 hover:bg-accent disabled:opacity-60", busy === s.id && "border-primary ring-1 ring-primary")}
            >
              <Building2 className="size-5 text-primary" aria-hidden />
              <span className="font-semibold">{s.name}</span>
              {busy === s.id && <span className="ml-auto text-xs text-muted-foreground">Opening…</span>}
            </button>
          </li>
        ))}
      </ul>
      <Button type="button" variant="ghost" className="mt-6 w-full" onClick={onCancel}>
        <ArrowLeft /> Use a different account
      </Button>
    </>
  );
}

/**
 * Phase 3 Platform team second factor (mandatory). First sign-in enrols an authenticator app and
 * shows 10 one-time recovery codes once; later sign-ins ask for a code or one recovery code.
 */
export function SecondFactorStep({ challenge, onDone, onCancel }: { challenge: SecondFactorChallenge; onDone: (r: LoginResult) => void; onCancel: () => void }) {
  const [code, setCode] = React.useState("");
  const [useRecovery, setUseRecovery] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState<{ result: LoginResult; codes: string[] } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (challenge.step === "enroll") {
        const r = await services.auth.completeTotpEnrollment(code.trim());
        setSaved({ result: r, codes: r.recoveryCodes });
      } else {
        onDone(await services.auth.verifySecondFactor(useRecovery ? { recoveryCode: code.trim() } : { code: code.trim() }));
      }
    } catch (err) {
      setError(messageOf(err));
      setCode("");
    } finally {
      setBusy(false);
    }
  };

  if (saved) {
    return (
      <>
        <AuthHeader icon={KeyRound} tone="warning" title="Save your recovery codes" description="Each code signs you in once if you lose your authenticator. They are shown only now." />
        <ol className="grid grid-cols-2 gap-2 rounded-xl border bg-muted/40 p-4 font-mono text-sm" aria-label="Recovery codes">
          {saved.codes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ol>
        <Button type="button" variant="gradient" size="lg" className="mt-6 w-full" onClick={() => onDone(saved.result)}>
          I have saved these codes
        </Button>
      </>
    );
  }

  const enrolling = challenge.step === "enroll";
  return (
    <>
      <AuthHeader
        icon={ShieldCheck}
        title={enrolling ? "Set up two-factor sign-in" : "Two-factor sign-in"}
        description={enrolling ? "Platform accounts must use an authenticator app. Add this account to your app, then enter the 6-digit code it shows." : useRecovery ? "Enter one of your recovery codes." : "Enter the 6-digit code from your authenticator app."}
      />
      {enrolling && (
        <div className="mb-5 space-y-2 rounded-xl border bg-muted/40 p-4 text-sm">
          <p className="font-medium">Setup key (enter it in your app, or open the link on this device)</p>
          <code className="block break-all font-mono text-xs" data-testid="totp-secret">{challenge.secret}</code>
          <a href={challenge.otpauthUrl} className="text-xs font-medium text-primary hover:underline">Open in authenticator app</a>
        </div>
      )}
      {error && (
        <AuthAlert icon={CircleAlert}>
          <p>{error}</p>
        </AuthAlert>
      )}
      <form onSubmit={submit} noValidate className="space-y-4">
        <TextField
          label={useRecovery ? "Recovery code" : "Authentication code"}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          autoComplete="one-time-code"
          inputMode={useRecovery ? "text" : "numeric"}
          placeholder={useRecovery ? "ABCDE-FGHIJ" : "123456"}
          required
        />
        <Button type="submit" variant="gradient" size="lg" className="w-full" loading={busy} disabled={!(useRecovery ? code.trim().length >= 10 : /^\d{6}$/.test(code.trim()))}>
          {enrolling ? "Confirm and continue" : "Verify"}
        </Button>
      </form>
      {!enrolling && (
        <button type="button" className="mt-4 text-sm font-medium text-primary hover:underline" onClick={() => { setUseRecovery((v) => !v); setCode(""); setError(null); }}>
          {useRecovery ? "Use an authenticator code instead" : "Lost your device? Use a recovery code"}
        </button>
      )}
      <Button type="button" variant="ghost" className="mt-4 w-full" onClick={onCancel}>
        <ArrowLeft /> Back to sign in
      </Button>
    </>
  );
}
