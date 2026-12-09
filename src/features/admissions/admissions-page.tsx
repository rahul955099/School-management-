import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { toast } from "sonner";
import { CircleCheck, CircleX, ClipboardList, FileCheck2, FileClock, FileText, GraduationCap, Hourglass, UserPlus } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/misc";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { StatusBadge } from "@/components/common/status-badge";
import { KeyValue } from "@/components/common/misc";
import { useConfirm } from "@/components/common/confirm";
import { SelectField } from "@/components/forms";
import { CrudTable, type FieldConfig } from "@/components/data-display/crud";
import type { Column } from "@/components/data-display/data-table";
import { useCan } from "@/hooks";
import { services } from "@/services";
import { formatDate, formatPhone } from "@/lib/format";
import { email, indianMobile, pastDate, personName, requiredText } from "@/lib/validation";
import type { AdmissionApplication } from "@/types";

const REQUIRED_DOCS = ["Birth certificate", "Previous school transfer certificate", "Aadhaar card (student)", "Passport-size photographs", "Previous year report card"];

const schema = z.object({
  studentName: personName("Student name"), dob: pastDate("Date of birth"), gender: z.enum(["Male", "Female", "Other"]),
  gradeApplied: z.number({ error: "Select a grade" }).int().min(1).max(12), previousSchool: z.string().max(120),
  parentName: personName("Parent name"), parentPhone: indianMobile, parentEmail: email, address: requiredText("Address", 200),
});
type Values = z.infer<typeof schema>;

const fields: FieldConfig[] = [
  { name: "studentName", label: "Student name", required: true }, { name: "dob", label: "Date of birth", type: "date", required: true },
  { name: "gender", label: "Gender", type: "select", options: ["Male", "Female", "Other"].map((g) => ({ value: g, label: g })) },
  { name: "gradeApplied", label: "Grade applied for", type: "number", min: 1, max: 12, required: true },
  { name: "previousSchool", label: "Previous school", span: 2, hint: "Leave blank for new entrants" },
  { name: "parentName", label: "Parent / guardian name", required: true }, { name: "parentPhone", label: "Parent mobile", type: "phone", required: true },
  { name: "parentEmail", label: "Parent email", type: "email", required: true, span: 2 }, { name: "address", label: "Residential address", type: "textarea", required: true, span: 2 },
];

function ReviewDialog({ app, onClose }: { app: AdmissionApplication | null; onClose: () => void }) {
  const can = useCan();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const classes = useQuery({ queryKey: ["classes"], queryFn: () => services.admin.collections.classes.list() });
  const [docs, setDocs] = React.useState<AdmissionApplication["documents"]>([]);
  const [classId, setClassId] = React.useState("");
  const [err, setErr] = React.useState<string>();
  React.useEffect(() => { if (app) { setDocs(app.documents); setClassId(app.assignedClassId ?? ""); setErr(undefined); } }, [app]);
  const invalidate = () => qc.invalidateQueries({ queryKey: ["admissions"] });
  const update = useMutation({
    mutationFn: (patch: Partial<AdmissionApplication>) => services.admin.collections.admissions.update(app!.id, patch),
    onSuccess: (a) => { invalidate(); toast.success("Application updated", { description: `${a.applicationNo} · ${a.status}` }); },
    onError: (e) => toast.error("Update failed", { description: (e as Error).message }),
  });
  const approve = useMutation({
    mutationFn: () => services.admin.approveAdmission(app!.id, { classId }),
    onSuccess: (a) => { invalidate(); toast.success("Admission approved", { description: `Admission no. ${a.admissionNo}` }); onClose(); },
    onError: (e) => toast.error("Approval failed", { description: (e as Error).message }),
  });
  const reject = useMutation({
    mutationFn: (reason: string) => services.admin.rejectAdmission(app!.id, reason),
    onSuccess: () => { invalidate(); toast.success("Application rejected", { description: "The parent will be notified by email." }); onClose(); },
  });
  const enroll = useMutation({
    mutationFn: async () => {
      const c = classes.data!.find((x) => x.id === app!.assignedClassId)!;
      await services.students.create({ name: app!.studentName, gender: app!.gender, dob: app!.dob, grade: c.grade, section: c.section, classId: c.id, email: "", phone: app!.parentPhone, address: app!.address, bloodGroup: "—", house: "Aryabhata", status: "Active", admissionNo: app!.admissionNo!, admissionDate: new Date().toISOString().slice(0, 10), guardians: [{ id: `gdn_${app!.id}`, name: app!.parentName, relation: "Guardian", phone: app!.parentPhone, email: app!.parentEmail }] });
      return services.admin.collections.admissions.update(app!.id, { status: "Enrolled" });
    },
    onSuccess: () => { invalidate(); qc.invalidateQueries({ queryKey: ["admin-students"] }); toast.success("Student enrolled", { description: "Create parent login credentials from Users & access." }); onClose(); },
    onError: (e) => toast.error("Enrolment failed", { description: (e as Error).message }),
  });
  if (!app) return null;
  const options = (classes.data ?? []).filter((c) => c.grade === app.gradeApplied).map((c) => ({ value: c.id, label: `${c.name} — ${c.capacity - c.studentCount} seats left` }));
  const allVerified = docs.length > 0 && docs.every((d) => d.verified);
  const docsDirty = JSON.stringify(docs) !== JSON.stringify(app.documents);
  const decided = ["Approved", "Rejected", "Enrolled"].includes(app.status);
  const canApprove = can("admissions.approve");
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="lg">
        <DialogHeader>
          <div className="flex items-center gap-2"><StatusBadge status={app.status} /><span className="text-xs text-muted-foreground">{app.applicationNo} · applied {formatDate(app.appliedOn)}</span></div>
          <DialogTitle>{app.studentName}</DialogTitle>
          <DialogDescription>Applying for Grade {app.gradeApplied}{app.previousSchool ? ` · from ${app.previousSchool}` : ""}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-5">
          <KeyValue items={[{ label: "Date of birth", value: formatDate(app.dob) }, { label: "Gender", value: app.gender }, { label: "Parent", value: app.parentName }, { label: "Parent mobile", value: formatPhone(app.parentPhone) }, { label: "Parent email", value: app.parentEmail }, { label: "Address", value: app.address }, ...(app.admissionNo ? [{ label: "Admission no.", value: app.admissionNo }] : []), ...(app.notes ? [{ label: "Notes", value: app.notes }] : [])]} />
          <section>
            <h3 className="mb-2 text-sm font-semibold">Documents</h3>
            <ul className="divide-y rounded-lg border">
              {docs.map((d, i) => (
                <li key={d.name} className="flex items-center gap-3 px-3 py-2.5">
                  <FileText className="size-4 text-muted-foreground" />
                  <span className="flex-1 text-sm">{d.name}</span>
                  <label className="flex items-center gap-2 text-xs">
                    <Checkbox disabled={decided || !canApprove} checked={d.verified} onCheckedChange={(c) => setDocs(docs.map((x, j) => (j === i ? { ...x, verified: !!c } : x)))} /> Verified
                  </label>
                </li>
              ))}
            </ul>
            {!decided && canApprove && <Button size="sm" variant="outline" className="mt-2" disabled={!docsDirty} loading={update.isPending} onClick={() => update.mutate({ documents: docs, status: docs.every((d) => d.verified) ? "Under Review" : "Documents Pending" })}><FileCheck2 /> Save verification</Button>}
          </section>
          {!decided && canApprove && (
            <section className="rounded-xl border bg-muted/20 p-4">
              <h3 className="mb-2 text-sm font-semibold">Decision</h3>
              <SelectField label="Assign to class" placeholder={options.length ? "Select a section" : "No sections for this grade"} options={options} value={classId} onChange={(e) => { setClassId(e.target.value); setErr(undefined); }} error={err} />
              {!allVerified && <p className="mt-2 text-xs text-[color-mix(in_oklch,var(--warning)_60%,var(--foreground))]">All documents must be verified (and saved) before approval.</p>}
            </section>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Close</Button>
          {!decided && canApprove && (
            <>
              <Button variant="outline" className="text-destructive" onClick={async () => { const { confirmed, reason } = await confirm({ title: `Reject ${app.studentName}'s application?`, description: "The parent will be informed with the reason you provide.", confirmLabel: "Reject application", tone: "destructive", requireReason: true }); if (confirmed && reason) reject.mutate(reason); }}><CircleX /> Reject</Button>
              <Button loading={approve.isPending} disabled={!app.documents.every((d) => d.verified) || docsDirty} onClick={async () => {
                if (!classId) return setErr("Select the class to admit the student to");
                const c = options.find((o) => o.value === classId)!;
                const { confirmed } = await confirm({ title: "Approve admission?", description: `${app.studentName} will be admitted to ${c.label.split(" — ")[0]} and an admission number generated.`, confirmLabel: "Approve" });
                if (confirmed) approve.mutate();
              }}><CircleCheck /> Approve</Button>
            </>
          )}
          {app.status === "Approved" && can("students.manage") && <Button loading={enroll.isPending} disabled={!classes.data} onClick={async () => { const { confirmed } = await confirm({ title: `Enrol ${app.studentName}?`, description: "Creates the student record in the assigned class.", confirmLabel: "Enrol student" }); if (confirmed) enroll.mutate(); }}><GraduationCap /> Enrol student</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function AdmissionsPage() {
  const can = useCan();
  const query = useQuery({ queryKey: ["admissions"], queryFn: () => services.admin.collections.admissions.list() });
  const [reviewing, setReviewing] = React.useState<string | null>(null);
  const list = query.data ?? [];
  const count = (...s: AdmissionApplication["status"][]) => list.filter((a) => s.includes(a.status)).length;
  const columns: Column<AdmissionApplication>[] = [
    { id: "no", header: "Application", sortValue: (a) => a.applicationNo, cell: (a) => <span><span className="block font-medium">{a.studentName}</span><span className="block text-xs text-muted-foreground">{a.applicationNo}</span></span> },
    { id: "grade", header: "Grade", sortValue: (a) => a.gradeApplied, cell: (a) => a.gradeApplied },
    { id: "parent", header: "Parent", cell: (a) => <span><span className="block">{a.parentName}</span><span className="block text-xs text-muted-foreground">{formatPhone(a.parentPhone)}</span></span>, hideBelow: "md" },
    { id: "docs", header: "Documents", sortValue: (a) => a.documents.filter((d) => d.verified).length, cell: (a) => <Badge variant={a.documents.every((d) => d.verified) ? "success" : "warning"}>{a.documents.filter((d) => d.verified).length}/{a.documents.length}</Badge>, hideBelow: "lg" },
    { id: "applied", header: "Applied", sortValue: (a) => a.appliedOn, cell: (a) => formatDate(a.appliedOn, "dd MMM"), hideBelow: "sm" },
    { id: "status", header: "Status", cell: (a) => <StatusBadge status={a.status} /> },
  ];
  return (
    <>
      <PageHeader title="Admissions" description="Applications, document verification, approvals and enrolment." />
      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="New applications" value={count("Submitted")} icon={UserPlus} tone="indigo" />
        <StatCard label="Under review" value={count("Under Review")} icon={Hourglass} tone="cyan" />
        <StatCard label="Documents pending" value={count("Documents Pending")} icon={FileClock} tone="amber" />
        <StatCard label="Approved / enrolled" value={count("Approved", "Enrolled")} icon={CircleCheck} tone="emerald" hint={`${count("Rejected")} rejected`} />
      </div>
      <Card className="p-4">
        <CrudTable<AdmissionApplication, Values>
          entityName="Application" queryKey={["admissions"]} service={services.admin.collections.admissions} columns={columns} fields={fields} schema={schema} titleOf={(a) => `${a.studentName} (${a.applicationNo})`}
          canCreate={can("admissions.view")} canEdit={false} canDelete={can("admissions.approve")}
          searchText={(a) => `${a.studentName} ${a.applicationNo} ${a.parentName} ${a.parentPhone}`}
          defaultSort={{ id: "applied", dir: "desc" }}
          filters={[{ id: "status", label: "Status", options: ["Submitted", "Under Review", "Documents Pending", "Approved", "Rejected", "Enrolled"].map((s) => ({ value: s, label: s })), predicate: (a, v) => a.status === v }, { id: "grade", label: "Grade", options: Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: `Grade ${i + 1}` })), predicate: (a, v) => a.gradeApplied === Number(v) }]}
          exportColumns={[{ header: "Application no.", value: (a) => a.applicationNo }, { header: "Student", value: (a) => a.studentName }, { header: "Grade", value: (a) => a.gradeApplied }, { header: "Parent", value: (a) => a.parentName }, { header: "Phone", value: (a) => a.parentPhone }, { header: "Applied", value: (a) => formatDate(a.appliedOn) }, { header: "Status", value: (a) => a.status }, { header: "Admission no.", value: (a) => a.admissionNo ?? "" }]}
          toForm={() => ({ studentName: "", dob: "", gender: "Male", gradeApplied: 1, previousSchool: "", parentName: "", parentPhone: "", parentEmail: "", address: "" })}
          fromForm={(v) => ({ ...v, applicationNo: `APP-${new Date().getFullYear()}-${String(list.length + 1).padStart(4, "0")}`, appliedOn: new Date().toISOString().slice(0, 10), status: "Submitted", documents: REQUIRED_DOCS.map((name) => ({ name, verified: false })) })}
          extraActions={(a) => <DropdownMenuItem onSelect={() => setReviewing(a.id)}><ClipboardList /> Review application</DropdownMenuItem>}
          deleteWarning={(a) => `${a.studentName}'s application and uploaded documents will be permanently deleted.`}
        />
      </Card>
      <ReviewDialog app={list.find((a) => a.id === reviewing) ?? null} onClose={() => setReviewing(null)} />
    </>
  );
}
