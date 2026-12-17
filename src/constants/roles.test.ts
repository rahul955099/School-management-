import { describe, expect, it } from "vitest";
import { ROLE_FAMILIES, ROLE_LIST, ROLES, rolesInFamily } from "./roles";
import { ROLE_IDS } from "@/shared";
import { PRODUCT_NAME, SCHOOL_NAME } from ".";

describe("role families", () => {
  it("keeps all 14 roles, matching the shared role list used by the API", () => {
    expect(ROLE_LIST).toHaveLength(14);
    expect(Object.keys(ROLES).sort()).toEqual([...ROLE_IDS].sort());
  });

  it("puts every role in exactly one of the six families", () => {
    expect(ROLE_FAMILIES).toEqual(["Student", "Parent", "Teacher", "School Staff", "Bus Driver", "Platform Admin"]);
    const counted = ROLE_FAMILIES.flatMap((f) => rolesInFamily(f).map((r) => r.role));
    expect(counted.sort()).toEqual(Object.keys(ROLES).sort());
  });

  it("maps families to the expected roles and portals", () => {
    const roles = (f: (typeof ROLE_FAMILIES)[number]) => rolesInFamily(f).map((r) => r.role).sort();
    expect(roles("Student")).toEqual(["student"]);
    expect(roles("Parent")).toEqual(["parent"]);
    expect(roles("Teacher")).toEqual(["teacher"]);
    expect(roles("Bus Driver")).toEqual(["bus_driver"]);
    expect(roles("Platform Admin")).toEqual(["platform_super_admin"]);
    expect(roles("School Staff")).toEqual(
      ["accountant", "hr_manager", "librarian", "principal", "receptionist", "school_admin", "super_admin", "transport_manager", "vice_principal"],
    );
    // School Staff is exactly the admin portal; no family crosses portals.
    expect(rolesInFamily("School Staff").every((r) => r.portal === "admin")).toBe(true);
    expect(ROLE_LIST.filter((r) => r.portal === "admin")).toHaveLength(9);
  });
});

describe("branding", () => {
  it("uses the new product and demo school names", () => {
    expect(PRODUCT_NAME).toBe("School Management System");
    expect(SCHOOL_NAME).toBe("Springdale Public School");
  });
});
