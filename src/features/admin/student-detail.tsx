import { Link, useParams } from "react-router";
import { IndianRupee } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCan } from "@/hooks";
import { StudentProfile } from "@/features/students/student-profile";

export default function AdminStudentDetail() {
  const { studentId = "" } = useParams();
  const can = useCan();
  return (
    <StudentProfile
      studentId={studentId}
      backTo="/admin/students"
      backLabel="All students"
      showHealth
      actions={(s) => can("fees.view") ? <Button asChild variant="outline"><Link to={`/admin/fees?student=${encodeURIComponent(s.admissionNo)}`}><IndianRupee /> Fee account</Link></Button> : null}
    />
  );
}
