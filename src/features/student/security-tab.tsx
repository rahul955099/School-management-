import * as React from "react";
import { Info, KeyRound, Laptop, ShieldQuestion, Smartphone, Tablet, UserRound } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useAuthStore } from "@/store/auth-store";
import { ROLES } from "@/constants/roles";
import { formatDate, formatPhone } from "@/lib/format";
import { describeDevice } from "./session-info";

const KIND_ICON = { mobile: Smartphone, tablet: Tablet, desktop: Laptop } as const;

/**
 * Student version of Settings → Security, view only. Shows account information and this device's
 * session; there is no password form, switch or sign-out button (Student Settings are read-only).
 * Two-step verification through the father's contact is not offered yet: the server has no student
 * or guardian records to send a code to, so the card says so instead of showing a switch.
 */
export function StudentSecurityTab() {
  const session = useAuthStore((s) => s.session);
  const user = session?.user;
  const expiresAt = session?.expiresAt;
  const device = React.useMemo(() => describeDevice(typeof navigator === "undefined" ? "" : navigator.userAgent), []);
  const DeviceIcon = KIND_ICON[device.kind];
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeaderRow title={<span className="flex items-center gap-2"><UserRound className="size-4 text-primary" aria-hidden /> Account</span>} description="How you sign in." />
        <CardContent className="space-y-4">
          <dl className="grid gap-4 sm:grid-cols-2">
            <div><dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Sign-in email</dt><dd className="mt-1 break-words text-sm font-medium">{user?.email || "Not recorded"}</dd></div>
            <div><dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Registered phone</dt><dd className="mt-1 text-sm font-medium">{user?.phone ? formatPhone(user.phone) : "Not recorded"}</dd></div>
            <div><dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Role</dt><dd className="mt-1 text-sm font-medium">{user ? ROLES[user.role].label : ""}</dd></div>
            <div><dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">School</dt><dd className="mt-1 text-sm font-medium">{user?.schoolName || "Not recorded"}</dd></div>
          </dl>
          <p className="flex items-start gap-2 rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
            <KeyRound className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>Your password can't be changed from Settings. If you forget it, use “Forgot password?” on the sign-in page. If you think someone else knows it, tell the school office.</span>
          </p>
        </CardContent>
      </Card>
      <div className="space-y-6">
        <Card>
          <CardHeaderRow title="Two-step verification" description="An extra code, sent to your father's registered phone or email, when you sign in." action={<Badge variant="muted">Not available yet</Badge>} />
          <CardContent className="space-y-3">
            <p className="flex items-start gap-2 text-sm text-muted-foreground">
              <ShieldQuestion className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>Your school hasn't turned this on yet, so there is nothing to switch on here. When it is ready, codes will go to your father's registered phone or email from the school's records, shown partly hidden (for example +91 98•••••210).</span>
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeaderRow title="Active sessions" description="Where your account is signed in." />
          <CardContent className="space-y-4">
            <div className="flex items-center gap-3 rounded-xl border bg-primary/5 p-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><DeviceIcon className="size-5" aria-hidden /></span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{device.browser} on {device.os}</p>
                <p className="text-xs text-muted-foreground">
                  Active now{expiresAt ? ` · session ends ${formatDate(expiresAt, "dd MMM, h:mm a")}` : ""}
                </p>
              </div>
              <Badge variant="success">This device</Badge>
            </div>
            <p className="flex items-start gap-2 text-xs text-muted-foreground">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>Other signed-in devices can't be listed here yet. If you think your account is signed in somewhere it shouldn't be, tell the school office.</span>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
