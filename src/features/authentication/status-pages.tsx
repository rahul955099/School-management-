import * as React from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router";
import { Clock4, Compass, KeyRound, LockKeyhole, LogOut, Mail, ShieldX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/misc";
import { ROLES, PORTAL_HOME, portalForRole } from "@/constants/roles";
import { useAuthStore } from "@/store/auth-store";
import { useLogout } from "@/components/navigation/topbar";
import { Logo } from "@/components/navigation/logo";
import { AuthHeader } from "./auth-card";

export function AccountLockedPage() {
  return (
    <>
      <AuthHeader icon={LockKeyhole} tone="destructive" title="Account temporarily locked" description="We locked this account after several unsuccessful sign-in attempts to protect it from unauthorised access." />
      <div className="space-y-3 rounded-xl border bg-muted/30 p-4 text-sm">
        <p className="font-semibold">To regain access you can:</p>
        <ul className="space-y-2 text-muted-foreground">
          <li className="flex gap-2"><KeyRound className="mt-0.5 size-4 shrink-0 text-primary" /> Reset your password, which unlocks the account immediately.</li>
          <li className="flex gap-2"><Clock4 className="mt-0.5 size-4 shrink-0 text-primary" /> Wait 30 minutes and try again.</li>
          <li className="flex gap-2"><Mail className="mt-0.5 size-4 shrink-0 text-primary" /> Contact the school office if you didn't make these attempts.</li>
        </ul>
      </div>
      <div className="mt-6 grid gap-2 sm:grid-cols-2">
        <Button asChild variant="gradient" size="lg"><Link to="/forgot-password">Reset password</Link></Button>
        <Button asChild variant="outline" size="lg"><a href="mailto:support@sms.example?subject=Account%20locked">Contact support</a></Button>
      </div>
      <Link to="/login" className="mt-6 block text-center text-sm text-muted-foreground hover:text-foreground">Back to sign in</Link>
    </>
  );
}

export function SessionExpiredPage() {
  const status = useAuthStore((s) => s.status);
  const from = (useLocation().state as { from?: string } | null)?.from;
  return (
    <>
      <AuthHeader icon={Clock4} tone="warning" title="Your session has expired" description="For your security, you were signed out after a period of inactivity or when your session ended. Sign in again to continue where you left off." />
      <Button asChild variant="gradient" size="lg" className="w-full"><Link to="/login" state={{ from }}>Sign in again</Link></Button>
      {status !== "expired" && <p className="mt-4 text-center text-xs text-muted-foreground">No active session found on this device.</p>}
    </>
  );
}

/** Standalone page (used outside the auth layout) for 403s. */
export function UnauthorizedPage() {
  const session = useAuthStore((s) => s.session);
  const state = useLocation().state as { from?: string; home?: string } | null;
  const home = session ? PORTAL_HOME[portalForRole(session.user.role)] : "/login";
  return (
    <StatusShell>
      <span className="mx-auto mb-6 flex size-20 items-center justify-center rounded-3xl bg-destructive/10 text-destructive"><ShieldX className="size-10" /></span>
      <p className="font-mono text-sm font-semibold text-destructive">403 · Access denied</p>
      <h1 className="mt-2 font-display text-3xl font-bold">You don't have access to this page</h1>
      <p className="mx-auto mt-3 max-w-md text-muted-foreground">
        {session ? <>You're signed in as <strong className="text-foreground">{ROLES[session.user.role].label}</strong>, which can't open {state?.from ? <code className="rounded bg-muted px-1 text-xs">{state.from}</code> : "this page"}. If you think this is a mistake, ask your school administrator to review your permissions.</> : "Please sign in with an account that has access."}
      </p>
      <div className="mt-8 flex flex-col justify-center gap-2 sm:flex-row">
        <Button asChild variant="gradient" size="lg"><Link to={home}>{session ? "Go to my dashboard" : "Sign in"}</Link></Button>
        {session && <Button asChild variant="outline" size="lg"><Link to="/logout">Sign in as someone else</Link></Button>}
      </div>
    </StatusShell>
  );
}

export function LogoutPage() {
  const session = useAuthStore((s) => s.session);
  const logout = useLogout();
  const navigate = useNavigate();
  const [busy, setBusy] = React.useState(false);
  if (!session) return <Navigate to="/login" replace />;
  return (
    <StatusShell>
      <div className="mx-auto max-w-md rounded-2xl border bg-card p-8 text-left shadow-lg">
        <div className="flex items-center gap-3">
          <Avatar name={session.user.name} size="lg" />
          <div>
            <p className="font-semibold">{session.user.name}</p>
            <p className="text-sm text-muted-foreground">{ROLES[session.user.role].label} · {session.user.email}</p>
          </div>
        </div>
        <h1 className="mt-6 font-display text-xl font-bold">Sign out of School Management System?</h1>
        <p className="mt-2 text-sm text-muted-foreground">You'll be signed out on this device. Any unsaved changes will be lost.</p>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={() => navigate(-1)} disabled={busy}>Cancel</Button>
          <Button loading={busy} onClick={async () => { setBusy(true); await logout(); }}><LogOut /> Sign out</Button>
        </div>
      </div>
    </StatusShell>
  );
}

export function NotFoundPage() {
  const session = useAuthStore((s) => s.session);
  return (
    <StatusShell>
      <span className="mx-auto mb-6 flex size-20 items-center justify-center rounded-3xl bg-primary/10 text-primary"><Compass className="size-10" /></span>
      <p className="font-mono text-sm font-semibold text-primary">404 · Page not found</p>
      <h1 className="mt-2 font-display text-3xl font-bold">We couldn't find that page</h1>
      <p className="mx-auto mt-3 max-w-md text-muted-foreground">The link may be broken or the page may have moved.</p>
      <Button asChild variant="gradient" size="lg" className="mt-8">
        <Link to={session ? PORTAL_HOME[portalForRole(session.user.role)] : "/login"}>{session ? "Back to dashboard" : "Go to sign in"}</Link>
      </Button>
    </StatusShell>
  );
}

function StatusShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="brand-gradient-soft flex min-h-dvh flex-col">
      <div className="p-6"><Logo /></div>
      <div className="flex flex-1 items-center justify-center px-4 pb-16 text-center animate-slide-up">
        <div className="w-full max-w-xl">{children}</div>
      </div>
    </div>
  );
}
