import type { RoleId } from "@acharya/shared";

export type Realm = "school" | "platform";

/** A school-realm session. `stage: "select_school"` exists between sign-in and choosing a school. */
export interface SchoolSession {
  realm: "school";
  stage: "select_school" | "active";
  userId: string;
  name: string;
  email: string | null;
  phone: string | null;
  /** The role chosen on the sign-in screen; every membership used must hold it. */
  role: RoleId;
  schoolId: string | null;
  schoolName: string | null;
  membershipId: string | null;
  roles: string[];
  permissions: string[];
  profileType: string | null;
  profileRef: string | null;
  /** Value of the school's permission version when `permissions` were loaded. */
  permVersion: number;
  mustChangePassword: boolean;
  remember: boolean;
  createdAt: number;
  absoluteExpiresAt: number;
  idleSecs: number;
}

/** A platform-staff session. Becomes "active" only after a TOTP (or recovery-code) check. */
export interface PlatformSession {
  realm: "platform";
  stage: "mfa_pending" | "mfa_enroll" | "active";
  staffId: string;
  name: string;
  email: string;
  platformRole: "super_admin" | "support" | "billing" | "onboarding";
  permissions: string[];
  /** Enrollment only: the new TOTP secret, AES-GCM encrypted, until the first code confirms it. */
  pendingTotpSecretEnc: string | null;
  createdAt: number;
  absoluteExpiresAt: number;
  idleSecs: number;
}

export type SessionData = SchoolSession | PlatformSession;

export interface LoadedSession<T extends SessionData = SessionData> {
  /** SHA-256 (hex) of the session id. The id itself is only ever in the cookie. */
  hash: string;
  data: T;
}
