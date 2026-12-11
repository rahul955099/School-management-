import pino from "pino";

/**
 * Structured JSON logs. Secrets and personal data are redacted by key: never log cookies,
 * tokens, passwords, OTPs or full identifiers. Not a substitute for the audit log.
 */
export const logger = pino({
  level: process.env.LOG_LEVEL ?? (process.env.NODE_ENV === "test" ? "silent" : "info"),
  base: { service: "acharya-api" },
  redact: {
    paths: [
      "*.password", "*.newPassword", "*.currentPassword", "*.otp", "*.code", "*.token", "*.resetToken",
      "*.cookie", "*.authorization", "*.secret", "*.totpSecret", "*.recoveryCode",
      "req.headers.cookie", "req.headers.authorization", 'req.headers["x-csrf-token"]', 'req.headers["x-status-token"]',
    ],
    censor: "[redacted]",
  },
});
