/**
 * MOCK AUTHENTICATION — DEVELOPMENT ONLY.
 * This is not real security: credentials are checked in the browser against fixed demo accounts.
 * Phase 2 replaces this with server-side sessions (HttpOnly, Secure, SameSite cookies), password
 * hashing (Argon2id/bcrypt), rate limiting, lockout, and CSRF protection.
 * Passwords are never written to localStorage/sessionStorage or logged.
 */
import { addDays, addHours } from "date-fns";
import type { Role, SessionUser } from "@/types";
import { ServiceError, type AuthService, type DemoAccount } from "../contracts";
import { delay, denyStudentSettingsWrite } from "./helpers";
import { DEMO_IDS, staff } from "./data/db";
import { drivers } from "./data/static";
import { SCHOOL_NAME } from "@/constants";

const DEMO_PASSWORD = "Demo@1234";
export const DEMO_OTP = "123456";
const MAX_ATTEMPTS = 5;

interface MockAccount {
  user: SessionUser;
  emails: string[];
  phone: string;
  locked?: boolean;
  /** Deactivated by an administrator (demo of the account-status message). */
  disabled?: boolean;
  /** Phase 3: member of several schools; sign-in asks which one (school picker demo). */
  schools?: { id: string; name: string }[];
}

const mk = (role: Role, id: string, name: string, email: string, phone: string, extra: Partial<SessionUser> = {}): MockAccount => ({
  user: { id, name, email, phone, role, schoolId: "sch_sps", schoolName: SCHOOL_NAME, ...extra },
  emails: [email.toLowerCase()],
  phone,
});

const staffName = (role: string, fallback: string) => staff.find((s) => s.role === role)?.name ?? fallback;

const ACCOUNTS: MockAccount[] = [
  // Platform operator: not attached to any school (schoolId "platform").
  mk("platform_super_admin", "usr_platform", "Nandini Rao", "platform@sms.example", "9000000011", { schoolId: "platform", schoolName: "School Management System Platform" }),
  mk("student", "usr_student", "Aarav Sharma", "aarav.sharma@students.springdale.example", "9123456780", { profileId: DEMO_IDS.student }),
  mk("parent", "usr_parent", "Rajesh Sharma", "rajesh.sharma@example.com", "9876543210", { childIds: [DEMO_IDS.student, DEMO_IDS.sibling] }),
  mk("teacher", "usr_teacher", "Priya Venkatesh", "priya.venkatesh@springdale.example", "9849012345", { profileId: DEMO_IDS.teacher }),
  mk("super_admin", "usr_super_admin", "Vikram Reddy", "superadmin@springdale.example", "9000000001"),
  mk("school_admin", "usr_school_admin", staffName("School Administrator", "Anjali Menon"), "admin@springdale.example", "9000000002"),
  mk("principal", "usr_principal", "Dr. Meenakshi Raghavan", "principal@springdale.example", "9000000003"),
  mk("vice_principal", "usr_vice_principal", staffName("Vice Principal", "Suresh Kulkarni"), "vp@springdale.example", "9000000004"),
  mk("accountant", "usr_accountant", staffName("Accountant", "Ramesh Gupta"), "accounts@springdale.example", "9000000005"),
  mk("hr_manager", "usr_hr_manager", staffName("HR Manager", "Lakshmi Iyer"), "hr@springdale.example", "9000000006"),
  mk("librarian", "usr_librarian", staffName("Librarian", "Usha Nair"), "library@springdale.example", "9000000007"),
  mk("transport_manager", "usr_transport_manager", staffName("Transport Manager", "Ganesh Naidu"), "transport@springdale.example", "9000000008"),
  mk("receptionist", "usr_receptionist", staffName("Receptionist", "Pooja Das"), "frontdesk@springdale.example", "9000000009"),
  // Linked to driver drv_3, who drives bus veh_3 on route rt_03.
  mk("bus_driver", "usr_bus_driver", drivers[2]?.name ?? "Demo Driver", "driver@springdale.example", "9000000010", { profileId: "drv_3" }),
  // Deactivated account to demonstrate the account-status message.
  { ...mk("receptionist", "usr_disabled", "Deactivated Demo User", "inactive@springdale.example", "9000000098"), disabled: true },
  // Pre-locked account to demonstrate the locked state.
  { ...mk("teacher", "usr_locked", "Locked Demo Teacher", "locked@springdale.example", "9000000099", { profileId: DEMO_IDS.teacher }), locked: true },
  // Phase 3 school-picker demo: one teacher in two schools (sign in as Teacher with Demo@1234).
  // Not in the demo-account list. The second school shows the same mock data.
  {
    ...mk("teacher", "usr_multi_school", "Kavya Reddy", "multischool@springdale.example", "9000000097", { profileId: DEMO_IDS.teacher }),
    schools: [
      { id: "sch_sps", name: SCHOOL_NAME },
      { id: "sch_gvps", name: "Green Valley Public School" },
    ],
  },
];

/** Mock only: the signed-in account waiting for (or holding) a school choice. */
let pickerAccount: MockAccount | null = null;

const failedAttempts = new Map<string, number>();
const otpRequests = new Map<string, { otp: string; expires: number }>();
const resetTokens = new Map<string, string>();

function findAccount(identifier: string) {
  const id = identifier.trim().toLowerCase();
  const digits = id.replace(/\D/g, "");
  return ACCOUNTS.find((a) => a.emails.includes(id) || (digits.length >= 10 && digits.endsWith(a.phone)));
}

function mask(identifier: string) {
  if (identifier.includes("@")) {
    const [u, d] = identifier.split("@");
    return `${u!.slice(0, 2)}${"•".repeat(Math.max(2, u!.length - 2))}@${d}`;
  }
  const digits = identifier.replace(/\D/g, "").slice(-10);
  return `+91 ••••• •${digits.slice(-4)}`;
}

export const mockAuthService: AuthService = {
  async login({ identifier, password, role, remember }) {
    await delay(700, 1100);
    const acct = findAccount(identifier);
    if (!acct) throw new ServiceError("INVALID_CREDENTIALS", "The email/phone or password is incorrect.");
    if (acct.locked) throw new ServiceError("ACCOUNT_LOCKED", "This account is locked after too many failed attempts.");
    if (password !== DEMO_PASSWORD) {
      const n = (failedAttempts.get(acct.user.id) ?? 0) + 1;
      failedAttempts.set(acct.user.id, n);
      if (n >= MAX_ATTEMPTS) {
        acct.locked = true;
        throw new ServiceError("ACCOUNT_LOCKED", "Too many failed attempts. Your account has been locked.");
      }
      throw new ServiceError("INVALID_CREDENTIALS", "The email/phone or password is incorrect.", { attemptsLeft: MAX_ATTEMPTS - n });
    }
    if (acct.disabled) throw new ServiceError("ACCOUNT_DISABLED", "This account has been deactivated by your administrator. Contact your school office (or the platform team) to restore access.");
    if (acct.user.role !== role) {
      throw new ServiceError("ROLE_MISMATCH", "This account is not registered for the selected role.", { actualRole: acct.user.role });
    }
    failedAttempts.delete(acct.user.id);
    if (acct.schools && acct.schools.length > 1) {
      pickerAccount = acct;
      return {
        user: { ...structuredClone(acct.user), schoolId: "", schoolName: undefined },
        sessionId: `mock_${crypto.randomUUID()}`,
        expiresAt: (remember ? addDays(new Date(), 7) : addHours(new Date(), 8)).toISOString(),
        requiresSchoolSelection: true,
        schools: acct.schools.map((x) => ({ ...x })),
      };
    }
    pickerAccount = null;
    return {
      user: structuredClone(acct.user),
      sessionId: `mock_${crypto.randomUUID()}`,
      expiresAt: (remember ? addDays(new Date(), 7) : addHours(new Date(), 8)).toISOString(),
    };
  },
  async logout() {
    await delay(200, 400);
    pickerAccount = null;
  },
  async selectSchool(schoolId) {
    await delay(300, 500);
    const school = pickerAccount?.schools?.find((x) => x.id === schoolId);
    if (!pickerAccount || !school) throw new ServiceError("NOT_FOUND", "School not found.");
    return {
      user: { ...structuredClone(pickerAccount.user), schoolId: school.id, schoolName: school.name },
      sessionId: `mock_${crypto.randomUUID()}`,
      expiresAt: addHours(new Date(), 8).toISOString(),
    };
  },
  // The mock platform account signs in without a second factor (development only).
  async verifySecondFactor() {
    throw new ServiceError("UNKNOWN", "Two-factor sign-in is only used with the real API.");
  },
  async completeTotpEnrollment() {
    throw new ServiceError("UNKNOWN", "Two-factor sign-in is only used with the real API.");
  },
  async requestPasswordReset(identifier) {
    await delay(600, 900);
    // Respond the same way whether or not the account exists (prevents account enumeration).
    otpRequests.set(identifier.trim().toLowerCase(), { otp: DEMO_OTP, expires: Date.now() + 10 * 60_000 });
    return { maskedDestination: mask(identifier), channel: identifier.includes("@") ? "Email" : "SMS", resendAfterSecs: 30 };
  },
  async verifyOtp(identifier, otp) {
    await delay(500, 800);
    const req = otpRequests.get(identifier.trim().toLowerCase());
    if (!req || Date.now() > req.expires) throw new ServiceError("OTP_EXPIRED", "This code has expired. Request a new one.");
    if (otp !== req.otp) throw new ServiceError("INVALID_OTP", "The verification code is incorrect.");
    const token = crypto.randomUUID();
    resetTokens.set(token, identifier);
    return { resetToken: token };
  },
  async resetPassword(resetToken) {
    await delay(600, 900);
    const identifier = resetTokens.get(resetToken);
    if (!identifier) throw new ServiceError("SESSION_EXPIRED", "Your reset link has expired. Start again.");
    resetTokens.delete(resetToken);
    const acct = findAccount(identifier);
    if (acct) { acct.locked = false; failedAttempts.delete(acct.user.id); }
    // Mock: the demo password stays Demo@1234 so other demo users are not affected.
  },
  async changePassword(currentPassword) {
    await delay(600, 900);
    denyStudentSettingsWrite();
    if (currentPassword !== DEMO_PASSWORD) throw new ServiceError("VALIDATION", "Your current password is incorrect.");
  },
  getDemoAccounts(): DemoAccount[] {
    return ACCOUNTS.filter((a) => (!a.locked || a.user.id === "usr_locked") && !a.schools).map((a) => ({ role: a.user.role, name: a.user.name, identifier: a.user.email, password: DEMO_PASSWORD }));
  },
};
