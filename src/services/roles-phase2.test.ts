/** Phase 2: sign-in for all 14 roles, and the role scoping of the mock platform and driver services. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { services } from "@/services";
import { ROLE_LIST } from "@/constants/roles";
import { signInAs, signOut } from "@/test/render";

// Skip simulated network latency in these tests.
vi.mock("@/services/mock/helpers", async (importOriginal) => ({ ...(await importOriginal<object>()), delay: async () => undefined }));

const STORAGE_KEYS = () => [...Object.keys(localStorage), ...Object.keys(sessionStorage)];

describe("demo sign-in for every role (mock auth)", () => {
  const accounts = services.auth.getDemoAccounts().filter((a) => !/^(locked|inactive)@/.test(a.identifier));

  it("has one usable development account per role", () => {
    expect(new Set(accounts.map((a) => a.role))).toEqual(new Set(ROLE_LIST.map((r) => r.role)));
  });

  for (const r of ROLE_LIST) {
    it(`signs in as ${r.label}`, async () => {
      const a = accounts.find((x) => x.role === r.role)!;
      const res = await services.auth.login({ identifier: a.identifier, password: a.password, role: r.role, remember: true });
      expect(res.user.role).toBe(r.role);
      expect(JSON.stringify(res)).not.toContain(a.password);
    });
  }

  it("links the platform account to no school and the driver to bus drv_3", async () => {
    const p = await services.auth.login({ identifier: "platform@sms.example", password: "Demo@1234", role: "platform_super_admin", remember: false });
    expect(p.user.schoolId).toBe("platform");
    const d = await services.auth.login({ identifier: "driver@springdale.example", password: "Demo@1234", role: "bus_driver", remember: false });
    expect(d.user.profileId).toBe("drv_3");
  });

  it("explains a deactivated account", async () => {
    await expect(services.auth.login({ identifier: "inactive@springdale.example", password: "Demo@1234", role: "receptionist", remember: false })).rejects.toMatchObject({ code: "ACCOUNT_DISABLED" });
  });

  it("does not let the School Owner sign in through the platform role", async () => {
    await expect(services.auth.login({ identifier: "superadmin@springdale.example", password: "Demo@1234", role: "platform_super_admin", remember: false })).rejects.toMatchObject({ code: "ROLE_MISMATCH" });
  });
});

describe("platform service (simulated server-side checks)", () => {
  beforeEach(() => signOut());

  it("refuses every role except Platform Super Admin", async () => {
    for (const role of ["super_admin", "school_admin", "teacher", "bus_driver"] as const) {
      signInAs(role);
      await expect(services.platform.listSchools()).rejects.toMatchObject({ code: "FORBIDDEN" });
    }
    signOut();
    await expect(services.platform.overview()).rejects.toMatchObject({ code: "SESSION_EXPIRED" });
  });

  it("returns schools with aggregate counts only, never student records", async () => {
    signInAs("platform_super_admin", { schoolId: "platform" });
    const schools = await services.platform.listSchools();
    expect(schools.length).toBeGreaterThan(10);
    const json = JSON.stringify(schools);
    for (const field of ["guardians", "admissionNo", "rollNo", "dateOfBirth", "bloodGroup"]) expect(json).not.toContain(`"${field}"`);
    expect(typeof schools[0]!.counts.students).toBe("number");
  });

  it("filters schools by status and search", async () => {
    signInAs("platform_super_admin", { schoolId: "platform" });
    const trial = await services.platform.listSchools({ status: "Trial" });
    expect(trial.length).toBeGreaterThan(0);
    expect(trial.every((s) => s.status === "Trial")).toBe(true);
    const found = await services.platform.listSchools({ q: "delhi modern" });
    expect(found.map((s) => s.name)).toEqual(["Delhi Modern School"]);
  });

  it("deactivates and reactivates a school with a reason, and audits it", async () => {
    signInAs("platform_super_admin", { schoolId: "platform", name: "Test Platform Admin" });
    const [s] = await services.platform.listSchools({ status: "Active" });
    await expect(services.platform.setSchoolStatus(s!.id, "Inactive", " ")).rejects.toMatchObject({ code: "VALIDATION" });
    expect((await services.platform.setSchoolStatus(s!.id, "Inactive", "Requested by the trust")).status).toBe("Inactive");
    expect((await services.platform.setSchoolStatus(s!.id, "Active", "Payment received")).status).toBe("Active");
    const log = await services.platform.listAuditLogs();
    expect(log[0]).toMatchObject({ actor: "Test Platform Admin", action: "Activated school" });
  });

  it("approving a registration creates a trial workspace once", async () => {
    signInAs("platform_super_admin", { schoolId: "platform" });
    const pending = (await services.platform.listRegistrations()).find((r) => r.status === "Pending review")!;
    await expect(services.platform.reviewRegistration(pending.id, "Rejected", "")).rejects.toMatchObject({ code: "VALIDATION" });
    const approved = await services.platform.reviewRegistration(pending.id, "Approved", "");
    expect(approved.schoolId).toBeTruthy();
    expect((await services.platform.getSchool(approved.schoolId!)).status).toBe("Trial");
    await expect(services.platform.reviewRegistration(pending.id, "Rejected", "Changed my mind")).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("offers the five plans", async () => {
    signInAs("platform_super_admin", { schoolId: "platform" });
    expect((await services.platform.listPlans()).map((p) => p.id)).toEqual(["trial", "basic", "standard", "premium", "enterprise"]);
  });
});

describe("driver service (scoped to the signed-in driver)", () => {
  beforeEach(() => signOut());

  it("refuses non-drivers, including the transport manager", async () => {
    for (const role of ["transport_manager", "super_admin", "student", "platform_super_admin"] as const) {
      signInAs(role);
      await expect(services.driver.getTodayTrip()).rejects.toMatchObject({ code: "FORBIDDEN" });
    }
  });

  it("refuses a driver account with no bus assigned", async () => {
    signInAs("bus_driver", { profileId: "drv_unknown" });
    await expect(services.driver.getProfile()).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("shows only students on the driver's own route, with minimised details", async () => {
    signInAs("bus_driver", { profileId: "drv_3" });
    const profile = await services.driver.getProfile();
    const trip = await services.driver.getTodayTrip();
    expect(trip.routeId).toBe(profile.route.id);
    expect(trip.students.length).toBeGreaterThan(0);
    for (const s of trip.students) {
      expect(Object.keys(s).sort()).toEqual(expect.arrayContaining(["className", "displayName", "status", "stopName", "studentId"]));
      expect(s.displayName).toMatch(/^\S+( \S\.)?$/); // first name + last initial
    }
    const json = JSON.stringify(trip);
    for (const field of ["address", "guardians", "phone", "bloodGroup", "allergies", "medical", "dateOfBirth"]) expect(json).not.toContain(`"${field}"`);
    // Another driver sees a different route.
    signInAs("bus_driver", { profileId: "drv_1" });
    expect((await services.driver.getTodayTrip()).routeId).not.toBe(trip.routeId);
  });

  it("runs a full trip: verification and checklist first, then pickup, drop-off and end", async () => {
    signInAs("bus_driver", { profileId: "drv_4", name: "Test Driver" });
    await expect(services.driver.startTrip()).rejects.toMatchObject({ code: "FORBIDDEN" });

    const failed = await services.driver.startFaceVerification({ simulateFailure: true });
    expect(failed.status).toBe("Failed");
    await services.driver.requestVerificationOtp();
    await expect(services.driver.verifyVerificationOtp("000000")).rejects.toMatchObject({ code: "INVALID_OTP" });
    expect((await services.driver.verifyVerificationOtp("123456")).status).toBe("Verified");
    await expect(services.driver.startTrip()).rejects.toMatchObject({ code: "VALIDATION" }); // checklist missing

    const ok = { ok: true } as const;
    await services.driver.submitChecklist({ items: { brakes: ok, tyres: ok, lights: ok, fuel: ok, firstAid: ok, emergencyEquipment: ok, generalCondition: ok }, fuelLevel: "Full", odometerKm: 42150 });
    let trip = await services.driver.startTrip();
    expect(trip.status).toBe("In progress");

    const [a, b] = trip.students;
    await expect(services.driver.markStudent("stu_not_on_route", "Picked up")).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(services.driver.markStudent(a!.studentId, "Dropped off")).rejects.toMatchObject({ code: "CONFLICT" });
    await services.driver.markStudent(a!.studentId, "Picked up");
    if (b) await services.driver.markStudent(b.studentId, "Absent");

    // Guardian contact only for a student on the route, during the trip.
    const c = await services.driver.getStudentEmergencyContact(a!.studentId);
    expect(c.phone).toMatch(/^\d{10}$/);

    trip = await services.driver.pauseTrip("Traffic");
    await expect(services.driver.markStudent(a!.studentId, "Dropped off")).rejects.toMatchObject({ code: "CONFLICT" });
    await services.driver.resumeTrip();
    await expect(services.driver.endTrip()).rejects.toMatchObject({ code: "VALIDATION" }); // student still on board
    for (const s of (await services.driver.getTodayTrip()).students.filter((x) => x.status === "Waiting")) await services.driver.markStudent(s.studentId, "Absent");
    await services.driver.markStudent(a!.studentId, "Dropped off");
    trip = await services.driver.endTrip();
    expect(trip.status).toBe("Completed");
    await expect(services.driver.getStudentEmergencyContact(a!.studentId)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("blocks the trip when a critical checklist item fails", async () => {
    signInAs("bus_driver", { profileId: "drv_5" });
    await services.driver.startFaceVerification();
    const ok = { ok: true } as const;
    const c = await services.driver.submitChecklist({ items: { brakes: { ok: false, note: "Soft pedal" }, tyres: ok, lights: ok, fuel: ok, firstAid: ok, emergencyEquipment: ok, generalCondition: ok }, fuelLevel: "Half", odometerKm: 1000 });
    expect(c.issues).toBe(1);
    await expect(services.driver.startTrip()).rejects.toMatchObject({ code: "VALIDATION", message: expect.stringContaining("brakes") });
  });

  it("never stores anything secret in browser storage while driving", async () => {
    signInAs("bus_driver", { profileId: "drv_6" });
    await services.driver.startFaceVerification();
    await services.driver.requestVerificationOtp();
    const stored = STORAGE_KEYS().map((k) => localStorage.getItem(k) ?? sessionStorage.getItem(k)).join("\n");
    expect(stored).not.toMatch(/Demo@1234|123456|face|template/i);
  });
});
