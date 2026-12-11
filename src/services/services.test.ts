import { afterEach, describe, expect, it, vi } from "vitest";
import { httpCollection } from "@/services/api/http";
import { createCollection } from "@/services/mock/helpers";
import { services, USE_MOCK_API } from "@/services";

afterEach(() => vi.unstubAllGlobals());

describe("service selection", () => {
  it("uses the clearly separated mock services by default in development and tests", () => {
    expect(USE_MOCK_API).toBe(true);
    expect(services.auth.getDemoAccounts().length).toBeGreaterThan(0);
  });
});

describe("listPage contract", () => {
  it("API client sends the shared wire format and returns the page", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ items: [], total: 0, page: 2, pageSize: 10 }), { status: 200, headers: { "Content-Type": "application/json" } }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const page = await httpCollection<{ id: string }>("/students").listPage({ page: 2, pageSize: 10, q: "rao", filters: { status: "Active" } });
    expect(page).toEqual({ items: [], total: 0, page: 2, pageSize: 10 });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/v1/students?page=2&pageSize=10&q=rao&filter.status=Active");
    expect(init.credentials).toBe("include"); // session cookie, never a token in JS
  });

  it("API client maps HTTP errors to typed service errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ message: "No access" }), { status: 403 })),
    );
    await expect(httpCollection("/students").listPage({})).rejects.toMatchObject({ code: "FORBIDDEN", message: "No access" });
  });

  it("mock collection pages in memory with the same semantics", async () => {
    const store = Array.from({ length: 30 }, (_, i) => ({ id: `b${i}`, title: `Book ${i + 1}`, status: i % 3 === 0 ? "Issued" : "Available" }));
    const books = createCollection("books", store);
    const page = await books.listPage({ page: 2, pageSize: 5, filters: { status: "Available" }, sort: { field: "title", direction: "asc" } });
    expect(page.total).toBe(20);
    expect(page.items).toHaveLength(5);
    expect(page.items.every((b) => b.status === "Available")).toBe(true);
    // Returned rows are copies: editing them must not change the mock database.
    page.items[0]!.title = "changed";
    expect(store.some((b) => b.title === "changed")).toBe(false);
    // Existing list() is unchanged.
    expect(await books.list()).toHaveLength(30);
  });
});
