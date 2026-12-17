import * as React from "react";
import { describe, expect, it } from "vitest";
import type { RouteObject } from "react-router";
import { NAVIGATION } from "@/constants/navigation";
import { DRIVER_PERMISSIONS, PLATFORM_PERMISSIONS, ROLE_PERMISSIONS, SCHOOL_PERMISSIONS, can, type Permission } from "@/constants/permissions";
import { PORTAL_HOME, ROLES, ROLE_LIST, portalForRole } from "@/constants/roles";
import { PORTAL_ROUTES } from "@/app/router";
import type { Portal, Role } from "@/types";

const PORTALS: Portal[] = ["student", "parent", "teacher", "admin", "platform", "driver"];

/** Permission required by a route element wrapped in <RequirePermission>, if any. */
function routePermission(r: RouteObject): Permission | undefined {
  const el = r.element as React.ReactElement<{ permission?: Permission }> | undefined;
  return el?.props?.permission;
}
function findRoute(portal: Portal, to: string): RouteObject | undefined {
  const rel = to === `/${portal}` ? undefined : to.slice(portal.length + 2);
  return PORTAL_ROUTES[portal].find((r) => (rel === undefined ? r.index : r.path === rel));
}

describe("roles", () => {
  it("has 14 roles, each mapped to an existing portal home", () => {
    expect(ROLE_LIST).toHaveLength(14);
    for (const r of ROLE_LIST) expect(PORTAL_HOME[portalForRole(r.role)]).toMatch(/^\/(student|parent|teacher|admin|platform|driver)$/);
    expect(portalForRole("platform_super_admin")).toBe("platform");
    expect(portalForRole("super_admin")).toBe("admin");
    expect(portalForRole("bus_driver")).toBe("driver");
    expect(ROLES.super_admin.label).toBe("School Owner / Super Admin");
  });

  it("gives the school super admin every school permission and limits the others", () => {
    expect(new Set(ROLE_PERMISSIONS.super_admin)).toEqual(new Set(SCHOOL_PERMISSIONS));
    expect(can("school_admin", "permissions.manage")).toBe(false);
    expect(can("accountant", "users.manage")).toBe(false);
    expect(can("accountant", "fees.refund")).toBe(true);
    expect(can("librarian", "fees.view")).toBe(false);
    expect(can(undefined, "ai.use")).toBe(false);
  });

  it("keeps platform, school and driver permissions apart", () => {
    // Platform Super Admin: platform tools only — no school records such as students or fees.
    expect(new Set(ROLE_PERMISSIONS.platform_super_admin)).toEqual(new Set(PLATFORM_PERMISSIONS));
    for (const p of ["students.view", "attendance.view", "fees.view", "exams.manage", "transport.manage"] as const) expect(can("platform_super_admin", p)).toBe(false);
    // School Owner cannot administer the platform.
    for (const p of PLATFORM_PERMISSIONS) expect(can("super_admin", p)).toBe(false);
    // Bus driver: driver tools only.
    expect(new Set(ROLE_PERMISSIONS.bus_driver)).toEqual(new Set(DRIVER_PERMISSIONS));
    expect(can("bus_driver", "students.view")).toBe(false);
    expect(can("bus_driver", "transport.manage")).toBe(false);
    // No other role picked up platform or driver permissions.
    for (const r of ROLE_LIST.filter((x) => x.role !== "platform_super_admin" && x.role !== "bus_driver")) {
      expect(ROLE_PERMISSIONS[r.role].some((p) => p.startsWith("platform.") || p.startsWith("driver.")), r.role).toBe(false);
    }
  });
});

describe("navigation ↔ routes", () => {
  for (const portal of PORTALS) {
    it(`every ${portal} menu link points at a real route`, () => {
      const missing = NAVIGATION[portal]
        .flatMap((g) => g.items)
        .filter((i) => !findRoute(portal, i.to))
        .map((i) => i.to);
      expect(missing).toEqual([]);
    });
  }

  for (const portal of ["admin", "platform", "driver"] as const) {
    it(`${portal} menu permissions match the permission each route enforces`, () => {
      const mismatches = NAVIGATION[portal]
        .flatMap((g) => g.items)
        .map((i) => ({ to: i.to, nav: i.permission, route: routePermission(findRoute(portal, i.to)!) }))
        .filter((x) => x.nav !== x.route && x.route !== undefined);
      expect(mismatches).toEqual([]);
    });
  }

  it("the platform and driver roles can open every link in their own menus", () => {
    const problems: string[] = [];
    for (const [role, portal] of [["platform_super_admin", "platform"], ["bus_driver", "driver"]] as const) {
      for (const item of NAVIGATION[portal].flatMap((g) => g.items)) {
        const perm = routePermission(findRoute(portal, item.to)!);
        if ((item.permission && !can(role, item.permission)) || (perm && !can(role, perm))) problems.push(`${role} → ${item.to}`);
      }
    }
    expect(problems).toEqual([]);
  });

  it("no admin role sees a menu link whose route would refuse it", () => {
    const adminRoles = ROLE_LIST.filter((r) => r.portal === "admin").map((r) => r.role);
    const problems: string[] = [];
    for (const role of adminRoles) {
      for (const item of NAVIGATION.admin.flatMap((g) => g.items)) {
        const visible = !item.permission || can(role, item.permission);
        const perm = routePermission(findRoute("admin", item.to)!);
        if (visible && perm && !can(role, perm)) problems.push(`${role} → ${item.to}`);
      }
    }
    expect(problems).toEqual([]);
  });

  it("every admin role has at least a dashboard and settings", () => {
    for (const r of ROLE_LIST.filter((x) => x.portal === "admin")) {
      const items = NAVIGATION.admin.flatMap((g) => g.items).filter((i) => !i.permission || can(r.role as Role, i.permission));
      expect(
        items.map((i) => i.to),
        ROLES[r.role].label,
      ).toEqual(expect.arrayContaining(["/admin", "/admin/settings"]));
    }
  });
});
