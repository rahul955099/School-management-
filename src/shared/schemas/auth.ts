/**
 * Auth request schemas shared by web, mobile and API.
 * These describe request shapes only. They do not implement authentication: the server
 * (Phase 3+) verifies credentials with Argon2id, rate limits, OTP expiry and lockout.
 */
import { z } from "zod";
import { loginIdentifier, newPassword, otpCode } from "../validation/primitives";

/**
 * The 14 role ids. platform_super_admin runs the SaaS platform; super_admin owns ONE school.
 * Kept in sync with the app's Role type by a compile-time test (src/shared/shared.test.ts).
 */
export const ROLE_IDS = [
  "platform_super_admin",
  "super_admin",
  "school_admin",
  "principal",
  "vice_principal",
  "accountant",
  "hr_manager",
  "teacher",
  "student",
  "parent",
  "librarian",
  "transport_manager",
  "receptionist",
  "bus_driver",
] as const;

export type RoleId = (typeof ROLE_IDS)[number];

export const roleSchema = z.enum(ROLE_IDS);

export const loginRequestSchema = z.object({
  identifier: loginIdentifier,
  password: z.string().min(1, "Enter your password").max(128),
  role: roleSchema,
  remember: z.boolean(),
});

export const passwordResetRequestSchema = z.object({ identifier: loginIdentifier });
export const otpVerifySchema = z.object({ identifier: loginIdentifier, otp: otpCode });
export const passwordResetSchema = z.object({ resetToken: z.string().min(1).max(512), newPassword });
export const changePasswordSchema = z
  .object({ currentPassword: z.string().min(1, "Enter your current password").max(128), newPassword })
  .refine((v) => v.currentPassword !== v.newPassword, { path: ["newPassword"], message: "Choose a password you haven't used here" });

export type LoginRequest = z.infer<typeof loginRequestSchema>;
