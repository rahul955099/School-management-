import * as React from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowDownToLine, ArrowUpFromLine, Phone, ShieldAlert, Undo2, UserX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { EmptyState, PageSkeleton, QueryBoundary } from "@/components/common/states";
import { services, ServiceError } from "@/services";
import { formatPhone, formatTime } from "@/lib/format";
import type { BoardingStatus, DriverTrip, StudentEmergencyContact, TripStudent } from "@/types";
import { tripCounts, useTrip, useTripAction } from "./hooks";
import { SimulatedNotice, TripNotRunning } from "./shared";

type Mode = "pickup" | "drop-off";

export function PickupPage() {
  return <BoardingPage mode="pickup" />;
}
export function DropOffPage() {
  return <BoardingPage mode="drop-off" />;
}

function BoardingPage({ mode }: { mode: Mode }) {
  const trip = useTrip();
  const mark = useTripAction(
    (v: { id: string; status: BoardingStatus }) => services.driver.markStudent(v.id, v.status),
    (t, v) => `${t.students.find((s) => s.studentId === v.id)?.displayName}: ${v.status.toLowerCase()}`,
  );
  const [contactFor, setContactFor] = React.useState<TripStudent | null>(null);
  return (
    <div className="space-y-5">
      <PageHeader
        title={mode === "pickup" ? "Student pickup" : "Student drop-off"}
        description={mode === "pickup" ? "Mark each student as they board, or absent if they don't come." : "Mark each student as they leave the bus at school."}
      />
      <SimulatedNotice>Students on your route only. Names are shortened and no addresses or medical details are shown. Marks are kept in this session only.</SimulatedNotice>
      <QueryBoundary query={trip} skeleton={<PageSkeleton variant="cards" />}>
        {(t) => (
          <>
            {t.status !== "In progress" && <TripNotRunning trip={t} />}
            <Summary trip={t} />
            {mode === "pickup" ? (
              <PickupList trip={t} pending={mark.isPending} onMark={(id, status) => mark.mutate({ id, status })} onContact={setContactFor} />
            ) : (
              <DropOffList trip={t} pending={mark.isPending} onMark={(id, status) => mark.mutate({ id, status })} onContact={setContactFor} />
            )}
          </>
        )}
      </QueryBoundary>
      <EmergencyContactDialog student={contactFor} onClose={() => setContactFor(null)} />
    </div>
  );
}

function Summary({ trip }: { trip: DriverTrip }) {
  const c = tripCounts(trip);
  const items = [["Waiting", c.waiting], ["On board", c.onBoard], ["Dropped off", c.droppedOff], ["Absent", c.absent]] as const;
  return (
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {items.map(([k, v]) => (
        <div key={k} className="rounded-xl border bg-card px-3 py-2.5">
          <dt className="text-xs text-muted-foreground">{k}</dt>
          <dd className="font-display text-xl font-semibold tabular-nums">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

interface ListProps {
  trip: DriverTrip;
  pending: boolean;
  onMark: (id: string, status: BoardingStatus) => void;
  onContact: (s: TripStudent) => void;
}

function StudentRow({ s, children, trip, onContact }: { s: TripStudent; children: React.ReactNode; trip: DriverTrip; onContact: (s: TripStudent) => void }) {
  const running = trip.status === "In progress" || trip.status === "Paused";
  return (
    <li className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="font-medium">{s.displayName} <StatusBadge status={s.status} className="ml-1 align-middle" /></p>
        <p className="text-xs text-muted-foreground">
          {s.className}
          {s.pickedUpAt && ` · on ${formatTime(s.pickedUpAt)}`}
          {s.droppedOffAt && ` · off ${formatTime(s.droppedOffAt)}`}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {children}
        {running && (
          <Button variant="ghost" size="lg" className="h-11" onClick={() => onContact(s)} aria-label={`Emergency contact for ${s.displayName}`}>
            <ShieldAlert /> <span className="sm:sr-only lg:not-sr-only">Contact</span>
          </Button>
        )}
      </div>
    </li>
  );
}

function PickupList({ trip, pending, onMark, onContact }: ListProps) {
  const disabled = pending || trip.status !== "In progress";
  const stops = trip.stops.slice(0, -1);
  return (
    <div className="space-y-4">
      {stops.map((stop, i) => {
        const list = trip.students.filter((s) => s.stopName === stop.name);
        if (!list.length) return null;
        const left = list.filter((s) => s.status === "Waiting").length;
        return (
          <Card key={stop.name}>
            <CardHeaderRow title={`${i + 1}. ${stop.name}`} description={`Scheduled ${stop.scheduledTime} · ${left} of ${list.length} still waiting`} />
            <CardContent>
              <ul className="divide-y" aria-label={`Students at ${stop.name}`}>
                {list.map((s) => (
                  <StudentRow key={s.studentId} s={s} trip={trip} onContact={onContact}>
                    {s.status === "Waiting" && (
                      <>
                        <Button size="lg" className="h-11 min-w-32" disabled={disabled} onClick={() => onMark(s.studentId, "Picked up")} aria-label={`Mark ${s.displayName} picked up`}><ArrowUpFromLine /> Picked up</Button>
                        <Button size="lg" variant="outline" className="h-11" disabled={disabled} onClick={() => onMark(s.studentId, "Absent")} aria-label={`Mark ${s.displayName} absent`}><UserX /> Absent</Button>
                      </>
                    )}
                    {(s.status === "Picked up" || s.status === "Absent") && (
                      <Button size="lg" variant="ghost" className="h-11" disabled={disabled} onClick={() => onMark(s.studentId, "Waiting")} aria-label={`Undo: mark ${s.displayName} waiting`}><Undo2 /> Undo</Button>
                    )}
                  </StudentRow>
                ))}
              </ul>
            </CardContent>
          </Card>
        );
      })}
      {trip.students.length === 0 && <EmptyState icon={ArrowUpFromLine} title="No students on this route" description="The transport office has not assigned students to your route." />}
    </div>
  );
}

function DropOffList({ trip, pending, onMark, onContact }: ListProps) {
  const disabled = pending || trip.status !== "In progress";
  const onBoard = trip.students.filter((s) => s.status === "Picked up");
  const done = trip.students.filter((s) => s.status === "Dropped off");
  return (
    <div className="space-y-4">
      <Card>
        <CardHeaderRow title="On board" description={`${onBoard.length} student${onBoard.length === 1 ? "" : "s"} to drop off`} />
        <CardContent>
          {onBoard.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nobody is marked on board.</p>
          ) : (
            <ul className="divide-y" aria-label="Students on board">
              {onBoard.map((s) => (
                <StudentRow key={s.studentId} s={s} trip={trip} onContact={onContact}>
                  <Button size="lg" variant="success" className="h-11 min-w-36" disabled={disabled} onClick={() => onMark(s.studentId, "Dropped off")} aria-label={`Mark ${s.displayName} dropped off`}><ArrowDownToLine /> Dropped off</Button>
                </StudentRow>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      {done.length > 0 && (
        <Card>
          <CardHeaderRow title="Dropped off" description={`${done.length} student${done.length === 1 ? "" : "s"}`} />
          <CardContent>
            <ul className="divide-y" aria-label="Students dropped off">
              {done.map((s) => <StudentRow key={s.studentId} s={s} trip={trip} onContact={onContact}>{null}</StudentRow>)}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

/** Guardian phone for one student, fetched on demand during a running trip. Each view is logged. */
function EmergencyContactDialog({ student, onClose }: { student: TripStudent | null; onClose: () => void }) {
  const fetch = useMutation({
    mutationFn: (id: string) => services.driver.getStudentEmergencyContact(id),
    onError: (e) => toast.error(e instanceof ServiceError ? e.message : "Could not load the contact."),
  });
  const [contact, setContact] = React.useState<StudentEmergencyContact | null>(null);
  React.useEffect(() => { setContact(null); fetch.reset(); }, [student]); // eslint-disable-line react-hooks/exhaustive-deps -- reset when a different student is chosen
  return (
    <Dialog open={!!student} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Emergency contact</DialogTitle>
          <DialogDescription>For {student?.displayName}. Use only in an emergency or when the student needs help.</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3 text-sm">
          {!contact ? (
            <p className="rounded-lg border border-warning/50 bg-warning/10 p-3">Viewing a guardian's phone number is recorded in the school's audit log with your name and the time.</p>
          ) : (
            <div className="rounded-xl border p-4">
              <p className="font-semibold">{contact.guardianName} <span className="font-normal text-muted-foreground">({contact.guardianRelation})</span></p>
              <a href={`tel:${contact.phone}`} className="mt-3 flex h-12 items-center justify-center gap-2 rounded-lg bg-primary text-base font-semibold text-primary-foreground"><Phone className="size-5" aria-hidden /> Call {formatPhone(contact.phone)}</a>
            </div>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Close</Button>
          {!contact && student && <Button loading={fetch.isPending} onClick={() => fetch.mutate(student.studentId, { onSuccess: setContact })}>Show contact</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
