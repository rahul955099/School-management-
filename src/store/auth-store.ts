import { create } from "zustand";
import type { SessionUser } from "@/types";
import type { LoginResult } from "@/services";

/**
 * Client session state.
 * Stores ONLY non-secret profile data plus an opaque mock session id and expiry — never passwords
 * or real tokens. "Remember me" keeps it in localStorage; otherwise sessionStorage (cleared when
 * the browser closes). In Phase 2 the authoritative session is an HttpOnly cookie and this store
 * is hydrated from GET /me instead.
 */
const KEY = "acharya-session";

interface PersistedSession {
  user: SessionUser;
  sessionId: string;
  expiresAt: string;
  remember: boolean;
}

interface AuthState {
  session: PersistedSession | null;
  status: "authenticated" | "anonymous" | "expired";
  setSession: (result: LoginResult, remember: boolean) => void;
  updateUser: (patch: Partial<SessionUser>) => void;
  clear: (reason?: "logout" | "expired") => void;
  checkExpiry: () => boolean;
}

function load(): PersistedSession | null {
  try {
    const raw = localStorage.getItem(KEY) ?? sessionStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as PersistedSession;
    if (!s?.user?.role || !s.expiresAt) return null;
    return s;
  } catch {
    return null;
  }
}

function save(s: PersistedSession | null) {
  localStorage.removeItem(KEY);
  sessionStorage.removeItem(KEY);
  if (s) (s.remember ? localStorage : sessionStorage).setItem(KEY, JSON.stringify(s));
}

const initial = load();
const initiallyExpired = !!initial && new Date(initial.expiresAt) < new Date();

export const useAuthStore = create<AuthState>((set, get) => ({
  session: initiallyExpired ? null : initial,
  status: initial ? (initiallyExpired ? "expired" : "authenticated") : "anonymous",
  setSession: (result, remember) => {
    const s: PersistedSession = { user: result.user, sessionId: result.sessionId, expiresAt: result.expiresAt, remember };
    save(s);
    set({ session: s, status: "authenticated" });
  },
  updateUser: (patch) => {
    const s = get().session;
    if (!s) return;
    const next = { ...s, user: { ...s.user, ...patch } };
    save(next);
    set({ session: next });
  },
  clear: (reason = "logout") => {
    save(null);
    set({ session: null, status: reason === "expired" ? "expired" : "anonymous" });
  },
  checkExpiry: () => {
    const s = get().session;
    if (s && new Date(s.expiresAt) < new Date()) {
      get().clear("expired");
      return true;
    }
    return false;
  },
}));
if (initiallyExpired) save(null);

export const useUser = () => useAuthStore((s) => s.session?.user ?? null);
/** For use inside authenticated layouts where a user is guaranteed. */
export const useRequiredUser = () => {
  const u = useUser();
  if (!u) throw new Error("useRequiredUser called outside an authenticated route");
  return u;
};
