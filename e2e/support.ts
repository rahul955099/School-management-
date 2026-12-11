import { expect, type Page } from "@playwright/test";

/**
 * DEVELOPMENT-ONLY demo accounts of the in-browser mock auth (src/services/mock/auth.ts).
 * They exist only in mock mode, guard no real data, and the API build returns no demo accounts.
 */
export const DEMO_PASSWORD = "Demo@1234";
export const DEMO_ACCOUNTS = {
  student: "aarav.sharma@students.aiacharya.edu.in",
  parent: "rajesh.sharma@example.com",
  teacher: "priya.venkatesh@aiacharya.edu.in",
  super_admin: "superadmin@aiacharya.edu.in",
  school_admin: "admin@aiacharya.edu.in",
  principal: "principal@aiacharya.edu.in",
  vice_principal: "vp@aiacharya.edu.in",
  accountant: "accounts@aiacharya.edu.in",
  hr_manager: "hr@aiacharya.edu.in",
  librarian: "library@aiacharya.edu.in",
  transport_manager: "transport@aiacharya.edu.in",
  receptionist: "frontdesk@aiacharya.edu.in",
  platform_super_admin: "platform@aiacharya.app",
  bus_driver: "driver@aiacharya.edu.in",
} as const;
export type DemoRole = keyof typeof DEMO_ACCOUNTS;

const STAFF_LABEL: Partial<Record<DemoRole, string>> = {
  super_admin: "School Owner / Super Admin",
  school_admin: "School Administrator",
  principal: "Principal",
  vice_principal: "Vice Principal",
  accountant: "Accountant",
  hr_manager: "HR Manager",
  librarian: "Librarian",
  transport_manager: "Transport Manager",
  receptionist: "Receptionist",
};
/** The "I am a…" option for roles that are not school staff. */
const AUDIENCE: Partial<Record<DemoRole, RegExp>> = {
  student: /^Student/,
  parent: /^Parent/,
  teacher: /^Teacher/,
  bus_driver: /^Bus driver/,
  platform_super_admin: /^Platform team/,
};
export type Portal = "student" | "parent" | "teacher" | "admin" | "platform" | "driver";
export const portalOf = (role: DemoRole): Portal =>
  role in STAFF_LABEL ? "admin" : role === "platform_super_admin" ? "platform" : role === "bus_driver" ? "driver" : (role as Portal);

/** Signs in through the real login form, exactly as a user would. */
export async function login(page: Page, role: DemoRole) {
  await page.goto("/login");
  const staff = STAFF_LABEL[role];
  await page.getByRole("radio", { name: staff ? /School staff/ : AUDIENCE[role]! }).click();
  if (staff) await page.getByLabel("Staff role").selectOption({ label: staff });
  await page.getByLabel("Email address").fill(DEMO_ACCOUNTS[role]);
  await page.getByRole("textbox", { name: "Password", exact: true }).fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: /^Sign in as/ }).click();
  await page.waitForURL(new RegExp(`/${portalOf(role)}$`));
  // The dev server compiles each portal's code on its first request, which can take longer than the
  // default wait when several browsers start at once. Later pages use the normal timeout.
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible({ timeout: 60_000 });
}

/** Collects uncaught page errors and console errors so a test can assert there were none. */
export function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !/Download the React DevTools|favicon/.test(m.text())) errors.push(`console: ${m.text()}`);
  });
  return errors;
}

/** Waits for the page's loading skeletons to settle, then checks it rendered without the error boundary. */
export async function expectHealthyPage(page: Page) {
  // A compile/runtime error in development shows Vite's overlay instead of the page.
  await expect(page.locator("vite-error-overlay")).toHaveCount(0);
  await expect(page.locator("[aria-busy='true'][aria-label='Loading']")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  await expect(page.getByText(/^Something went wrong$|^We couldn't find that page$|^You don't have access to this page$/)).toHaveCount(0);
}

/** Horizontal overflow in pixels (0 = nothing sticks out of the viewport). */
export const horizontalOverflow = (page: Page) => page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth));

/** Every link in the main navigation (the sidebar on desktop). */
export async function navLinks(page: Page) {
  return page
    .getByRole("navigation", { name: "Main navigation" })
    .first()
    .getByRole("link")
    .evaluateAll((els) => els.map((e) => (e as HTMLAnchorElement).getAttribute("href")!));
}
