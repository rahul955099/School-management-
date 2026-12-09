import * as React from "react";
import { useNavigate } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { toast } from "sonner";
import { ArrowRightLeft, ArrowUpCircle, GraduationCap, UserRound, Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/misc";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { StatusBadge } from "@/components/common/status-badge";
import { useConfirm } from "@/components/common/confirm";
import { SelectField } from "@/components/forms";
import { CrudTable, type FieldConfig } from "@/components/data-display/crud";
import type { Column } from "@/components/data-display/data-table";
import { useCan } from "@/hooks";
import { services, type CollectionService } from "@/services";
import { formatDate, formatPhone } from "@/lib/format";
import { email, indianMobile, optionalEmail, pastDate, personName, requiredText } from "@/lib/validation";
import type { ClassSection, Student } from "@/types";

const HOUSES = ["Aryabhata", "Raman", "Kalpana", "Tagore"];
const BLOOD = ["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"];

const schema = z.object({
  name: personName("Student name"),
  gender: z.enum(["Male", "Female", "Other"]),
  dob: pastDate("Date of birth"),
  classId: z.string().min(1, "Select a class"),
  admissionNo: requiredText("Admission number", 20),
  admissionDate: requiredText("Admission date", 10),
  email: optionalEmail,
  bloodGroup: z.string().min(1, "Select a blood group"),
  house: z.string().min(1, "Select a house"),
  address: requiredText("Address", 200),
  guardianName: personName("Parent / guardian name"),
  guardianRelation: z.enum(["Father", "Mother", "Guardian"]),
  guardianPhone: indianMobile,
  guardianEmail: email,
  status: z.enum(["Active", "Inactive", "Transferred", "Alumni"]),
});
type Values = z.infer<typeof schema>;

function PromoteDialog({ rows, classes, onClose, onDone }: { rows: Student[] | null; classes: ClassSection[]; onClose: () => void; onDone: () => void }) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [to, setTo] = React.useState("");
  const [err, setErr] = React.useState<string>();
  React.useEffect(() => { setTo(""); setErr(undefined); }, [rows]);
  const promote = useMutation({
    mutationFn: () => services.students.promote(rows!.map((r) => r.id), to),
    onSuccess: (n) => { qc.invalidateQueries({ queryKey: ["admin-students"] }); toast.success(`${n} student${n === 1 ? "" : "s"} promoted`, { description: classes.find((c) => c.id === to)?.name }); onDone(); onClose(); },
    onError: (e) => toast.error("Promotion failed", { description: (e as Error).message }),
  });
  const grades = [...new Set((rows ?? []).map((r) => r.grade))];
  return (
    <Dialog open={!!rows} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">
        <DialogHeader><DialogTitle>Promote students</DialogTitle><DialogDescription>{rows?.length} selected from Grade {grades.join(", ")}</DialogDescription></DialogHeader>
        <DialogBody>
          <SelectField label="Move to class" required placeholder="Select class" options={classes.filter((c) => grades.every((g) => c.grade === g + 1 || c.grade === g)).map((c) => ({ value: c.id, label: `${c.name} (${c.studentCount}/${c.capacity})` }))} value={to} onChange={(e) => setTo(e.target.value)} error={err} />
          {grades.length > 1 && <p className="mt-2 text-xs text-warning">Students from different grades are selected — check the target class carefully.</p>}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button loading={promote.isPending} onClick={async () => {
            if (!to) return setErr("Select the class to promote to");
            const target = classes.find((c) => c.id === to)!;
            if (target.studentCount + rows!.length > target.capacity) return setErr(`${target.name} has only ${target.capacity - target.studentCount} seats left`);
            const { confirmed } = await confirm({ title: `Promote ${rows!.length} students to ${target.name}?`, description: "Roll numbers will be reassigned in the new class.", confirmLabel: "Promote" });
            if (confirmed) promote.mutate();
          }}><ArrowUpCircle /> Promote</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function AdminStudents() {
  const navigate = useNavigate();
  const can = useCan();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const classesQ = useQuery({ queryKey: ["classes"], queryFn: () => services.admin.collections.classes.list() });
  const all = useQuery({ queryKey: ["admin-students"], queryFn: () => services.students.list() });
  const classes = React.useMemo(() => [...(classesQ.data ?? [])].sort((a, b) => a.grade - b.grade || a.section.localeCompare(b.section)), [classesQ.data]);
  const className = (id: string) => classes.find((c) => c.id === id)?.name ?? "—";
  const [promoting, setPromoting] = React.useState<{ rows: Student[]; clear: () => void } | null>(null);

  const transfer = useMutation({
    mutationFn: ({ s, reason }: { s: Student; reason: string }) => services.students.transfer(s.id, reason),
    onSuccess: (s) => { qc.invalidateQueries({ queryKey: ["admin-students"] }); toast.success("Transfer certificate initiated", { description: s.name }); },
    onError: (e) => toast.error("Transfer failed", { description: (e as Error).message }),
  });
  const setStatus = useMutation({
    mutationFn: ({ s, status }: { s: Student; status: Student["status"] }) => services.students.update(s.id, { status }),
    onSuccess: (s) => { qc.invalidateQueries({ queryKey: ["admin-students"] }); toast.success(`${s.name} marked ${s.status}`); },
  });

  const fields: FieldConfig[] = [
    { name: "name", label: "Student name", required: true },
    { name: "gender", label: "Gender", type: "select", required: true, options: ["Male", "Female", "Other"].map((g) => ({ value: g, label: g })) },
    { name: "dob", label: "Date of birth", type: "date", required: true },
    { name: "classId", label: "Class", type: "select", required: true, options: classes.map((c) => ({ value: c.id, label: c.name })) },
    { name: "admissionNo", label: "Admission number", required: true },
    { name: "admissionDate", label: "Admission date", type: "date", required: true },
    { name: "bloodGroup", label: "Blood group", type: "select", required: true, options: BLOOD.map((b) => ({ value: b, label: b })) },
    { name: "house", label: "House", type: "select", required: true, options: HOUSES.map((h) => ({ value: h, label: h })) },
    { name: "email", label: "Student email", type: "email", hint: "Optional" },
    { name: "status", label: "Status", type: "select", options: ["Active", "Inactive", "Transferred", "Alumni"].map((s) => ({ value: s, label: s })) },
    { name: "address", label: "Address", type: "textarea", required: true, span: 2 },
    { name: "guardianName", label: "Parent / guardian name", required: true },
    { name: "guardianRelation", label: "Relation", type: "select", options: ["Father", "Mother", "Guardian"].map((s) => ({ value: s, label: s })) },
    { name: "guardianPhone", label: "Parent mobile", type: "phone", required: true },
    { name: "guardianEmail", label: "Parent email", type: "email", required: true },
  ];

  const columns: Column<Student>[] = [
    { id: "name", header: "Student", sortValue: (s) => s.name, cell: (s) => <span className="flex items-center gap-2"><Avatar name={s.name} size="xs" /><span><span className="block font-medium">{s.name}</span><span className="block text-xs text-muted-foreground">{s.admissionNo}</span></span></span> },
    { id: "class", header: "Class", sortValue: (s) => s.grade * 10 + s.section.charCodeAt(0), cell: (s) => `${s.grade}-${s.section}` },
    { id: "roll", header: "Roll", sortValue: (s) => s.rollNo, cell: (s) => s.rollNo, hideBelow: "md" },
    { id: "parent", header: "Parent", cell: (s) => <span><span className="block">{s.guardians[0]?.name}</span><span className="block text-xs text-muted-foreground">{formatPhone(s.guardians[0]?.phone ?? "")}</span></span>, hideBelow: "lg" },
    { id: "att", header: "Attendance", sortValue: (s) => s.attendancePct, cell: (s) => <span className={s.attendancePct < 75 ? "font-medium text-destructive" : ""}>{s.attendancePct}%</span>, hideBelow: "sm" },
    { id: "status", header: "Status", cell: (s) => <StatusBadge status={s.status} /> },
  ];

  const list = all.data ?? [];
  const nextAdm = `AAIS/${new Date().getFullYear()}/${String(list.length + 1).padStart(4, "0")}`;
  return (
    <>
      <PageHeader title="Students" description="Student directory, admissions records, promotions and transfers." />
      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Active students" value={list.filter((s) => s.status === "Active").length} icon={Users} tone="indigo" />
        <StatCard label="Girls / boys" value={`${list.filter((s) => s.gender === "Female").length} / ${list.filter((s) => s.gender === "Male").length}`} icon={UserRound} tone="violet" />
        <StatCard label="Low attendance" value={list.filter((s) => s.status === "Active" && s.attendancePct < 75).length} icon={UserRound} tone="rose" hint="Below 75%" />
        <StatCard label="Alumni & transferred" value={list.filter((s) => s.status === "Alumni" || s.status === "Transferred").length} icon={GraduationCap} tone="cyan" />
      </div>
      <Card className="p-4">
        <CrudTable<Student, Values>
          entityName="Student"
          queryKey={["admin-students"]}
          service={services.students as unknown as CollectionService<Student>}
          columns={columns}
          fields={fields}
          schema={schema}
          formSize="xl"
          titleOf={(s) => s.name}
          searchText={(s) => `${s.name} ${s.admissionNo} ${s.guardians.map((g) => `${g.name} ${g.phone}`).join(" ")}`}
          defaultSort={{ id: "class", dir: "asc" }}
          canCreate={can("students.manage")}
          canEdit={can("students.manage")}
          canDelete={can("students.delete")}
          selectable={can("students.manage")}
          filters={[
            { id: "grade", label: "Grade", options: Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: `Grade ${i + 1}` })), predicate: (s, v) => s.grade === Number(v) },
            { id: "section", label: "Section", options: ["A", "B", "C"].map((x) => ({ value: x, label: `Section ${x}` })), predicate: (s, v) => s.section === v },
            { id: "status", label: "Status", options: ["Active", "Inactive", "Transferred", "Alumni"].map((x) => ({ value: x, label: x })), predicate: (s, v) => s.status === v },
          ]}
          exportColumns={[{ header: "Admission no.", value: (s) => s.admissionNo }, { header: "Name", value: (s) => s.name }, { header: "Class", value: (s) => `${s.grade}-${s.section}` }, { header: "Roll", value: (s) => s.rollNo }, { header: "Gender", value: (s) => s.gender }, { header: "DOB", value: (s) => formatDate(s.dob) }, { header: "Parent", value: (s) => s.guardians[0]?.name ?? "" }, { header: "Parent phone", value: (s) => s.guardians[0]?.phone ?? "" }, { header: "Attendance %", value: (s) => s.attendancePct }, { header: "Status", value: (s) => s.status }]}
          deleteWarning={(s) => `${s.name}'s record, attendance and marks will be permanently deleted. Consider marking the student Inactive or Transferred instead.`}
          toForm={(s) => s ? {
            name: s.name, gender: s.gender, dob: s.dob.slice(0, 10), classId: s.classId, admissionNo: s.admissionNo, admissionDate: s.admissionDate.slice(0, 10), email: s.email, bloodGroup: s.bloodGroup, house: s.house, address: s.address,
            guardianName: s.guardians[0]?.name ?? "", guardianRelation: s.guardians[0]?.relation ?? "Father", guardianPhone: (s.guardians[0]?.phone ?? "").replace(/\D/g, "").slice(-10), guardianEmail: s.guardians[0]?.email ?? "", status: s.status,
          } : { name: "", gender: "Male", dob: "", classId: "", admissionNo: nextAdm, admissionDate: new Date().toISOString().slice(0, 10), email: "", bloodGroup: "", house: "", address: "", guardianName: "", guardianRelation: "Father", guardianPhone: "", guardianEmail: "", status: "Active" }}
          fromForm={(v, row) => {
            const cls = classes.find((c) => c.id === v.classId)!;
            const guardian = { id: row?.guardians[0]?.id ?? `gdn_${Date.now()}`, name: v.guardianName, relation: v.guardianRelation, phone: v.guardianPhone, email: v.guardianEmail, occupation: row?.guardians[0]?.occupation };
            return {
              name: v.name, gender: v.gender, dob: v.dob, grade: cls.grade, section: cls.section, classId: v.classId, admissionNo: v.admissionNo, admissionDate: v.admissionDate, email: v.email, phone: v.guardianPhone, address: v.address, bloodGroup: v.bloodGroup, house: v.house, status: v.status,
              guardians: [guardian, ...(row?.guardians.slice(1) ?? [])], rollNo: row?.rollNo ?? 0, attendancePct: row?.attendancePct ?? 100, gpa: row?.gpa ?? 0, transportRouteId: row?.transportRouteId,
            };
          }}
          view={(s) => [
            { label: "Class", value: `${className(s.classId)} · Roll ${s.rollNo}` }, { label: "Admission no.", value: s.admissionNo }, { label: "Date of birth", value: formatDate(s.dob) }, { label: "Gender", value: s.gender },
            { label: "Parent", value: `${s.guardians[0]?.name} (${s.guardians[0]?.relation})` }, { label: "Parent phone", value: formatPhone(s.guardians[0]?.phone ?? "") }, { label: "Attendance", value: `${s.attendancePct}%` }, { label: "Status", value: <StatusBadge status={s.status} /> },
          ]}
          extraActions={(s) => (
            <>
              <DropdownMenuItem onSelect={() => navigate(`/admin/students/${s.id}`)}><UserRound /> Open full profile</DropdownMenuItem>
              {can("students.manage") && s.status === "Active" && (
                <>
                  <DropdownMenuItem onSelect={async () => { const { confirmed, reason } = await confirm({ title: `Transfer ${s.name}?`, description: "A transfer certificate will be generated and the student removed from class rolls.", confirmLabel: "Initiate transfer", tone: "destructive", requireReason: true }); if (confirmed && reason) transfer.mutate({ s, reason }); }}><ArrowRightLeft /> Transfer (TC)</DropdownMenuItem>
                  {s.grade === 12 && <DropdownMenuItem onSelect={async () => { const { confirmed } = await confirm({ title: `Mark ${s.name} as alumni?`, confirmLabel: "Mark alumni" }); if (confirmed) setStatus.mutate({ s, status: "Alumni" }); }}><GraduationCap /> Mark as alumni</DropdownMenuItem>}
                </>
              )}
            </>
          )}
          bulkActions={(rows, clear) => <Button size="sm" variant="outline" onClick={() => setPromoting({ rows, clear })}><ArrowUpCircle /> Promote ({rows.length})</Button>}
        />
      </Card>
      <PromoteDialog rows={promoting?.rows ?? null} classes={classes} onClose={() => setPromoting(null)} onDone={() => promoting?.clear()} />
    </>
  );
}
