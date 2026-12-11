import type { Request, Response } from "express";
import { hmac, safeEqual } from "../security/crypto";
import type { Realm } from "./types";

/**
 * Host-only cookies (`__Host-` prefix: Secure, Path=/, no Domain), one per portal, so the
 * school portal (app.aiacharya.com) and the platform console (platform.aiacharya.com) never
 * share a session. HttpOnly: page scripts can never read the session id.
 */
export const SESSION_COOKIE: Record<Realm, string> = { school: "__Host-acharya_sid", platform: "__Host-acharya_psid" };
/** Readable by the web app (src/services/api/http.ts) and echoed in X-CSRF-Token. */
export const CSRF_COOKIE = "XSRF-TOKEN";
export const CSRF_HEADER = "x-csrf-token";

export function readSessionId(req: Request, realm: Realm): string | undefined {
  const v = (req.cookies as Record<string, string> | undefined)?.[SESSION_COOKIE[realm]];
  return typeof v === "string" ? v : undefined;
}

export function setSessionCookies(res: Response, realm: Realm, id: string, hash: string, secret: string, persistentUntil: number | null) {
  const maxAge = persistentUntil ? Math.max(0, persistentUntil - Date.now()) : undefined;
  res.cookie(SESSION_COOKIE[realm], id, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge });
  res.cookie(CSRF_COOKIE, csrfToken(secret, realm, hash), { httpOnly: false, secure: true, sameSite: "strict", path: "/", maxAge });
}

export function clearSessionCookies(res: Response, realm: Realm) {
  res.clearCookie(SESSION_COOKIE[realm], { httpOnly: true, secure: true, sameSite: "lax", path: "/" });
  res.clearCookie(CSRF_COOKIE, { httpOnly: false, secure: true, sameSite: "strict", path: "/" });
}

/** CSRF token bound to one session: HMAC(secret, realm + session hash). Rotates with the session. */
export const csrfToken = (secret: string, realm: Realm, hash: string) => hmac(secret, `csrf:${realm}:${hash}`).toString("base64url");

export function csrfValid(req: Request, secret: string, realm: Realm, hash: string): boolean {
  const sent = req.headers[CSRF_HEADER];
  return typeof sent === "string" && safeEqual(sent, csrfToken(secret, realm, hash));
}
