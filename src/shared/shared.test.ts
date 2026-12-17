import { describe, expect, it } from "vitest";
import type { Role } from "@/types";
import { ROLES } from "@/constants/roles";
import * as legacy from "@/lib/validation";
import { COUNTRY_CODES as legacyCountryCodes } from "@/constants";
import { PERMISSION_GROUPS, ROLE_PERMISSIONS } from "@/constants/permissions";
import {
  COUNTRY_CODES,
  MAX_PAGE_SIZE,
  ROLE_IDS,
  changePasswordSchema,
  email,
  feeAmount,
  fromSearchParams,
  indianMobile,
  loginRequestSchema,
  pageCount,
  pageQuerySchema,
  pageResponseSchema,
  paginate,
  passwordPair,
  phoneWithCountry,
  roleSchema,
  toSearchParams,
  validateFileMeta,
  PERMISSION_CATALOGUE,
  DEFAULT_ROLE_PERMISSIONS,
  ROLE_TEMPLATE_INFO,
} from "@/shared";
import { z } from "zod";

// Compile-time guard: the shared role list and the app's Role type must stay identical.
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const rolesInSync: Equal<(typeof ROLE_IDS)[number], Role> = true;

describe("shared validation primitives", () => {
  it("keeps the old @/lib/validation and @/constants imports working (re-exports)", () => {
    expect(legacy.indianMobile).toBe(indianMobile);
    expect(legacy.email).toBe(email);
    expect(typeof legacy.validateFile).toBe("function");
    expect(legacyCountryCodes).toBe(COUNTRY_CODES);
  });

  it("validates Indian mobile numbers", () => {
    expect(indianMobile.safeParse("9876543210").success).toBe(true);
    expect(indianMobile.safeParse("5876543210").success).toBe(false); // must start 6-9
    expect(indianMobile.safeParse("98765 43210").success).toBe(false);
    expect(indianMobile.safeParse("987654321").success).toBe(false);
  });

  it("validates phone numbers per country code", () => {
    expect(phoneWithCountry.safeParse({ countryCode: "+91", number: "9876543210" }).success).toBe(true);
    expect(phoneWithCountry.safeParse({ countryCode: "+65", number: "81234567" }).success).toBe(true);
    expect(phoneWithCountry.safeParse({ countryCode: "+65", number: "9876543210" }).success).toBe(false);
  });

  it("validates fee amounts in whole rupees", () => {
    expect(feeAmount.safeParse(12500).success).toBe(true);
    expect(feeAmount.safeParse(0).success).toBe(false);
    expect(feeAmount.safeParse(99.5).success).toBe(false);
    expect(feeAmount.safeParse(1_000_001).success).toBe(false);
  });

  it("requires matching strong passwords", () => {
    expect(passwordPair.safeParse({ password: "Strong@123", confirmPassword: "Strong@123" }).success).toBe(true);
    expect(passwordPair.safeParse({ password: "Strong@123", confirmPassword: "Strong@124" }).success).toBe(false);
    expect(passwordPair.safeParse({ password: "weakpass", confirmPassword: "weakpass" }).success).toBe(false);
  });

  it("checks file metadata without needing a browser File", () => {
    expect(validateFileMeta({ name: "report.pdf", size: 1024 }, ["pdf"], 10)).toBeNull();
    expect(validateFileMeta({ name: "virus.exe", size: 1024 }, ["pdf"], 10)).toMatch(/not allowed/);
    expect(validateFileMeta({ name: "big.pdf", size: 11 * 1024 * 1024 }, ["pdf"], 10)).toMatch(/larger/);
    expect(validateFileMeta({ name: "empty.pdf", size: 0 }, ["pdf"], 10)).toMatch(/empty/);
  });
});

describe("shared auth schemas", () => {
  it("matches the app's role list", () => {
    expect(rolesInSync).toBe(true);
    expect([...ROLE_IDS].sort()).toEqual(Object.keys(ROLES).sort());
    expect(ROLE_IDS).toHaveLength(14);
    expect(roleSchema.safeParse("platform_super_admin").success).toBe(true); // added in Phase 2
    expect(roleSchema.safeParse("bus_driver").success).toBe(true);
    expect(roleSchema.safeParse("owner").success).toBe(false);
  });

  it("validates login requests", () => {
    expect(loginRequestSchema.safeParse({ identifier: "a@b.in", password: "x", role: "teacher", remember: false }).success).toBe(true);
    expect(loginRequestSchema.safeParse({ identifier: "", password: "x", role: "teacher", remember: false }).success).toBe(false);
    expect(loginRequestSchema.safeParse({ identifier: "a@b.in", password: "x", role: "hacker", remember: false }).success).toBe(false);
  });

  it("rejects reusing the current password", () => {
    expect(changePasswordSchema.safeParse({ currentPassword: "Strong@123", newPassword: "Strong@123" }).success).toBe(false);
    expect(changePasswordSchema.safeParse({ currentPassword: "Old@12345", newPassword: "Strong@123" }).success).toBe(true);
  });
});

describe("pagination contract", () => {
  it("applies defaults and caps the page size", () => {
    expect(pageQuerySchema.parse({})).toEqual({ page: 1, pageSize: 25 });
    expect(pageQuerySchema.safeParse({ pageSize: MAX_PAGE_SIZE + 1 }).success).toBe(false);
    expect(pageQuerySchema.safeParse({ page: 0 }).success).toBe(false);
    expect(pageQuerySchema.safeParse({ sort: { field: "name; DROP TABLE", direction: "asc" } }).success).toBe(false);
  });

  it("round-trips through the query-string wire format", () => {
    const input = {
      page: 2,
      pageSize: 50,
      q: "sharma",
      sort: { field: "name", direction: "desc" as const },
      filters: { status: "Active", grade: ["9", "10"] },
    };
    const params = toSearchParams(input);
    expect(params.toString()).toBe("page=2&pageSize=50&q=sharma&sort=name%3Adesc&filter.status=Active&filter.grade=9&filter.grade=10");
    expect(fromSearchParams(params)).toEqual(input);
  });

  it("filters, searches, sorts and slices like the server will", () => {
    const rows = [
      { id: "1", name: "Aarav", grade: 9, status: "Active" },
      { id: "2", name: "Diya", grade: 10, status: "Active" },
      { id: "3", name: "Kabir", grade: 9, status: "Inactive" },
      { id: "4", name: "aditi", grade: 10, status: "Active" },
    ];
    expect(paginate(rows, { filters: { status: "Active" } }).total).toBe(3);
    expect(paginate(rows, { filters: { grade: ["10"] } }).items.map((r) => r.id)).toEqual(["2", "4"]);
    expect(paginate(rows, { q: "KAB" }).items.map((r) => r.id)).toEqual(["3"]);
    expect(paginate(rows, { sort: { field: "name", direction: "asc" } }).items.map((r) => r.name)).toEqual(["Aarav", "aditi", "Diya", "Kabir"]);
    expect(paginate(rows, { sort: { field: "grade", direction: "desc" }, pageSize: 1 }).items[0]!.grade).toBe(10);
    const beyond = paginate(rows, { page: 5, pageSize: 2 });
    expect(beyond).toMatchObject({ items: [], total: 4, page: 5, pageSize: 2 });
    expect(pageCount(0, 25)).toBe(1);
    expect(pageCount(51, 25)).toBe(3);
  });

  it("validates paginated API responses", () => {
    const schema = pageResponseSchema(z.object({ id: z.string() }));
    expect(schema.safeParse({ items: [{ id: "a" }], total: 1, page: 1, pageSize: 25 }).success).toBe(true);
    expect(schema.safeParse({ items: [{ id: 1 }], total: 1, page: 1, pageSize: 25 }).success).toBe(false);
  });
});

describe("shared permission catalogue (seeds the API)", () => {
  it("matches the web app's role permissions, permission labels and role names exactly", () => {
    for (const role of ROLE_IDS) {
      expect([...DEFAULT_ROLE_PERMISSIONS[role]].sort(), role).toEqual([...ROLE_PERMISSIONS[role]].sort());
    }
    const appLabels = PERMISSION_GROUPS.flatMap((g) => g.items.map((i) => `${i.key}|${g.group}|${i.label}`));
    const sharedLabels = PERMISSION_CATALOGUE.filter((p) => p.scope === "school").map((p) => `${p.key}|${p.group}|${p.label}`);
    expect(sharedLabels.sort()).toEqual(appLabels.sort());
    for (const [role, info] of Object.entries(ROLE_TEMPLATE_INFO)) {
      expect(info.name, role).toBe(ROLES[role as Role].label);
      expect(info.description, role).toBe(ROLES[role as Role].description);
    }
  });

  it("never gives a school role a platform permission, or the platform role a school permission", () => {
    const scope = new Map<string, string>(PERMISSION_CATALOGUE.map((p) => [p.key, p.scope]));
    for (const role of ROLE_IDS) {
      const scopes = new Set(DEFAULT_ROLE_PERMISSIONS[role].map((k) => scope.get(k)));
      if (role === "platform_super_admin") expect([...scopes]).toEqual(["platform"]);
      else expect(scopes.has("platform"), role).toBe(false);
    }
  });
});
