/**
 * MOCK bus driver service — DEVELOPMENT ONLY.
 *
 * - The driver, bus and route are resolved from the session (`profileId`), never from a parameter,
 *   so a driver cannot read another bus or route. A real backend must do the same.
 * - Student data is minimised: first name + last initial, class, stop and boarding status.
 *   No addresses, medical records or guardian details are returned, except one guardian phone
 *   on explicit request during a running trip, which is logged.
 * - Face verification is SIMULATED: no camera frames are captured, sent, compared or stored.
 * - GPS positions are SIMULATED from the route; no device location is read.
 * State is kept in memory and resets on page reload.
 */
import { format, subDays } from "date-fns";
import type {
  BoardingStatus, ChecklistItemId, DriverAttendanceRecord, DriverProfile, DriverTrip, DriverVerification, GpsPing, TripHistoryItem, TripStudent, VehicleChecklist,
} from "@/types";
import { createRng, uid } from "@/lib/utils";
import { ServiceError, type DriverService } from "../contracts";
import { clone, delay, requireCaller } from "./helpers";
import { DEMO_OTP } from "./auth";
import { TODAY, classById, iso, staff, students, ymd } from "./data/db";
import { auditLogs, drivers, routes, schoolProfile, vehicles } from "./data/static";

const now = () => new Date().toISOString();
const hhmm = (d = new Date()) => format(d, "HH:mm");

/** Resolve the signed-in driver's own record, bus and route. */
function context() {
  const user = requireCaller("bus_driver");
  const driver = drivers.find((d) => d.id === user.profileId);
  const vehicle = driver && vehicles.find((v) => v.driverId === driver.id);
  const route = vehicle && routes.find((r) => r.id === vehicle.routeId);
  if (!driver || !vehicle || !route) throw new ServiceError("NOT_FOUND", "No bus or route is assigned to your account. Contact the transport office.");
  return { user, driver, vehicle, route };
}

// ---------------- Per-driver in-memory state ----------------
interface DriverState {
  trip: DriverTrip;
  verification: DriverVerification;
  checklist: VehicleChecklist | null;
  attendance: DriverAttendanceRecord[];
  otp?: { code: string; expires: number };
}
const STATE = new Map<string, DriverState>();

const shortName = (full: string) => {
  const parts = full.trim().split(/\s+/);
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1]![0]}.` : parts[0]!;
};

function buildTrip(routeId: string, regNo: string): DriverTrip {
  const route = routes.find((r) => r.id === routeId)!;
  const pickupStops = route.stops.slice(0, -1);
  const riders: TripStudent[] = students
    .filter((s) => s.transportRouteId === routeId && s.status === "Active")
    .map((s, i) => ({
      studentId: s.id,
      displayName: shortName(s.name),
      className: classById(s.classId)?.name ?? "—",
      stopName: pickupStops[i % pickupStops.length]!.name,
      status: "Waiting" as BoardingStatus,
    }))
    .sort((a, b) => pickupStops.findIndex((p) => p.name === a.stopName) - pickupStops.findIndex((p) => p.name === b.stopName) || a.displayName.localeCompare(b.displayName));
  return {
    id: `trip_${ymd(TODAY)}_${routeId}_am`, date: ymd(TODAY), shift: "Morning", routeId, routeName: route.name, vehicleRegNo: regNo,
    status: "Not started", pauses: [], currentStopIndex: 0, stops: route.stops.map((s) => ({ name: s.name, scheduledTime: s.time })), students: riders,
  };
}

function attendanceHistory(driverId: string): DriverAttendanceRecord[] {
  const r = createRng(driverId.length * 7919 + Number(driverId.replace(/\D/g, "")));
  return Array.from({ length: 30 }, (_, i) => {
    const d = subDays(TODAY, i + 1);
    if (d.getDay() === 0) return { date: ymd(d), status: "Holiday" as const };
    if (r.chance(0.05)) return { date: ymd(d), status: "On Leave" as const };
    return { date: ymd(d), status: "Present" as const, checkIn: `06:${String(r.int(10, 35)).padStart(2, "0")}`, checkOut: `16:${String(r.int(5, 45)).padStart(2, "0")}` };
  });
}

function state(): DriverState & { ctx: ReturnType<typeof context> } {
  const ctx = context();
  let s = STATE.get(ctx.driver.id);
  if (!s) {
    s = { trip: buildTrip(ctx.route.id, ctx.vehicle.regNo), verification: { status: "Not verified", attemptsToday: 0 }, checklist: null, attendance: attendanceHistory(ctx.driver.id) };
    STATE.set(ctx.driver.id, s);
  }
  // Simulated Transport Manager decision a few seconds after the request.
  const v = s.verification;
  if (v.status === "Awaiting approval" && v.approvalRequestedAt && Date.now() - new Date(v.approvalRequestedAt).getTime() > 6000) {
    const manager = staff.find((x) => x.role === "Transport Manager")?.name ?? "Transport Manager";
    s.verification = { ...v, status: "Verified", method: "Transport Manager approval", verifiedAt: now(), message: `Approved by ${manager} (Transport Manager). Simulated approval.` };
  }
  return Object.assign(s, { ctx });
}

function requireRunning(s: DriverState) {
  if (s.trip.status !== "In progress") throw new ServiceError("CONFLICT", s.trip.status === "Paused" ? "Resume the trip first." : "Start the trip first.");
}

function logAccess(action: string, details: string, actor: string) {
  auditLogs.unshift({ id: uid("log"), at: now(), actor, actorRole: "Bus Driver", action, entity: "Transport", details, ip: "mock" });
}

const CRITICAL: ChecklistItemId[] = ["brakes", "tyres", "lights"];

// Sample route geometry: Hyderabad suburbs → Gachibowli campus (approximate, for display only).
const START = { lat: 17.4156, lng: 78.4347 };
const END = { lat: 17.4401, lng: 78.3489 };

export const mockDriverService: DriverService = {
  async getDashboard() {
    await delay();
    const s = state();
    const today = s.attendance.find((a) => a.date === ymd(TODAY)) ?? null;
    return clone({
      profile: buildProfile(s.ctx),
      trip: s.trip,
      verification: s.verification,
      checklistToday: s.checklist,
      attendanceToday: today,
      recentTrips: history(s.ctx.driver.id).slice(0, 5),
    });
  },
  async getProfile() {
    await delay(150, 350);
    return clone(buildProfile(state().ctx));
  },
  async getTodayTrip() {
    await delay(150, 350);
    return clone(state().trip);
  },
  async startTrip() {
    await delay(400, 700);
    const s = state();
    if (s.trip.status !== "Not started") throw new ServiceError("CONFLICT", "Today's trip has already been started.");
    if (s.verification.status !== "Verified") throw new ServiceError("FORBIDDEN", "Verify your identity before starting the trip.");
    if (!s.checklist) throw new ServiceError("VALIDATION", "Submit today's vehicle checklist before starting the trip.");
    const failed = CRITICAL.filter((k) => !s.checklist!.items[k].ok);
    if (failed.length) throw new ServiceError("VALIDATION", `The checklist reported a problem with ${failed.join(", ")}. Contact the transport office before driving.`);
    Object.assign(s.trip, { status: "In progress", startedAt: now() });
    return clone(s.trip);
  },
  async pauseTrip(reason) {
    await delay(250, 450);
    const s = state();
    requireRunning(s);
    s.trip.status = "Paused";
    s.trip.pauses.push({ from: now(), reason: reason?.trim() || undefined });
    return clone(s.trip);
  },
  async resumeTrip() {
    await delay(250, 450);
    const s = state();
    if (s.trip.status !== "Paused") throw new ServiceError("CONFLICT", "The trip is not paused.");
    s.trip.status = "In progress";
    const last = s.trip.pauses[s.trip.pauses.length - 1];
    if (last && !last.to) last.to = now();
    return clone(s.trip);
  },
  async endTrip() {
    await delay(400, 700);
    const s = state();
    if (s.trip.status !== "In progress" && s.trip.status !== "Paused") throw new ServiceError("CONFLICT", "There is no running trip to end.");
    const onBoard = s.trip.students.filter((x) => x.status === "Picked up").length;
    if (onBoard) throw new ServiceError("VALIDATION", `${onBoard} student${onBoard === 1 ? " is" : "s are"} still on board. Mark every student dropped off before ending the trip.`);
    const last = s.trip.pauses[s.trip.pauses.length - 1];
    if (last && !last.to) last.to = now();
    Object.assign(s.trip, { status: "Completed", endedAt: now(), currentStopIndex: s.trip.stops.length });
    return clone(s.trip);
  },
  async arriveAtStop() {
    await delay(200, 400);
    const s = state();
    requireRunning(s);
    const stop = s.trip.stops[s.trip.currentStopIndex];
    if (!stop) throw new ServiceError("CONFLICT", "All stops are complete.");
    stop.arrivedAt = now();
    s.trip.currentStopIndex += 1;
    return clone(s.trip);
  },
  async markStudent(studentId, status) {
    await delay(150, 300);
    const s = state();
    requireRunning(s);
    const st = s.trip.students.find((x) => x.studentId === studentId);
    if (!st) throw new ServiceError("FORBIDDEN", "This student is not on your route.");
    const allowed: Record<BoardingStatus, BoardingStatus[]> = {
      "Picked up": ["Waiting", "Absent"],
      "Dropped off": ["Picked up"],
      Absent: ["Waiting"],
      Waiting: ["Picked up", "Absent"],
    };
    if (!allowed[status].includes(st.status)) throw new ServiceError("CONFLICT", `${st.displayName} is "${st.status}" and cannot be marked "${status}".`);
    st.status = status;
    if (status === "Picked up") st.pickedUpAt = now();
    if (status === "Dropped off") st.droppedOffAt = now();
    if (status === "Waiting") delete st.pickedUpAt;
    return clone(s.trip);
  },
  async getTripHistory() {
    await delay();
    return clone(history(state().ctx.driver.id));
  },
  async getChecklist() {
    await delay(150, 300);
    return clone(state().checklist);
  },
  async submitChecklist(input) {
    await delay(400, 700);
    const s = state();
    if (s.trip.status !== "Not started") throw new ServiceError("CONFLICT", "The checklist is submitted before the trip starts.");
    if (!Number.isFinite(input.odometerKm) || input.odometerKm <= 0) throw new ServiceError("VALIDATION", "Enter the odometer reading.");
    const issues = Object.values(input.items).filter((i) => !i.ok).length;
    s.checklist = { id: uid("chk"), date: ymd(TODAY), vehicleRegNo: s.ctx.vehicle.regNo, ...input, submittedAt: now(), issues };
    logAccess("Submitted vehicle checklist", `${s.ctx.vehicle.regNo}: ${issues ? `${issues} issue(s) reported` : "all items OK"}`, s.ctx.driver.name);
    return clone(s.checklist);
  },
  async getVerification() {
    await delay(120, 250);
    return clone(state().verification);
  },
  async startFaceVerification(options) {
    await delay(1600, 2200);
    const s = state();
    if (s.verification.status === "Verified") return clone(s.verification);
    s.verification.attemptsToday += 1;
    s.verification = options?.simulateFailure
      ? { ...s.verification, status: "Failed", method: "Face (simulated)", message: "Simulated result: face not matched. Try again in better light, or use a one-time code." }
      : { ...s.verification, status: "Verified", method: "Face (simulated)", verifiedAt: now(), message: "Simulated result. No image was captured or stored." };
    return clone(s.verification);
  },
  async requestVerificationOtp() {
    await delay(500, 800);
    const s = state();
    s.otp = { code: DEMO_OTP, expires: Date.now() + 5 * 60_000 };
    return { maskedDestination: `+91 ••••• •${s.ctx.user.phone.slice(-4)}`, resendAfterSecs: 30 };
  },
  async verifyVerificationOtp(otp) {
    await delay(400, 700);
    const s = state();
    if (!s.otp || Date.now() > s.otp.expires) throw new ServiceError("OTP_EXPIRED", "This code has expired. Request a new one.");
    if (otp !== s.otp.code) throw new ServiceError("INVALID_OTP", "The verification code is incorrect.");
    s.otp = undefined;
    s.verification = { ...s.verification, status: "Verified", method: "OTP", verifiedAt: now(), message: "Verified with a one-time code." };
    return clone(s.verification);
  },
  async requestManagerApproval(reason) {
    await delay(400, 700);
    const s = state();
    if (!reason.trim()) throw new ServiceError("VALIDATION", "Tell the Transport Manager why you need approval.");
    s.verification = { ...s.verification, status: "Awaiting approval", approvalRequestedAt: now(), message: "Request sent to the Transport Manager. Simulated: approval arrives in a few seconds." };
    logAccess("Requested verification approval", reason.trim(), s.ctx.driver.name);
    return clone(s.verification);
  },
  async getAttendance() {
    await delay();
    const s = state();
    return clone(s.attendance);
  },
  async checkIn() {
    await delay(300, 500);
    const s = state();
    if (s.attendance.some((a) => a.date === ymd(TODAY))) throw new ServiceError("CONFLICT", "You have already checked in today.");
    const rec: DriverAttendanceRecord = { date: ymd(TODAY), status: "Present", checkIn: hhmm() };
    s.attendance.unshift(rec);
    return clone(rec);
  },
  async checkOut() {
    await delay(300, 500);
    const s = state();
    const rec = s.attendance.find((a) => a.date === ymd(TODAY));
    if (!rec?.checkIn) throw new ServiceError("CONFLICT", "Check in first.");
    if (rec.checkOut) throw new ServiceError("CONFLICT", "You have already checked out today.");
    if (s.trip.status === "In progress" || s.trip.status === "Paused") throw new ServiceError("CONFLICT", "End the trip before checking out.");
    rec.checkOut = hhmm();
    return clone(rec);
  },
  async getGpsTrack() {
    await delay(200, 400);
    const { trip } = state();
    const n = trip.stops.length;
    const reached = trip.status === "Not started" ? 0 : Math.min(trip.currentStopIndex, n - 1);
    const pings: GpsPing[] = [];
    for (let i = 0; i <= reached; i++) {
      const t = n > 1 ? i / (n - 1) : 0;
      pings.push({
        at: trip.stops[i]?.arrivedAt ?? trip.startedAt ?? now(),
        lat: +(START.lat + (END.lat - START.lat) * t + Math.sin(i) * 0.004).toFixed(5),
        lng: +(START.lng + (END.lng - START.lng) * t).toFixed(5),
        speedKmph: trip.status === "In progress" && i === reached ? 24 + (i % 3) * 6 : 0,
        near: trip.stops[i]!.name,
      });
    }
    return { simulated: true, pings, lastUpdated: now() };
  },
  async getStudentEmergencyContact(studentId) {
    await delay(300, 500);
    const s = state();
    if (s.trip.status !== "In progress" && s.trip.status !== "Paused") throw new ServiceError("FORBIDDEN", "Guardian contacts are available only during a running trip.");
    const rider = s.trip.students.find((x) => x.studentId === studentId);
    if (!rider) throw new ServiceError("FORBIDDEN", "This student is not on your route.");
    const g = students.find((x) => x.id === studentId)?.guardians[0];
    if (!g) throw new ServiceError("NOT_FOUND", "No emergency contact is on file. Call the school office.");
    logAccess("Viewed student emergency contact", `${rider.displayName} (${s.trip.routeName})`, s.ctx.driver.name);
    return { studentId, displayName: rider.displayName, guardianRelation: g.relation, guardianName: g.name, phone: g.phone };
  },
  async raiseEmergency({ kind, note }) {
    await delay(400, 700);
    const s = state();
    const reference = `EMG-${format(new Date(), "yyMMdd-HHmm")}`;
    logAccess(`Raised emergency: ${kind}`, `${s.ctx.vehicle.regNo} on ${s.ctx.route.name}${note?.trim() ? `: ${note.trim()}` : ""} (${reference})`, s.ctx.driver.name);
    return { reference, at: now() };
  },
};

function buildProfile({ driver, vehicle, route }: ReturnType<typeof context>): DriverProfile {
  const record = staff.find((x) => x.role === "Driver" && x.name === driver.name);
  const manager = staff.find((x) => x.role === "Transport Manager");
  return {
    driver, vehicle, route, schoolName: schoolProfile.name, employeeId: record?.employeeId ?? driver.id.toUpperCase(), joinedOn: record?.joiningDate ?? iso(subDays(TODAY, 900)),
    emergencyContacts: [
      { id: "ec_office", label: "School office", name: schoolProfile.name, phone: schoolProfile.phone, kind: "School" },
      { id: "ec_manager", label: "Transport Manager", name: manager?.name ?? "Transport Manager", phone: "9000000008", kind: "Manager" },
      { id: "ec_112", label: "Emergency services", name: "National emergency number", phone: "112", kind: "Public" },
      { id: "ec_108", label: "Ambulance", name: "Ambulance", phone: "108", kind: "Public" },
    ],
  };
}

function history(driverId: string): TripHistoryItem[] {
  const r = createRng(Number(driverId.replace(/\D/g, "")) * 104729);
  const out: TripHistoryItem[] = [];
  for (let i = 1; out.length < 20; i++) {
    const d = subDays(TODAY, i);
    if (d.getDay() === 0) continue;
    for (const shift of ["Afternoon", "Morning"] as const) {
      const start = shift === "Morning" ? `07:${String(r.int(2, 14)).padStart(2, "0")}` : `15:${String(r.int(35, 50)).padStart(2, "0")}`;
      const mins = r.int(48, 72);
      const [h, m] = start.split(":").map(Number);
      const endTotal = h! * 60 + m! + mins;
      const cancelled = r.chance(0.03);
      const n = r.int(18, 34);
      out.push({
        id: `th_${ymd(d)}_${shift[0]}`, date: ymd(d), shift, status: cancelled ? "Cancelled" : "Completed", startedAt: start,
        endedAt: `${String(Math.floor(endTotal / 60)).padStart(2, "0")}:${String(endTotal % 60).padStart(2, "0")}`, durationMins: cancelled ? 0 : mins,
        pickedUp: cancelled ? 0 : n, droppedOff: cancelled ? 0 : n, distanceKm: cancelled ? 0 : r.int(14, 26), incidents: r.chance(0.06) ? 1 : 0,
      });
    }
  }
  return out;
}
