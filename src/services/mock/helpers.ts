import { ServiceError, type CollectionService } from "../contracts";
import { uid } from "@/lib/utils";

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
