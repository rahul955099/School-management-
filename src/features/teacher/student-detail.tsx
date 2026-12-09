import * as React from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarPlus, MessageSquare, ShieldAlert } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState, PageSkeleton } from "@/components/common/states";
import { useUser } from "@/store/auth-store";
import { services } from "@/services";
import { StudentProfile } from "@/features/students/student-profile";
import { ScheduleMeetingDialog, useTeacherClasses, useTeacherId, type MeetingTarget } from "./helpers";

export default function TeacherStudentDetail() {
  const { studentId = "" } = useParams();
  const teacherId = useTeacherId();
  const user = useUser()!;
  const navigate = useNavigate();
  const [meeting, setMeeting] = React.useState<MeetingTarget | null>(null);
  const classes = useTeacherClasses();
  // Teachers may only open profiles of students in their own classes.
  const mine = useQuery({ queryKey: ["teacher-students", teacherId], queryFn: () => services.teachers.getStudents(teacherId) });
  const message = useMutation({
    mutationFn: async (guardianStudentId: string) => {
      const contacts = await services.communication.listContacts(user);
      const parent = contacts.find((c) => c.id === `parent_${guardianStudentId}`) ??contacts.find((c) => c.role === "Parent" && c.subtitle.includes(mine.data!.find((x) => x.id === guardianStudentId)!.name));
      if (!parent) throw new Error("No parent account is linked to this student yet.");
      return services.communication.startConversation(user, parent.id);
    },
    onSuccess: (c) => navigate(`/teacher/messages?c=${c.id}`),
    onError: (e) => toast.error("Couldn't open a conversation", { description: (e as Error).message }),
  });

  if (mine.isPending) return <PageSkeleton />;
  const row = mine.data?.find((s) => s.id === studentId);
  if (!row) {
    return (
      <Card>
        <EmptyState icon={ShieldAlert} title="Student not available" description="You can only view students in the classes you teach." action={<Button asChild variant="outline"><Link to="/teacher/students">Back to my students</Link></Button>} />
      </Card>
    );
  }
  return (
    <>
      <StudentProfile
        studentId={studentId}
        backTo="/teacher/students"
        backLabel="My students"
        actions={(s) => (
          <>
            <Button variant="outline" loading={message.isPending} onClick={() => message.mutate(s.id)}><MessageSquare /> Message parent</Button>
            <Button onClick={() => setMeeting({ student: s, className: row.className, subject: classes.data?.find((c) => c.id === s.classId)?.subject ?? "overall progress" })}><CalendarPlus /> Schedule PTM</Button>
          </>
        )}
      />
      <ScheduleMeetingDialog target={meeting} onClose={() => setMeeting(null)} />
    </>
  );
}
