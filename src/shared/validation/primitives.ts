/**
 * Shared validation primitives (web, mobile and API).
 * Moved verbatim from src/lib/validation.ts, which re-exports everything here, so existing
 * imports keep working. Client-side validation is for user experience only; the backend
 * must re-validate every input with these same schemas.
 *
 * Rules for src/shared: no React, no DOM, no "@/..." app imports (enforced by ESLint).
 */
import { z } from "zod";
import { isAfter, isBefore, isValid, parseISO, startOfDay } from "date-fns";
import { COUNTRY_CODES } from "../constants/phone";

/** Indian mobile: exactly 10 digits, starting 6–9. */
export const INDIAN_MOBILE_RE = /^[6-9]\d{9}$/;

export const indianMobile = z
  .string()
  .trim()
  .min(1, "Mobile number is required")
  .regex(/^\d*$/, "Use digits only (no spaces, letters or symbols)")
  .length(10, "Enter exactly 10 digits")
  .regex(INDIAN_MOBILE_RE, "Indian mobile numbers start with 6, 7, 8 or 9");

export const optionalIndianMobile = z.union([z.literal(""), indianMobile]);

export const email = z.string().trim().min(1, "Email is required").max(120, "Email is too long").email("Enter a valid email address");
export const optionalEmail = z.union([z.literal(""), email]);

export const requiredText = (label: string, max = 120) =>
  z.string().trim().min(1, `${label} is required`).max(max, `${label} must be ${max} characters or fewer`);

export const personName = (label = "Name") =>
  requiredText(label, 80).regex(/^[\p{L} .'-]+$/u, `${label} can only contain letters, spaces, apostrophes and hyphens`);

/** Phone number with country code. India (+91) requires a valid 10-digit mobile. */
export const phoneWithCountry = z.object({ countryCode: z.string(), number: z.string().trim() }).superRefine((v, ctx) => {
  if (!v.number) return ctx.addIssue({ code: "custom", path: ["number"], message: "Mobile number is required" });
  if (!/^\d+$/.test(v.number)) return ctx.addIssue({ code: "custom", path: ["number"], message: "Use digits only (no spaces, letters or symbols)" });
  const cc = COUNTRY_CODES.find((c) => c.code === v.countryCode);
  if (!cc) return ctx.addIssue({ code: "custom", path: ["countryCode"], message: "Select a country code" });
  if (v.number.length !== cc.digits) return ctx.addIssue({ code: "custom", path: ["number"], message: `Enter exactly ${cc.digits} digits for ${cc.country}` });
  if (cc.code === "+91" && !INDIAN_MOBILE_RE.test(v.number))
    ctx.addIssue({ code: "custom", path: ["number"], message: "Indian mobile numbers start with 6, 7, 8 or 9" });
});

export const PASSWORD_RULES = [
  { id: "len", label: "At least 8 characters", test: (p: string) => p.length >= 8 },
  { id: "upper", label: "One uppercase letter", test: (p: string) => /[A-Z]/.test(p) },
  { id: "lower", label: "One lowercase letter", test: (p: string) => /[a-z]/.test(p) },
  { id: "digit", label: "One number", test: (p: string) => /\d/.test(p) },
  { id: "symbol", label: "One special character", test: (p: string) => /[^A-Za-z0-9]/.test(p) },
] as const;

/** 0–4 strength score with a label, used by the strength meter. */
export function passwordStrength(p: string) {
  if (!p) return { score: 0, label: "Enter a password" };
  const passed = PASSWORD_RULES.filter((r) => r.test(p)).length;
  let score = Math.max(0, passed - 1);
  if (p.length >= 12 && passed >= 4) score = 4;
  if (/(.)\1{2,}/.test(p) || /^(password|12345678|qwerty)/i.test(p)) score = Math.min(score, 1);
  return { score, label: ["Very weak", "Weak", "Fair", "Good", "Strong"][score]! };
}

export const newPassword = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(64, "Password must be 64 characters or fewer")
  .refine((p) => /[A-Z]/.test(p), "Add at least one uppercase letter")
  .refine((p) => /[a-z]/.test(p), "Add at least one lowercase letter")
  .refine((p) => /\d/.test(p), "Add at least one number")
  .refine((p) => /[^A-Za-z0-9]/.test(p), "Add at least one special character");

/** New password + confirmation, with matching check. */
export const passwordPair = z
  .object({ password: newPassword, confirmPassword: z.string().min(1, "Please confirm your password") })
  .refine((v) => v.password === v.confirmPassword, { path: ["confirmPassword"], message: "Passwords do not match" });

export const dateString = (label = "Date") =>
  z
    .string()
    .min(1, `${label} is required`)
    .refine((v) => isValid(parseISO(v)), `Enter a valid ${label.toLowerCase()}`);

export const futureDate = (label = "Date") => dateString(label).refine((v) => !isBefore(parseISO(v), startOfDay(new Date())), `${label} cannot be in the past`);

export const pastDate = (label = "Date") => dateString(label).refine((v) => !isAfter(parseISO(v), new Date()), `${label} cannot be in the future`);

export const intInRange = (label: string, min: number, max: number) =>
  z
    .number({ error: `${label} must be a number` })
    .int(`${label} must be a whole number`)
    .min(min, `${label} must be at least ${min}`)
    .max(max, `${label} must be at most ${max}`);

/** Fee amount in whole rupees: positive, max ₹10,00,000 per entry. */
export const feeAmount = z
  .number({ error: "Enter an amount" })
  .positive("Amount must be greater than ₹0")
  .max(1_000_000, "Amount cannot exceed ₹10,00,000")
  .refine((v) => Number.isInteger(v), "Use whole rupees (no paise)");

/** Login identifier: email, or a 10-digit Indian mobile number. */
export const loginIdentifier = z.string().trim().min(1, "Enter your email or mobile number");

export const otpCode = z.string().regex(/^\d{6}$/, "Enter the 6-digit code");

/** Platform-neutral file check (name + size). The web wrapper validateFile() passes a File. */
export function validateFileMeta(file: { name: string; size: number }, allowedExt: readonly string[], maxMb: number): string | null {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!allowedExt.includes(ext)) return `.${ext || "?"} files are not allowed`;
  if (file.size > maxMb * 1024 * 1024) return `File is larger than ${maxMb} MB`;
  if (file.size === 0) return "File is empty";
  return null;
}
