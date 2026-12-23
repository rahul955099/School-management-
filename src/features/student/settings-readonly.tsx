import type * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Eye, GraduationCap, Mail, Monitor, Moon, Phone, Sun, UserRound, Users } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, Skeleton } from "@/components/ui/misc";
import { EmptyState, ErrorState } from "@/components/common/states";
import { ROLES } from "@/constants/roles";
import { services } from "@/services";
import { useUser } from "@/store/auth-store";
import { useUIStore } from "@/store/ui-store";
import { formatDate, formatPhone } from "@/lib/format";
import { maskEmail, maskPhone } from "./mask";

/** Banner shown on every Student Settings tab: what students can and cannot do here. */
export function ViewOnlyNotice({ children }: { children?: React.ReactNode }) {
  return (
    <p className="mb-6 flex items-start gap-2 rounded-xl border border-info/30 bg-info/8 px-4 py-3 text-sm text-[color-mix(in_oklch,var(--info)_70%,var(--foreground))]" role="note">
      <Eye className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{children ?? "Your settings are view only. To correct any of these details, please contact the school office."}</span>
    </p>
  );
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="mt-1 break-words text-sm font-medium">{value || <span className="text-muted-foreground">Not recorded</span>}</dd>
    </div>
  );
}

/**
 * Student Settings → Profile, view only. Reads the signed-in student's own record (profileId from
 * the session); there is no form, upload or save. Guardian contacts are shown masked.
 */
export function StudentProfileView() {
  const user = useUser()!;
  const id = user.profileId ?? "";
  const query = useQuery({ queryKey: ["student-record", id], queryFn: () => services.students.get(id), enabled: !!id });

  const header = (
    <Card>
      <CardContent className="flex flex-col items-center gap-4 p-6 text-center sm:flex-row sm:text-left">
        <Avatar name={user.name} src={user.avatarUrl} size="xl" className="size-20 text-2xl" />
        <div className="min-w-0">
          <p className="font-display text-xl font-semibold">{user.name}</p>
          <div className="mt-1 flex flex-wrap justify-center gap-2 sm:justify-start">
            <Badge variant="default">{ROLES[user.role].label}</Badge>
            {query.data && <Badge variant="secondary">Grade {query.data.grade}-{query.data.section}</Badge>}
            {query.data && <Badge variant={query.data.status === "Active" ? "success" : "muted"}>{query.data.status}</Badge>}
          </div>
          {user.schoolName && <p className="mt-2 text-sm text-muted-foreground">{user.schoolName}</p>}
        </div>
      </CardContent>
    </Card>
  );

  if (!id) {
    return (
      <div className="space-y-6">
        {header}
        <Card><EmptyState icon={UserRound} title="No student record linked" description="Your account isn't linked to a student record yet. Please contact the school office." /></Card>
      </div>
    );
  }
  if (query.isPending) {
    return (
      <div className="space-y-6">
        {header}
        <div className="grid gap-6 lg:grid-cols-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-48 rounded-xl" />)}</div>
      </div>
    );
  }
  if (query.isError) return <Card><ErrorState title="Couldn't load your details" error={query.error} onRetry={() => query.refetch()} /></Card>;

  const s = query.data;
  return (
    <div className="space-y-6">
      {header}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeaderRow title={<span className="flex items-center gap-2"><UserRound className="size-4 text-primary" aria-hidden /> Personal details</span>} />
          <CardContent>
            <dl className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name" value={s.name} />
              <Field label="Date of birth" value={s.dob ? formatDate(s.dob) : ""} />
              <Field label="Gender" value={s.gender} />
              <Field label="Blood group" value={s.bloodGroup} />
            </dl>
          </CardContent>
        </Card>
        <Card>
          <CardHeaderRow title={<span className="flex items-center gap-2"><GraduationCap className="size-4 text-primary" aria-hidden /> Academic information</span>} />
          <CardContent>
            <dl className="grid gap-4 sm:grid-cols-2">
              <Field label="Admission number" value={s.admissionNo} />
              <Field label="Class and section" value={`Grade ${s.grade}-${s.section}`} />
              <Field label="Roll number" value={String(s.rollNo)} />
              <Field label="House" value={s.house} />
              <Field label="Admission date" value={s.admissionDate ? formatDate(s.admissionDate) : ""} />
              <Field label="Attendance" value={`${s.attendancePct}%`} />
            </dl>
          </CardContent>
        </Card>
        <Card>
          <CardHeaderRow title={<span className="flex items-center gap-2"><Mail className="size-4 text-primary" aria-hidden /> Contact details</span>} />
          <CardContent>
            <dl className="grid gap-4 sm:grid-cols-2">
              <Field label="Registered email" value={user.email} />
              <Field label="Registered phone" value={user.phone ? formatPhone(user.phone) : ""} />
              <div className="sm:col-span-2"><Field label="Address" value={s.address} /></div>
            </dl>
          </CardContent>
        </Card>
        <Card>
          <CardHeaderRow title={<span className="flex items-center gap-2"><Users className="size-4 text-primary" aria-hidden /> Parents and guardians</span>} description="Contact details are partly hidden." />
          <CardContent>
            {s.guardians.length === 0 ? (
              <p className="text-sm text-muted-foreground">No parent or guardian details recorded.</p>
            ) : (
              <ul className="divide-y">
                {s.guardians.map((g) => (
                  <li key={g.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center gap-2"><p className="text-sm font-medium">{g.name}</p><Badge variant="outline">{g.relation}</Badge></div>
                    <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      {g.phone && <span className="flex items-center gap-1"><Phone className="size-3.5" aria-hidden /> {maskPhone(g.phone)}</span>}
                      {g.email && <span className="flex items-center gap-1"><Mail className="size-3.5" aria-hidden /> {maskEmail(g.email)}</span>}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

const THEME_LABEL = { light: { label: "Light", icon: Sun }, dark: { label: "Dark", icon: Moon }, system: { label: "System", icon: Monitor } } as const;
const LANGUAGE_LABEL = { en: "English", hi: "हिन्दी (Hindi)", te: "తెలుగు (Telugu)" } as const;

/** Student Settings → Appearance, view only: the current display settings of this device. */
export function StudentAppearanceView() {
  const { theme, density, language } = useUIStore();
  const t = THEME_LABEL[theme];
  return (
    <Card>
      <CardHeaderRow title="Appearance & language" description="How School Management System looks on this device." />
      <CardContent>
        <dl className="grid gap-4 sm:grid-cols-3">
          <Field label="Theme" value={<span className="flex items-center gap-1.5"><t.icon className="size-4" aria-hidden /> {t.label}</span>} />
          <Field label="Density" value={density === "compact" ? "Compact" : "Comfortable"} />
          <Field label="Language" value={LANGUAGE_LABEL[language]} />
        </dl>
      </CardContent>
    </Card>
  );
}
