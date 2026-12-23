import { ServiceError, type CollectionService } from "../contracts";
import { uid } from "@/lib/utils";
import { paginate } from "@/shared/schemas/pagination";
import { useAuthStore } from "@/store/auth-store";
import type { Role, SessionUser } from "@/types";

/** Simulated network latency so loading states are visible during development. */
export async function delay(min = 220, max = 600) {
  await new Promise((r) => setTimeout(r, min + Math.random() * (max - min)));
}
/** Return copies so React Query caches never share references with the mock DB. */
export const clone = <T,>(v: T): T => structuredClone(v);

export function notFound(entity: string): never {
  throw new ServiceError("NOT_FOUND", `${entity} not found`);
}

/** Generic in-memory CRUD over an array (mutated in place so all services see changes). */
export function createCollection<T extends { id: string }>(name: string, store: T[], prefix = name.slice(0, 3)): CollectionService<T> {
  return {
    async list() {
      await delay();
      return clone(store);
    },
    async listPage(query) {
      await delay();
      return clone(paginate(store, query));
    },
    async get(id) {
      await delay(120, 300);
      const item = store.find((x) => x.id === id);
      if (!item) notFound(name);
      return clone(item);
    },
    async create(input) {
      await delay(300, 700);
      const item = { ...(input as object), id: uid(prefix) } as T;
      store.unshift(item);
      return clone(item);
    },
    async update(id, patch) {
      await delay(300, 650);
      const idx = store.findIndex((x) => x.id === id);
      if (idx < 0) notFound(name);
      store[idx] = { ...store[idx]!, ...patch, id };
      return clone(store[idx]!);
    },
    async remove(id) {
      await delay(300, 600);
      const idx = store.findIndex((x) => x.id === id);
      if (idx < 0) notFound(name);
      store.splice(idx, 1);
    },
  };
}

/**
 * Student Settings are view-only: a student may read but not change their profile, contact details,
 * password or notification preferences. Simulates the server-side rule; DEVELOPMENT ONLY.
 */
export function denyStudentSettingsWrite(user?: Pick<SessionUser, "role"> | null): void {
  const caller = user ?? useAuthStore.getState().session?.user;
  if (caller?.role === "student") {
    throw new ServiceError("FORBIDDEN", "Students can view these settings but not change them. Please contact the school office.");
  }
}

/**
 * Simulates the server-side authorization a real backend performs on every request:
 * resolves the caller from the (mock) session and rejects roles that may not call the method.
 * DEVELOPMENT ONLY — the authoritative check belongs on the server.
 */
export function requireCaller(...roles: Role[]): SessionUser {
  const user = useAuthStore.getState().session?.user;
  if (!user) throw new ServiceError("SESSION_EXPIRED", "Your session has ended. Sign in again.");
  if (!roles.includes(user.role)) throw new ServiceError("FORBIDDEN", "Your role does not have access to this resource.");
  return user;
}
