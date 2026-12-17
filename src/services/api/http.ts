import { ServiceError, type CollectionService, type ServiceErrorCode } from "../contracts";
import { toSearchParams } from "@/shared/schemas/pagination";
import type { Paginated } from "@/types";

/**
 * HTTP client for Phase 2.
 * - Sessions: the server sets an HttpOnly, Secure, SameSite cookie; we send it with credentials: "include".
 *   The frontend never reads or stores tokens.
 * - CSRF: the server sets a readable `XSRF-TOKEN` cookie; we echo it in `X-CSRF-Token` on unsafe methods.
 * - Tenant isolation is enforced by the server from the session — never from a client-supplied id.
 */
const BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "/api/v1";

function csrfToken() {
  return document.cookie.split("; ").find((c) => c.startsWith("XSRF-TOKEN="))?.split("=")[1];
}

const STATUS_CODES: Record<number, ServiceErrorCode> = { 400: "VALIDATION", 401: "SESSION_EXPIRED", 403: "FORBIDDEN", 404: "NOT_FOUND", 409: "CONFLICT", 422: "VALIDATION", 423: "ACCOUNT_LOCKED", 429: "RATE_LIMITED" };

export async function http<T>(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined && !(body instanceof FormData)) headers["Content-Type"] = "application/json";
  if (method !== "GET") {
    const t = csrfToken();
    if (t) headers["X-CSRF-Token"] = decodeURIComponent(t);
  }
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, { method, headers, credentials: "include", signal, body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body) });
  } catch {
    throw new ServiceError("NETWORK", "Unable to reach the server. Check your connection.");
  }
  if (!res.ok) {
    let payload: { code?: ServiceErrorCode; message?: string; details?: Record<string, unknown> } = {};
    try { payload = await res.json(); } catch { /* non-JSON error body */ }
    if (res.status === 401) window.dispatchEvent(new CustomEvent("sms:session-expired"));
    // details carries e.g. attemptsLeft, actualRole, lockedUntil, retryAfterSecs and field errors.
    throw new ServiceError(payload.code ?? STATUS_CODES[res.status] ?? "UNKNOWN", payload.message ?? `Request failed (${res.status})`, payload.details);
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

export const get = <T,>(p: string) => http<T>("GET", p);
export const post = <T,>(p: string, b?: unknown) => http<T>("POST", p, b ?? {});
export const patch = <T,>(p: string, b: unknown) => http<T>("PATCH", p, b);
export const put = <T,>(p: string, b: unknown) => http<T>("PUT", p, b);
export const del = (p: string) => http<void>("DELETE", p);
export const qs = (params: Record<string, string | number | undefined | string[]>) => {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined) (Array.isArray(v) ? v : [v]).forEach((x) => u.append(k, String(x)));
  const s = u.toString();
  return s ? `?${s}` : "";
};

export function httpCollection<T extends { id: string }>(path: string): CollectionService<T> {
  return {
    list: () => get<T[]>(path),
    listPage: (query) => get<Paginated<T>>(`${path}?${toSearchParams(query)}`),
    get: (id) => get<T>(`${path}/${id}`),
    create: (input) => post<T>(path, input),
    update: (id, p) => patch<T>(`${path}/${id}`, p),
    remove: (id) => del(`${path}/${id}`),
  };
}

/** Server-sent events stream reader for AI token streaming. */
export async function streamText(path: string, body: unknown, onToken?: (partial: string) => void, signal?: AbortSignal) {
  const res = await fetch(`${BASE_URL}${path}`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json", Accept: "text/event-stream", "X-CSRF-Token": decodeURIComponent(csrfToken() ?? "") }, body: JSON.stringify(body), signal });
  if (!res.ok || !res.body) throw new ServiceError("UNKNOWN", `Assistant request failed (${res.status})`);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    for (const line of decoder.decode(value, { stream: true }).split("\n")) {
      if (line.startsWith("data: ") && line !== "data: [DONE]") {
        text += (JSON.parse(line.slice(6)) as { delta: string }).delta;
        onToken?.(text);
      }
    }
  }
  return text;
}
