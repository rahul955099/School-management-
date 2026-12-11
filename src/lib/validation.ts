/**
 * Reusable validation schemas. Client-side validation is for user experience only;
 * the backend must re-validate every input.
 *
 * The schemas now live in src/shared (the future packages/shared, used by web, mobile and API).
 * This module re-exports them so existing `@/lib/validation` imports keep working.
 */
import { validateFileMeta } from "@/shared/validation/primitives";

export * from "@/shared/validation/primitives";

/** Web wrapper: validates a browser File by extension, size and emptiness. */
export function validateFile(file: File, allowedExt: string[], maxMb: number): string | null {
  return validateFileMeta(file, allowedExt, maxMb);
}
