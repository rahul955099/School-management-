import { useNavigate } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Avatar } from "@/components/ui/misc";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { DataTable, type Column } from "@/components/data-display/data-table";
import { services } from "@/services";
import type { Student } from "@/types";
import { useTeacherId } from "./helpers";

type Row = Student & { className: string };

const columns: Column<Row>[] = [
  { id: "name", header: "Student", cell: (s) => <span className="flex items-center gap-2"><Avatar name={s.name} size="xs" /><span><span className="block font-medium">{s.name}</span><span className="block text-xs text-muted-foreground">{s.admissionNo}</span></span></span>, sortValue: (s) => s.name },
  { id: "class", header: "Class", cell: (s) => s.className, sortValue: (s) => s.className },
  { id: "roll", header: "Roll", cell: (s) => s.rollNo, sortValue: (s) => s.rollNo, hideBelow: "sm" },
  { id: "att", header: "Attendance", cell: (s) => <span className={s.attendancePct < 75 ? "font-medium text-destructive" : ""}>{s.attendancePct}%</span>, sortValue: (s) => s.attendancePct },
  { id: "gpa", header: "GPA", cell: (s) => s.gpa.toFixed(1), sortValue: (s) => s.gpa, hideBelow: "md" },
  { id: "parent", header: "Parent", cell: (s) => s.guardians[0]?.name ?? "—", hideBelow: "lg" },
  { id: "status", header: "Status", cell: (s) => <StatusBadge status={s.status} />, hideBelow: "lg" },
];

export function TeacherStudents() {
  const id = useTeacherId();
  const navigate = useNavigate();
  const query = useQuery({ queryKey: ["teacher-students", id], queryFn: () => services.teachers.getStudents(id) });
  const classNames = [...new Set((query.data ?? []).map((s) => s.className))].sort();
  return (
    <>
      <PageHeader title="My students" description="All students in the classes you teach." />
      <Card className="p-4">
        <DataTable
          data={query.data}
          loading={query.isPending}
          columns={columns}
          getRowId={(s) => s.id}
          searchText={(s) => `${s.name} ${s.admissionNo} ${s.className}`}
          searchPlaceholder="Search students…"
          onRowClick={(s) => navigate(`/teacher/students/${s.id}`)}
          defaultSort={{ id: "class", dir: "asc" }}
          caption="My students"
          filters={[
            { id: "class", label: "Class", options: classNames.map((c) => ({ value: c, label: c })), predicate: (s, v) => s.className === v },
            { id: "att", label: "Attendance", options: [{ value: "low", label: "Below 75%" }, { value: "ok", label: "75% and above" }], predicate: (s, v) => (v === "low" ? s.attendancePct < 75 : s.attendancePct >= 75) },
          ]}
          exportConfig={{ filename: "my-students", title: "My students", columns: [{ header: "Name", value: (s) => s.name }, { header: "Admission no.", value: (s) => s.admissionNo }, { header: "Class", value: (s) => s.className }, { header: "Roll", value: (s) => s.rollNo }, { header: "Attendance %", value: (s) => s.attendancePct }, { header: "GPA", value: (s) => s.gpa }] }}
        />
      </Card>
    </>
  );
}

export default TeacherStudents;
