import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException } from "@nestjs/common";
import type { Request, Response } from "express";
import { ApiError, type ErrorCode } from "./errors";
import { logger } from "./logger";

const BY_STATUS: Record<number, ErrorCode> = { 400: "VALIDATION", 401: "SESSION_EXPIRED", 403: "FORBIDDEN", 404: "NOT_FOUND", 409: "CONFLICT", 413: "VALIDATION", 415: "VALIDATION", 422: "VALIDATION", 423: "ACCOUNT_LOCKED", 429: "RATE_LIMITED" };

/** Finds a PostgreSQL SQLSTATE in a Prisma / driver-adapter error, if there is one. */
function sqlState(err: unknown): string | undefined {
  const e = err as { code?: unknown; meta?: Record<string, unknown>; cause?: unknown };
  const candidates = [
    (e.meta?.driverAdapterError as { cause?: { originalCode?: string } } | undefined)?.cause?.originalCode,
    (e.cause as { originalCode?: string; code?: string } | undefined)?.originalCode,
    (e.cause as { code?: string } | undefined)?.code,
    e.meta?.code as string | undefined,
  ];
  return candidates.find((c) => typeof c === "string" && /^[0-9A-Z]{5}$/.test(c));
}

/** Every error leaves the API as `{ code, message, details?, requestId }`. Internals never do. */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const req = host.switchToHttp().getRequest<Request>();
    const res = host.switchToHttp().getResponse<Response>();
    const requestId = req.requestId;
    let status = 500;
    let body: { code: ErrorCode; message: string; details?: Record<string, unknown> } = { code: "UNKNOWN", message: "Something went wrong. Please try again." };

    if (exception instanceof ApiError) {
      status = exception.status;
      body = { code: exception.code, message: exception.message, details: exception.details };
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      body = { code: BY_STATUS[status] ?? "UNKNOWN", message: status === 404 ? "Not found" : status < 500 ? exception.message : body.message };
    } else {
      const prismaCode = (exception as { code?: string }).code;
      const state = sqlState(exception);
      if (prismaCode === "P2002" || state === "23505") {
        status = 409;
        body = { code: "CONFLICT", message: "This record already exists." };
      } else if (prismaCode === "P2025") {
        status = 404;
        body = { code: "NOT_FOUND", message: "Not found" };
      } else if (prismaCode === "P2003" || state === "23503") {
        status = 409;
        body = { code: "CONFLICT", message: "This change conflicts with related records." };
      } else if (state === "42501") {
        // Row-level security or privilege refusal: never expected from a correct request path.
        status = 403;
        body = { code: "FORBIDDEN", message: "You don't have permission to do this." };
        logger.warn({ requestId, path: req.path, sqlState: state }, "database refused an operation");
      }
    }
    if (status >= 500) logger.error({ requestId, path: req.path, err: exception }, "unhandled error");
    res.status(status).json({ ...body, requestId });
  }
}
