import * as React from "react";
import { Info, Laptop, ShieldCheck, ShieldQuestion, Smartphone, Tablet } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useAuthStore } from "@/store/auth-store";
import { formatDate } from "@/lib/format";
import { describeDevice } from "./session-info";

const KIND_ICON = { mobile: Smartphone, tablet: Tablet, desktop: Laptop } as const;

/**
 * Student version of Settings → Security. Shows only what is real: the password form passed in
 * (the same one every role uses) and this device's session. Two-step verification through a
 * parent or guardian is not offered yet, because the server has no student or guardian records to
 * send a code to; the card says so instead of showing a switch that does nothing.
 */
export function StudentSecurityTab({ passwordCard }: { passwordCard: React.ReactNode }) {
  const expiresAt = useAuthStore((s) => s.session?.expiresAt);
  const device = React.useMemo(() => describeDevice(typeof navigator === "undefined" ? "" : navigator.userAgent), []);
  const DeviceIcon = KIND_ICON[device.kind];
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {passwordCard}
      <div className="space-y-6">
        <Card>
          <CardHeaderRow title="Two-step verification" description="An extra code, sent to your father's registered phone or email, when you sign in." action={<Badge variant="muted">Not available yet</Badge>} />
          <CardContent className="space-y-3">
            <p className="flex items-start gap-2 text-sm text-muted-foreground">
              <ShieldQuestion className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>Your school hasn't turned this on yet, so there is nothing to switch on here. When it is ready, codes will go to your father's registered phone or email from the school's records, shown partly hidden (for example +91 98•••••210).</span>
            </p>
            <p className="flex items-start gap-2 rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
              <span>Your account is protected by your password. If you think someone else knows it, change it here. Changing it signs you out on your other devices.</span>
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
              <span>Other signed-in devices can't be listed here yet. To sign out everywhere else, change your password.</span>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
