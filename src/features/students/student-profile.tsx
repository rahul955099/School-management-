import * as React from "react";
import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, CalendarCheck, HeartPulse, Mail, MessageSquare, Phone, Trophy, TrendingUp, UserRound } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/misc";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageSkeleton, QueryBoundary, EmptyState } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { KeyValue } from "@/components/common/misc";
import { services } from "@/services";
import { formatDate, formatPhone } from "@/lib/format";
import type { Student } from "@/types";
import { AttendanceDetail } from "@/features/parent/attendance";
import { PerformanceReport } from "@/features/parent/performance";

function Achievements({ student }: { student: Student }) {
  const q = useQuery({ queryKey: ["achievements", student.id], queryFn: () => services.students.getAchievements(student.id) });
  return (
    <QueryBoundary query={q}>
      {(list) => list.length === 0 ? <Card><EmptyState icon={Trophy} title="No achievements recorded" /></Card> : (
        <div className="grid gap-3 md:grid-cols-2">
          {list.map((a) => (
            <Card key={a.id} className="p-4">
              <p className="font-medium">{a.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{a.description}</p>
              <div className="mt-2 flex flex-wrap gap-1.5"><Badge variant="secondary">{a.category}</Badge><Badge variant="muted">{a.level}</Badge>{a.position && <Badge variant="warning">{a.position}</Badge>}<Badge variant="outline">{formatDate(a.date)}</Badge></div>
            </Card>
          ))}
        </div>
      )}
    </QueryBoundary>
  );
}

/**
 * Student profile for staff (teacher/admin). Callers must only link here for
 * students the viewer is authorised to see; the API enforces the same rule.
 */
export function StudentProfile({ studentId, backTo, backLabel, actions, showHealth = false }: { studentId: string; backTo: string; backLabel: string; actions?: (s: Student) => React.ReactNode; showHealth?: boolean }) {
  const query = useQuery({ queryKey: ["student", studentId], queryFn: () => services.students.get(studentId) });
  const health = useQuery({ queryKey: ["health", studentId], queryFn: () => services.students.getHealth(studentId), enabled: showHealth });
  return (
    <QueryBoundary query={query} skeleton={<PageSkeleton />}>
      {(s) => (
        <div className="space-y-6">
          <Link to={backTo} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> {backLabel}</Link>
          <Card>
            <CardContent className="flex flex-col gap-5 p-6 md:flex-row md:items-center">
              <Avatar name={s.name} size="xl" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2"><h1 className="font-display text-2xl font-bold">{s.name}</h1><StatusBadge status={s.status} /></div>
                <p className="mt-1 text-sm text-muted-foreground">Grade {s.grade}-{s.section} · Roll No. {s.rollNo} · Adm. No. {s.admissionNo} · {s.house} House</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Badge variant="success"><CalendarCheck className="size-3" /> {s.attendancePct}% attendance</Badge>
                  <Badge variant="default"><TrendingUp className="size-3" /> GPA {s.gpa.toFixed(1)}</Badge>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">{actions?.(s)}</div>
            </CardContent>
          </Card>
          <Tabs defaultValue="overview">
            <TabsList className="mb-4">
              <TabsTrigger value="overview"><UserRound /> Overview</TabsTrigger>
              <TabsTrigger value="performance"><TrendingUp /> Performance</TabsTrigger>
              <TabsTrigger value="attendance"><CalendarCheck /> Attendance</TabsTrigger>
              <TabsTrigger value="achievements"><Trophy /> Achievements</TabsTrigger>
              {showHealth && <TabsTrigger value="health"><HeartPulse /> Health</TabsTrigger>}
            </TabsList>
            <TabsContent value="overview">
              <div className="grid gap-6 xl:grid-cols-2">
                <Card>
                  <CardHeaderRow title="Personal details" />
                  <CardContent>
                    <KeyValue items={[
                      { label: "Date of birth", value: formatDate(s.dob) }, { label: "Gender", value: s.gender },
                      { label: "Blood group", value: s.bloodGroup }, { label: "Admission date", value: formatDate(s.admissionDate) },
                      { label: "Email", value: s.email }, { label: "Phone", value: formatPhone(s.phone) },
                      { label: "Address", value: s.address }, { label: "Transport", value: s.transportRouteId ? `Route ${s.transportRouteId.replace("rt_", "")}` : "Own transport" },
                    ]} />
                  </CardContent>
                </Card>
                <Card>
                  <CardHeaderRow title="Parents & guardians" />
                  <CardContent className="space-y-3">
                    {s.guardians.map((g) => (
                      <div key={g.id} className="flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center">
                        <Avatar name={g.name} size="sm" />
                        <div className="min-w-0 flex-1"><p className="text-sm font-medium">{g.name} <span className="font-normal text-muted-foreground">· {g.relation}</span></p><p className="text-xs text-muted-foreground">{g.occupation ?? ""}</p></div>
                        <div className="flex gap-1">
                          <Button asChild size="icon-sm" variant="ghost" aria-label={`Call ${g.name}`}><a href={`tel:${g.phone}`}><Phone /></a></Button>
                          <Button asChild size="icon-sm" variant="ghost" aria-label={`Email ${g.name}`}><a href={`mailto:${g.email}`}><Mail /></a></Button>
                        </div>
                      </div>
                    ))}
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><MessageSquare className="size-3.5" /> Use Messages for in-app conversations with parents.</p>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>
            <TabsContent value="performance"><PerformanceReport student={s} /></TabsContent>
            <TabsContent value="attendance"><AttendanceDetail student={s} /></TabsContent>
            <TabsContent value="achievements"><Achievements student={s} /></TabsContent>
            {showHealth && (
              <TabsContent value="health">
                <QueryBoundary query={health}>
                  {(h) => !h ? <Card><EmptyState icon={HeartPulse} title="No health record" /></Card> : (
                    <Card><CardContent className="p-6"><KeyValue columns={3} items={[
                      { label: "Height", value: `${h.heightCm} cm` }, { label: "Weight", value: `${h.weightKg} kg` }, { label: "Blood group", value: h.bloodGroup },
                      { label: "Allergies", value: h.allergies.join(", ") || "None" }, { label: "Conditions", value: h.conditions.join(", ") || "None" }, { label: "Vision", value: h.vision },
                      { label: "Emergency contact", value: `${h.emergencyContact.name} (${h.emergencyContact.relation}) ${formatPhone(h.emergencyContact.phone)}` }, { label: "Family doctor", value: h.familyDoctor.name }, { label: "Last check-up", value: formatDate(h.lastCheckup) },
                    ]} /></CardContent></Card>
                  )}
                </QueryBoundary>
              </TabsContent>
            )}
          </Tabs>
        </div>
      )}
    </QueryBoundary>
  );
}
