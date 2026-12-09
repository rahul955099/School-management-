import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { toast } from "sonner";
import { Check, Download, IndianRupee, Users, Wallet, X } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/misc";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { EmptyState, QueryBoundary, TableSkeleton } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { useConfirm } from "@/components/common/confirm";
import { CrudTable, type FieldConfig } from "@/components/data-display/crud";
import type { Column } from "@/components/data-display/data-table";
import { BarCompare } from "@/components/charts";
import { useCan } from "@/hooks";
import { services } from "@/services";
import { exportToCsv } from "@/lib/export";
import { formatDate, formatINR, formatINRCompact, formatPhone } from "@/lib/format";
import { email, indianMobile, intInRange, pastDate, personName, requiredText } from "@/lib/validation";
import type { LeaveRequest, Staff, Teacher } from "@/types";

const SUBJECTS = ["Mathematics", "Science", "Physics", "Chemistry", "Biology", "English", "Hindi", "Telugu", "Social Studies", "Computer Science", "Physical Education", "Art", "Music", "EVS", "Economics", "Accountancy", "Business Studies"];

const teacherSchema = z.object({
  name: personName(), gender: z.enum(["Male", "Female", "Other"]), email, phone: indianMobile, subject: z.string().min(1, "Select a subject"),
  qualification: requiredText("Qualification", 120), experienceYears: intInRange("Experience", 0, 45), joiningDate: pastDate("Joining date"),
  designation: requiredText("Designation", 60), department: requiredText("Department", 60), salary: intInRange("Monthly salary", 10000, 500000), status: z.enum(["Active", "On Leave", "Inactive"]),
});
type TeacherValues = z.infer<typeof teacherSchema>;
const teacherFields: FieldConfig[] = [
  { name: "name", label: "Full name", required: true }, { name: "gender", label: "Gender", type: "select", options: ["Male", "Female", "Other"].map((g) => ({ value: g, label: g })) },
  { name: "email", label: "Email", type: "email", required: true }, { name: "phone", label: "Mobile", type: "phone", required: true },
  { name: "subject", label: "Primary subject", type: "select", required: true, options: SUBJECTS.map((s) => ({ value: s, label: s })) }, { name: "designation", label: "Designation", required: true, placeholder: "e.g. TGT, PGT, HOD" },
  { name: "department", label: "Department", required: true }, { name: "qualification", label: "Qualification", required: true, placeholder: "e.g. M.Sc., B.Ed." },
  { name: "experienceYears", label: "Experience (years)", type: "number", min: 0, max: 45 }, { name: "joiningDate", label: "Joining date", type: "date", required: true },
  { name: "salary", label: "Monthly salary (₹)", type: "number", min: 10000, step: 500 }, { name: "status", label: "Status", type: "select", options: ["Active", "On Leave", "Inactive"].map((s) => ({ value: s, label: s })) },
];

const staffSchema = z.object({
  name: personName(), role: requiredText("Role", 60), department: requiredText("Department", 60), email, phone: indianMobile,
  joiningDate: pastDate("Joining date"), salary: intInRange("Monthly salary", 8000, 500000), status: z.enum(["Active", "On Leave", "Inactive"]),
});
type StaffValues = z.infer<typeof staffSchema>;
const staffFields: FieldConfig[] = [
  { name: "name", label: "Full name", required: true }, { name: "role", label: "Role", required: true, placeholder: "e.g. Accountant, Lab Assistant" },
  { name: "department", label: "Department", type: "select", required: true, options: ["Administration", "Accounts", "Transport", "Library", "Laboratory", "Maintenance", "Security", "Health", "IT"].map((d) => ({ value: d, label: d })) },
  { name: "email", label: "Email", type: "email", required: true }, { name: "phone", label: "Mobile", type: "phone", required: true },
  { name: "joiningDate", label: "Joining date", type: "date", required: true }, { name: "salary", label: "Monthly salary (₹)", type: "number", min: 8000, step: 500 },
  { name: "status", label: "Status", type: "select", options: ["Active", "On Leave", "Inactive"].map((s) => ({ value: s, label: s })) },
];

function LeaveApprovals() {
  const can = useCan();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const query = useQuery({ queryKey: ["leaves"], queryFn: () => services.admin.collections.leaves.list() });
  const [tab, setTab] = React.useState<LeaveRequest["status"]>("Pending");
  const decide = useMutation({
    mutationFn: ({ l, status }: { l: LeaveRequest; status: LeaveRequest["status"] }) => services.admin.collections.leaves.update(l.id, { status }),
    onSuccess: (l) => { qc.invalidateQueries({ queryKey: ["leaves"] }); toast.success(`Leave ${l.status.toLowerCase()}`, { description: `${l.staffName} · ${l.days} day${l.days > 1 ? "s" : ""}` }); },
    onError: (e) => toast.error("Couldn't update the request", { description: (e as Error).message }),
  });
  return (
    <QueryBoundary query={query} skeleton={<TableSkeleton />}>
      {(list) => {
        const shown = list.filter((l) => l.status === tab).sort((a, b) => a.from.localeCompare(b.from));
        return (
          <Card>
            <div className="border-b p-4"><Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}><TabsList>{(["Pending", "Approved", "Rejected"] as const).map((s) => <TabsTrigger key={s} value={s}>{s} <span className="ml-1 text-xs opacity-70">{list.filter((l) => l.status === s).length}</span></TabsTrigger>)}</TabsList></Tabs></div>
            {shown.length === 0 ? <EmptyState icon={Users} title={`No ${tab.toLowerCase()} requests`} /> : (
              <ul className="divide-y">
                {shown.map((l) => (
                  <li key={l.id} className="flex flex-col gap-3 p-4 md:flex-row md:items-center">
                    <Avatar name={l.staffName} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{l.staffName} <Badge variant="muted" className="ml-1">{l.type}</Badge></p>
                      <p className="text-sm text-muted-foreground">{formatDate(l.from)} – {formatDate(l.to)} · {l.days} day{l.days > 1 ? "s" : ""} · applied {formatDate(l.appliedOn)}</p>
                      <p className="mt-1 text-sm">{l.reason}</p>
                    </div>
                    {l.status === "Pending" && can("staff.manage") ? (
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline" onClick={async () => { const { confirmed } = await confirm({ title: `Reject ${l.staffName}'s leave?`, confirmLabel: "Reject", tone: "destructive", requireReason: true }); if (confirmed) decide.mutate({ l, status: "Rejected" }); }}><X /> Reject</Button>
                        <Button size="sm" onClick={async () => { const { confirmed } = await confirm({ title: `Approve ${l.days}-day leave for ${l.staffName}?`, description: "Arrange substitute teachers from the timetable page if classes are affected.", confirmLabel: "Approve" }); if (confirmed) decide.mutate({ l, status: "Approved" }); }}><Check /> Approve</Button>
                      </div>
                    ) : <StatusBadge status={l.status} />}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        );
      }}
    </QueryBoundary>
  );
}

function Payroll() {
  const teachers = useQuery({ queryKey: ["admin-teachers"], queryFn: () => services.admin.collections.teachers.list() });
  const staff = useQuery({ queryKey: ["admin-staff"], queryFn: () => services.admin.collections.staff.list() });
  if (teachers.isPending || staff.isPending) return <TableSkeleton />;
  const rows = [
    ...(teachers.data ?? []).filter((t) => t.status !== "Inactive").map((t) => ({ id: t.id, name: t.name, employeeId: t.employeeId, department: t.department || "Academics", role: t.designation, salary: t.salary })),
    ...(staff.data ?? []).filter((s) => s.status !== "Inactive").map((s) => ({ id: s.id, name: s.name, employeeId: s.employeeId, department: s.department, role: s.role, salary: s.salary })),
  ];
  const byDept = Object.entries(rows.reduce<Record<string, number>>((a, r) => ({ ...a, [r.department]: (a[r.department] ?? 0) + r.salary }), {})).map(([department, total]) => ({ department, total })).sort((a, b) => b.total - a.total);
  const gross = rows.reduce((s, r) => s + r.salary, 0);
  const pf = Math.round(gross * 0.12);
  const month = new Date().toLocaleString("en-IN", { month: "long", year: "numeric" });
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Employees on payroll" value={rows.length} icon={Users} tone="indigo" />
        <StatCard label="Gross monthly payroll" value={formatINRCompact(gross)} icon={Wallet} tone="violet" />
        <StatCard label="Employer PF (12%)" value={formatINRCompact(pf)} icon={IndianRupee} tone="cyan" />
        <StatCard label="Average salary" value={formatINR(Math.round(gross / Math.max(1, rows.length)))} icon={IndianRupee} tone="emerald" />
      </div>
      <Card>
        <CardHeaderRow title={`Payroll by department · ${month}`} description="Gross monthly salaries" action={
          <Button size="sm" variant="outline" onClick={() => { exportToCsv(`payroll-${month.replace(/\s+/g, "-").toLowerCase()}`, rows, [{ header: "Employee ID", value: (r) => r.employeeId }, { header: "Name", value: (r) => r.name }, { header: "Department", value: (r) => r.department }, { header: "Role", value: (r) => r.role }, { header: "Gross (INR)", value: (r) => r.salary }, { header: "PF employee 12% (INR)", value: (r) => Math.round(r.salary * 0.12) }, { header: "Net (INR)", value: (r) => r.salary - Math.round(r.salary * 0.12) - 200 }]); toast.success("Payroll register exported"); }}><Download /> Payroll register</Button>
        } />
        <CardContent className="grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <BarCompare data={byDept} xKey="department" series={[{ key: "total", label: "Gross salary" }]} layout="vertical" formatter={(v) => formatINRCompact(v)} height={Math.max(220, byDept.length * 38)} label="Payroll by department" />
          <Table>
            <TableHeader><TableRow><TableHead>Department</TableHead><TableHead className="text-right">Monthly</TableHead></TableRow></TableHeader>
            <TableBody>{byDept.map((d) => <TableRow key={d.department}><TableCell>{d.department}</TableCell><TableCell className="text-right tabular-nums">{formatINR(d.total)}</TableCell></TableRow>)}<TableRow><TableCell className="font-semibold">Total</TableCell><TableCell className="text-right font-semibold tabular-nums">{formatINR(gross)}</TableCell></TableRow></TableBody>
          </Table>
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">Payroll figures are sample data. Statutory deductions (PF, ESI, professional tax, TDS) must be computed by the payroll system on the server.</p>
    </div>
  );
}

export default function AdminStaff() {
  const can = useCan();
  const tCols: Column<Teacher>[] = [
    { id: "name", header: "Teacher", sortValue: (t) => t.name, cell: (t) => <span className="flex items-center gap-2"><Avatar name={t.name} size="xs" /><span><span className="block font-medium">{t.name}</span><span className="block text-xs text-muted-foreground">{t.employeeId}</span></span></span> },
    { id: "subject", header: "Subject", sortValue: (t) => t.subjects[0] ?? "", cell: (t) => t.subjects.join(", ") },
    { id: "designation", header: "Designation", cell: (t) => t.designation, hideBelow: "md" },
    { id: "classes", header: "Classes", sortValue: (t) => t.classIds.length, cell: (t) => t.classIds.length, hideBelow: "lg" },
    { id: "perf", header: "Rating", sortValue: (t) => t.performance, cell: (t) => `${t.performance}%`, hideBelow: "lg" },
    { id: "status", header: "Status", cell: (t) => <StatusBadge status={t.status} /> },
  ];
  const sCols: Column<Staff>[] = [
    { id: "name", header: "Name", sortValue: (s) => s.name, cell: (s) => <span className="flex items-center gap-2"><Avatar name={s.name} size="xs" /><span><span className="block font-medium">{s.name}</span><span className="block text-xs text-muted-foreground">{s.employeeId}</span></span></span> },
    { id: "role", header: "Role", sortValue: (s) => s.role, cell: (s) => s.role },
    { id: "dept", header: "Department", sortValue: (s) => s.department, cell: (s) => s.department, hideBelow: "md" },
    { id: "phone", header: "Phone", cell: (s) => formatPhone(s.phone), hideBelow: "lg" },
    { id: "status", header: "Status", cell: (s) => <StatusBadge status={s.status} /> },
  ];
  return (
    <>
      <PageHeader title="Staff management" description="Teachers, non-teaching staff, leave and payroll." />
      <Tabs defaultValue="teachers">
        <TabsList className="mb-4 flex-wrap"><TabsTrigger value="teachers">Teachers</TabsTrigger><TabsTrigger value="staff">Non-teaching staff</TabsTrigger><TabsTrigger value="leave">Leave requests</TabsTrigger>{can("finance.view") && <TabsTrigger value="payroll">Payroll</TabsTrigger>}</TabsList>
        <TabsContent value="teachers">
          <Card className="p-4">
            <CrudTable<Teacher, TeacherValues>
              entityName="Teacher" queryKey={["admin-teachers"]} service={services.admin.collections.teachers} columns={tCols} fields={teacherFields} schema={teacherSchema} titleOf={(t) => t.name} formSize="xl"
              canCreate={can("staff.manage")} canEdit={can("staff.manage")} canDelete={can("staff.manage")}
              searchText={(t) => `${t.name} ${t.employeeId} ${t.subjects.join(" ")} ${t.email}`}
              filters={[{ id: "subject", label: "Subject", options: SUBJECTS.map((s) => ({ value: s, label: s })), predicate: (t, v) => t.subjects.includes(v) }, { id: "status", label: "Status", options: ["Active", "On Leave", "Inactive"].map((s) => ({ value: s, label: s })), predicate: (t, v) => t.status === v }]}
              exportColumns={[{ header: "Employee ID", value: (t) => t.employeeId }, { header: "Name", value: (t) => t.name }, { header: "Subjects", value: (t) => t.subjects.join(", ") }, { header: "Designation", value: (t) => t.designation }, { header: "Email", value: (t) => t.email }, { header: "Phone", value: (t) => t.phone }, { header: "Status", value: (t) => t.status }]}
              deleteWarning={(t) => t.classIds.length ? `${t.name} is assigned to ${t.classIds.length} classes. Reassign their classes in the timetable before removing them.` : `${t.name} will be removed.`}
              toForm={(t) => t ? { name: t.name, gender: t.gender, email: t.email, phone: t.phone, subject: t.subjects[0] ?? "", qualification: t.qualification, experienceYears: t.experienceYears, joiningDate: t.joiningDate.slice(0, 10), designation: t.designation, department: t.department, salary: t.salary, status: t.status }
                : { name: "", gender: "Female", email: "", phone: "", subject: "", qualification: "", experienceYears: 0, joiningDate: new Date().toISOString().slice(0, 10), designation: "TGT", department: "Academics", salary: 45000, status: "Active" }}
              fromForm={(v, t) => ({ employeeId: t?.employeeId ?? `AAIS-T${String(Date.now()).slice(-3)}`, name: v.name, gender: v.gender, email: v.email, phone: v.phone, subjects: [v.subject, ...(t?.subjects.slice(1) ?? [])], classIds: t?.classIds ?? [], qualification: v.qualification, experienceYears: v.experienceYears, joiningDate: v.joiningDate, designation: v.designation, department: v.department, status: v.status, performance: t?.performance ?? 80, attendancePct: t?.attendancePct ?? 100, salary: v.salary })}
              view={(t) => [{ label: "Employee ID", value: t.employeeId }, { label: "Subjects", value: t.subjects.join(", ") }, { label: "Qualification", value: t.qualification }, { label: "Experience", value: `${t.experienceYears} years` }, { label: "Email", value: t.email }, { label: "Phone", value: formatPhone(t.phone) }, { label: "Joined", value: formatDate(t.joiningDate) }, { label: "Attendance", value: `${t.attendancePct}%` }, ...(can("finance.view") ? [{ label: "Monthly salary", value: formatINR(t.salary) }] : [])]}
            />
          </Card>
        </TabsContent>
        <TabsContent value="staff">
          <Card className="p-4">
            <CrudTable<Staff, StaffValues>
              entityName="Staff member" queryKey={["admin-staff"]} service={services.admin.collections.staff} columns={sCols} fields={staffFields} schema={staffSchema} titleOf={(s) => s.name}
              canCreate={can("staff.manage")} canEdit={can("staff.manage")} canDelete={can("staff.manage")}
              searchText={(s) => `${s.name} ${s.employeeId} ${s.role} ${s.department}`}
              filters={[{ id: "dept", label: "Department", options: ["Administration", "Accounts", "Transport", "Library", "Laboratory", "Maintenance", "Security", "Health", "IT"].map((d) => ({ value: d, label: d })), predicate: (s, v) => s.department === v }]}
              exportColumns={[{ header: "Employee ID", value: (s) => s.employeeId }, { header: "Name", value: (s) => s.name }, { header: "Role", value: (s) => s.role }, { header: "Department", value: (s) => s.department }, { header: "Phone", value: (s) => s.phone }, { header: "Status", value: (s) => s.status }]}
              toForm={(s) => s ? { name: s.name, role: s.role, department: s.department, email: s.email, phone: s.phone, joiningDate: s.joiningDate.slice(0, 10), salary: s.salary, status: s.status } : { name: "", role: "", department: "Administration", email: "", phone: "", joiningDate: new Date().toISOString().slice(0, 10), salary: 25000, status: "Active" }}
              fromForm={(v, s) => ({ ...v, employeeId: s?.employeeId ?? `AAIS-S${String(Date.now()).slice(-3)}` })}
              view={(s) => [{ label: "Employee ID", value: s.employeeId }, { label: "Role", value: s.role }, { label: "Department", value: s.department }, { label: "Email", value: s.email }, { label: "Phone", value: formatPhone(s.phone) }, { label: "Joined", value: formatDate(s.joiningDate) }, ...(can("finance.view") ? [{ label: "Monthly salary", value: formatINR(s.salary) }] : [])]}
            />
          </Card>
        </TabsContent>
        <TabsContent value="leave"><LeaveApprovals /></TabsContent>
        {can("finance.view") && <TabsContent value="payroll"><Payroll /></TabsContent>}
      </Tabs>
    </>
  );
}
