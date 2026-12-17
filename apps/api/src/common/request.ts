import { randomUUID } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { sha256Hex } from "../security/crypto";

export interface RequestMeta {
  requestId: string;
  ip: string | null;
  userAgentHash: string | null;
}

const SAFE_ID = /^[A-Za-z0-9-]{8,64}$/;

/** Correlation id: accepted from the proxy when well-formed, otherwise generated. */
export function requestId(req: Request, res: Response, next: NextFunction) {
  const incoming = req.headers["x-request-id"];
  req.requestId = typeof incoming === "string" && SAFE_ID.test(incoming) ? incoming : randomUUID();
  res.setHeader("X-Request-Id", req.requestId);
  next();
}

export function metaOf(req: Request): RequestMeta {
  const ua = req.headers["user-agent"];
  return { requestId: req.requestId, ip: req.ip ?? null, userAgentHash: ua ? sha256Hex(ua).slice(0, 32) : null };
}
