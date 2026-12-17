import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Camera, CheckCircle2, KeyRound, Loader2, RotateCcw, ScanFace, ShieldCheck, UserCheck, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/misc";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { KeyValue } from "@/components/common/misc";
import { PageSkeleton, QueryBoundary } from "@/components/common/states";
import { TextAreaField, TextField } from "@/components/forms";
import { services, ServiceError, USE_MOCK_API } from "@/services";
import { formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DriverVerification } from "@/types";
import { DRIVER_KEY, useDriverProfile } from "./hooks";
import { SimulatedNotice } from "./shared";

const errMsg = (e: unknown) => (e instanceof ServiceError ? e.message : "Something went wrong. Try again.");

export default function VerificationPage() {
  const qc = useQueryClient();
  const profile = useDriverProfile();
  const query = useQuery({
    queryKey: [...DRIVER_KEY, "verification"],
    queryFn: () => services.driver.getVerification(),
    // Poll while a Transport Manager decision is pending.
    refetchInterval: (q) => (q.state.data?.status === "Awaiting approval" ? 2000 : false),
  });
  const update = (v: DriverVerification) => {
    qc.setQueryData([...DRIVER_KEY, "verification"], v);
    qc.invalidateQueries({ queryKey: [...DRIVER_KEY, "dashboard"] });
  };
  return (
    <div className="space-y-5">
      <PageHeader title="Face verification" description="Confirm your identity before starting a trip." />
      <SimulatedNotice>
        <strong className="font-semibold">Simulated service.</strong> No real face recognition happens in this build: the camera is not opened and no photo, video or face template is captured, sent or stored.
      </SimulatedNotice>
      <QueryBoundary query={query} skeleton={<PageSkeleton variant="cards" />}>
        {(v) => (
          <div className="grid gap-5 lg:grid-cols-5">
            <div className="space-y-5 lg:col-span-3">
              <Card>
                <CardHeaderRow title="Identity" action={<StatusBadge status={v.status} />} />
                <CardContent className="space-y-4">
                  {profile.data && (
                    <KeyValue items={[
                      { label: "Name", value: profile.data.driver.name },
                      { label: "Employee ID", value: profile.data.employeeId },
                      { label: "Bus", value: profile.data.vehicle.regNo },
                      { label: "Route", value: `${profile.data.route.code} · ${profile.data.route.name}` },
                    ]} />
                  )}
                  {v.status === "Verified" && (
                    <p className="flex items-center gap-2 rounded-lg border border-success/40 bg-success/5 p-3 text-sm" role="status">
                      <CheckCircle2 className="size-5 shrink-0 text-success" aria-hidden />
                      Verified{v.method && ` by ${v.method}`}{v.verifiedAt && ` at ${formatTime(v.verifiedAt)}`}. You can start today's trip.
                    </p>
                  )}
                  {v.message && v.status !== "Verified" && <p className="text-sm text-muted-foreground" role="status">{v.message}</p>}
                </CardContent>
              </Card>
              {v.status !== "Verified" && <FaceCheck v={v} onDone={update} />}
            </div>
            <div className="space-y-5 lg:col-span-2">
              {v.status !== "Verified" && <OtpAlternative onDone={update} />}
              {v.status !== "Verified" && <ManagerApproval v={v} onDone={update} />}
            </div>
          </div>
        )}
      </QueryBoundary>
    </div>
  );
}

function FaceCheck({ v, onDone }: { v: DriverVerification; onDone: (v: DriverVerification) => void }) {
  const [simulateFailure, setSimulateFailure] = React.useState(false);
  const face = useMutation({ mutationFn: () => services.driver.startFaceVerification({ simulateFailure }), onSuccess: onDone, onError: (e) => toast.error(errMsg(e)) });
  const failed = v.status === "Failed" && !face.isPending;
  return (
    <Card>
      <CardHeaderRow title={<span className="flex items-center gap-2"><ScanFace className="size-5 text-primary" aria-hidden /> Face check</span>} description={`Attempts today: ${v.attemptsToday}`} />
      <CardContent className="space-y-4">
        <div className="rounded-lg bg-muted/60 p-3 text-sm">
          <p className="flex items-center gap-2 font-medium"><Camera className="size-4" aria-hidden /> About camera access</p>
          <p className="mt-1 text-muted-foreground">
            When face verification goes live, your browser will ask for camera permission. The image will be used only to confirm you are the assigned driver and will not be kept. In this build the camera is never requested.
          </p>
        </div>
        <div
          className={cn(
            "flex aspect-[4/3] max-h-72 w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed text-center text-sm",
            face.isPending ? "border-primary bg-primary/5" : failed ? "border-destructive/60 bg-destructive/5" : "border-border bg-muted/30",
          )}
          role="img"
          aria-label="Camera preview placeholder. The camera is not used in this build."
        >
          {face.isPending ? (
            <><Loader2 className="size-10 animate-spin text-primary" aria-hidden /><span className="font-medium">Checking… (simulated)</span></>
          ) : failed ? (
            <><XCircle className="size-10 text-destructive" aria-hidden /><span className="font-medium text-destructive">Not matched</span></>
          ) : (
            <><ScanFace className="size-12 text-muted-foreground" aria-hidden /><span className="text-muted-foreground">Camera preview placeholder</span></>
          )}
        </div>
        <p className="sr-only" aria-live="assertive">{face.isPending ? "Verifying, please wait." : failed ? "Verification failed." : ""}</p>
        {USE_MOCK_API && (
          <div className="flex items-center gap-2.5">
            <Checkbox id="sim-fail" checked={simulateFailure} onCheckedChange={(c) => setSimulateFailure(c === true)} />
            <Label htmlFor="sim-fail" className="font-normal text-muted-foreground">Development: simulate a failed match</Label>
          </div>
        )}
        <Button size="lg" className="h-14 w-full text-base" loading={face.isPending} onClick={() => face.mutate()}>
          {!face.isPending && (failed ? <RotateCcw /> : <ScanFace />)} {face.isPending ? "Verifying…" : failed ? "Try again" : "Start face verification"}
        </Button>
      </CardContent>
    </Card>
  );
}

function OtpAlternative({ onDone }: { onDone: (v: DriverVerification) => void }) {
  const [sent, setSent] = React.useState<{ maskedDestination: string } | null>(null);
  const [code, setCode] = React.useState("");
  const [err, setErr] = React.useState<string>();
  const request = useMutation({ mutationFn: () => services.driver.requestVerificationOtp(), onSuccess: (r) => { setSent(r); toast.success(`Code sent to ${r.maskedDestination}`, { description: USE_MOCK_API ? "Simulated: no SMS is sent. Use 123456." : undefined }); }, onError: (e) => toast.error(errMsg(e)) });
  const verify = useMutation({ mutationFn: () => services.driver.verifyVerificationOtp(code), onSuccess: onDone, onError: (e) => setErr(errMsg(e)) });
  return (
    <Card>
      <CardHeaderRow title={<span className="flex items-center gap-2"><KeyRound className="size-5 text-primary" aria-hidden /> Use a one-time code</span>} description="If the face check doesn't work, verify with a code sent to your registered mobile." />
      <CardContent className="space-y-3">
        {!sent ? (
          <Button variant="outline" size="lg" className="h-12 w-full" loading={request.isPending} onClick={() => request.mutate()}>Send code</Button>
        ) : (
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (!/^\d{6}$/.test(code)) return setErr("Enter the 6-digit code"); verify.mutate(); }} noValidate>
            <TextField label={`Code sent to ${sent.maskedDestination}`} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => { setCode(e.target.value.replace(/\D/g, "")); setErr(undefined); }} error={err} />
            <div className="flex gap-2">
              <Button type="submit" size="lg" className="h-12 flex-1" loading={verify.isPending}>Verify code</Button>
              <Button type="button" variant="ghost" size="lg" className="h-12" disabled={request.isPending} onClick={() => request.mutate()}>Resend</Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

function ManagerApproval({ v, onDone }: { v: DriverVerification; onDone: (v: DriverVerification) => void }) {
  const [reason, setReason] = React.useState("");
  const [err, setErr] = React.useState<string>();
  const ask = useMutation({ mutationFn: () => services.driver.requestManagerApproval(reason), onSuccess: onDone, onError: (e) => setErr(errMsg(e)) });
  const waiting = v.status === "Awaiting approval";
  return (
    <Card>
      <CardHeaderRow title={<span className="flex items-center gap-2"><UserCheck className="size-5 text-primary" aria-hidden /> Transport Manager approval</span>} description="Ask the Transport Manager to confirm your identity." />
      <CardContent className="space-y-3">
        {waiting ? (
          <p className="flex items-center gap-2 rounded-lg border border-warning/50 bg-warning/10 p-3 text-sm" role="status">
            <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden /> Waiting for the Transport Manager… requested at {v.approvalRequestedAt && formatTime(v.approvalRequestedAt)}.
          </p>
        ) : (
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (reason.trim().length < 5) return setErr("Tell the manager why (at least 5 characters)"); ask.mutate(); }} noValidate>
            <TextAreaField label="Reason" rows={2} maxLength={200} value={reason} onChange={(e) => { setReason(e.target.value); setErr(undefined); }} error={err} placeholder="e.g. Face check failing in low light" />
            <Button type="submit" variant="outline" size="lg" className="h-12 w-full" loading={ask.isPending}><ShieldCheck /> Request approval</Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
