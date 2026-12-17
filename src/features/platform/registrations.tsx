import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, CircleHelp, FileCheck2, FileWarning, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { StatCard } from "@/components/common/stat-card";
import { KeyValue } from "@/components/common/misc";
import { ErrorState } from "@/components/common/states";
import { TextAreaField } from "@/components/forms";
import { DataTable, type Column } from "@/components/data-display/data-table";
import { services, ServiceError, type RegistrationDecision } from "@/services";
import { formatDate, formatNumber, formatPhone } from "@/lib/format";
import type { SchoolRegistration } from "@/types";
import { MockServiceNotice } from "./shared";
import { PLAN_NAME } from "./helpers";

export default function RegistrationsPage() {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ["platform", "registrations"], queryFn: () => services.platform.listRegistrations() });
  const [open, setOpen] = React.useState<SchoolRegistration | null>(null);
  const [note, setNote] = React.useState("");
  const [noteError, setNoteError] = React.useState<string>();
  const review = useMutation({
    mutationFn: (v: { id: string; decision: RegistrationDecision; note: string }) => services.platform.reviewRegistration(v.id, v.decision, v.note),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["platform"] });
      toast.success(`${r.schoolName}: ${r.status}`, { description: r.status === "Approved" ? "A trial workspace was created in the sample data. No invitation email was sent (mock)." : "Recorded in the audit log (mock)." });
      setOpen(null);
    },
    onError: (e) => toast.error(e instanceof ServiceError ? e.message : "Could not save the review."),
  });
  const decide = (decision: RegistrationDecision) => {
    if (!open) return;
    if (decision !== "Approved" && note.trim().length < 5) return setNoteError("Add a note for the applicant (at least 5 characters).");
    review.mutate({ id: open.id, decision, note });
  };
  const rows = query.data ?? [];
  const count = (s: SchoolRegistration["status"]) => rows.filter((r) => r.status === s).length;

  const columns: Column<SchoolRegistration>[] = [
    { id: "school", header: "School", sortValue: (r) => r.schoolName, cell: (r) => <span className="font-medium">{r.schoolName}<span className="block text-xs font-normal text-muted-foreground">{r.applicationNo} · {r.city}, {r.state}</span></span> },
    { id: "plan", header: "Requested plan", cell: (r) => PLAN_NAME[r.requestedPlan], hideBelow: "md" },
    { id: "size", header: "Est. students", cell: (r) => formatNumber(r.studentsEstimate), sortValue: (r) => r.studentsEstimate, hideBelow: "lg", className: "tabular-nums" },
    { id: "submitted", header: "Submitted", cell: (r) => formatDate(r.submittedOn, "dd MMM yy"), sortValue: (r) => r.submittedOn, hideBelow: "sm" },
    { id: "status", header: "Status", cell: (r) => <StatusBadge status={r.status} />, sortValue: (r) => r.status },
  ];

  return (
    <div className="space-y-5">
      <PageHeader title="School registration overview" description="Applications from schools that want a workspace. Review documents, then approve, reject or ask for more information." />
      <MockServiceNotice />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Pending review" value={count("Pending review")} icon={FileWarning} tone="amber" />
        <StatCard label="Needs information" value={count("Needs information")} icon={CircleHelp} tone="sky" />
        <StatCard label="Approved" value={count("Approved")} icon={CheckCircle2} tone="emerald" />
        <StatCard label="Rejected" value={count("Rejected")} icon={XCircle} tone="rose" />
      </div>
      {query.isError ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      ) : (
        <Card>
          <CardHeaderRow title="Applications" description="Select an application to review it." />
          <CardContent className="p-0 sm:p-0">
            <DataTable
              caption="School registration applications"
              data={query.data}
              loading={query.isPending}
              columns={columns}
              getRowId={(r) => r.id}
              searchText={(r) => `${r.schoolName} ${r.applicationNo} ${r.city} ${r.contactName}`}
              searchPlaceholder="Search applications…"
              filters={[{ id: "status", label: "Status", options: ["Pending review", "Needs information", "Approved", "Rejected"].map((s) => ({ value: s, label: s })), predicate: (r, v) => r.status === v }]}
              rowActions={(r) => <Button size="sm" variant="outline" onClick={() => { setOpen(r); setNote(""); setNoteError(undefined); }} aria-label={`Review ${r.schoolName}`}>Review</Button>}
            />
          </CardContent>
        </Card>
      )}

      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-w-2xl">
          {open && (
            <>
              <DialogHeader>
                <DialogTitle>{open.schoolName}</DialogTitle>
                <DialogDescription>{open.applicationNo} · submitted {formatDate(open.submittedOn)} · <StatusBadge status={open.status} /></DialogDescription>
              </DialogHeader>
              <DialogBody className="space-y-5">
                <KeyValue
                  items={[
                    { label: "Board", value: open.board },
                    { label: "Location", value: `${open.city}, ${open.state}` },
                    { label: "Contact", value: `${open.contactName} (${open.contactRole})` },
                    { label: "Contact details", value: <>{open.contactEmail}<br />{formatPhone(open.contactPhone)}</> },
                    { label: "Estimated students", value: formatNumber(open.studentsEstimate) },
                    { label: "Requested plan", value: PLAN_NAME[open.requestedPlan] },
                  ]}
                />
                <div>
                  <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Documents</p>
                  <ul className="space-y-1.5 text-sm">
                    {open.documents.map((d) => (
                      <li key={d.name} className="flex items-center gap-2">
                        {d.verified ? <FileCheck2 className="size-4 text-success" aria-hidden /> : <FileWarning className="size-4 text-warning" aria-hidden />}
                        {d.name} <span className="text-xs text-muted-foreground">({d.verified ? "verified" : "not verified"})</span>
                      </li>
                    ))}
                  </ul>
                </div>
                {open.reviewNote && <p className="rounded-lg bg-muted px-3 py-2 text-sm"><strong>Last note</strong> ({open.reviewedBy}, {open.reviewedOn && formatDate(open.reviewedOn)}): {open.reviewNote}</p>}
                {(open.status === "Pending review" || open.status === "Needs information") && (
                  <TextAreaField label="Note to the applicant" hint="Required when rejecting or asking for information. Saved in the audit log." value={note} onChange={(e) => { setNote(e.target.value); setNoteError(undefined); }} error={noteError} rows={3} maxLength={500} />
                )}
              </DialogBody>
              {(open.status === "Pending review" || open.status === "Needs information") ? (
                <DialogFooter className="flex-wrap">
                  <Button variant="outline" disabled={review.isPending} onClick={() => decide("Needs information")}><CircleHelp /> Ask for information</Button>
                  <Button variant="destructive" disabled={review.isPending} onClick={() => decide("Rejected")}><XCircle /> Reject</Button>
                  <Button variant="success" loading={review.isPending} onClick={() => decide("Approved")}><CheckCircle2 /> Approve</Button>
                </DialogFooter>
              ) : (
                <DialogFooter><Button variant="outline" onClick={() => setOpen(null)}>Close</Button></DialogFooter>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
