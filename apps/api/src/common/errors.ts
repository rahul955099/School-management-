/**
 * Error contract shared with apps/web (src/services/api/http.ts): JSON `{ code, message, details?, requestId }`.
 * Codes are the frontend's ServiceErrorCode values, plus RATE_LIMITED (429).
 */
export type ErrorCode =
  | "INVALID_CREDENTIALS"
  | "ACCOUNT_LOCKED"
  | "ACCOUNT_DISABLED"
  | "ROLE_MISMATCH"
  | "INVALID_OTP"
  | "OTP_EXPIRED"
  | "SESSION_EXPIRED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "VALIDATION"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "UNKNOWN";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: ErrorCode,
    message: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const Errors = {
  validation: (message = "Some fields are invalid", details?: Record<string, unknown>) => new ApiError(400, "VALIDATION", message, details),
  unauthenticated: (message = "Your session has ended. Please sign in again.") => new ApiError(401, "SESSION_EXPIRED", message),
  forbidden: (message = "You don't have permission to do this.") => new ApiError(403, "FORBIDDEN", message),
  /** Also used for records of another school, so their existence is not revealed. */
  notFound: (message = "Not found") => new ApiError(404, "NOT_FOUND", message),
  conflict: (message: string, details?: Record<string, unknown>) => new ApiError(409, "CONFLICT", message, details),
  rateLimited: (retryAfterSecs: number) => new ApiError(429, "RATE_LIMITED", "Too many attempts. Please wait and try again.", { retryAfterSecs }),
};
