import { expect, test } from "@playwright/test";
import { DEMO_ACCOUNTS, login, portalOf, type DemoRole } from "./support";

/** Route protection in the UI. (Phase 3 adds the server-side enforcement these screens rely on.) */

test("signed-out visitors are sent to sign in", async ({ page }) => {
  await page.goto("/teacher/attendance");
  await page.waitForURL(/\/login$/);
  await expect(page.getByTestId("demo-mode-indicator")).toBeVisible();
});

test("a student cannot open the admin portal", async ({ page }) => {
  await login(page, "student");
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "You don't have access to this page" })).toBeVisible();
});

test("an accountant cannot open user management, even by URL", async ({ page }) => {
  await login(page, "accountant");
  await expect(
    page
      .getByRole("navigation", { name: "Main navigation" })
      .first()
      .getByRole("link", { name: /Users & Access/ }),
  ).toHaveCount(0);
  await page.goto("/admin/users");
  await expect(page.getByRole("heading", { name: "You don't have access to this page" })).toBeVisible();
});

test("a librarian cannot open fees by URL", async ({ page }) => {
  await login(page, "librarian");
  await page.goto("/admin/fees");
  await expect(page.getByRole("heading", { name: "You don't have access to this page" })).toBeVisible();
});

test("unknown addresses show the not-found page", async ({ page }) => {
  await page.goto("/this-page-does-not-exist");
  await expect(page.getByRole("heading", { name: "We couldn't find that page" })).toBeVisible();
});

test("wrong password is rejected and the password field is cleared", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("radio", { name: /^Teacher/ }).click();
  await page.getByLabel("Email address").fill("priya.venkatesh@springdale.example");
  await page.getByRole("textbox", { name: "Password", exact: true }).fill("not-the-password");
  await page.getByRole("button", { name: /^Sign in as/ }).click();
  await expect(page.getByText("Sign-in failed")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Password", exact: true })).toHaveValue("");
  await expect(page).toHaveURL(/\/login$/);
});

test("sign out ends the session and protects the portal again", async ({ page }) => {
  await login(page, "parent");
  await page.getByRole("button", { name: /^Open profile menu/ }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL(/\/login$/);
  await page.goto("/parent");
  await page.waitForURL(/\/login$/);
  // No password is ever kept in browser storage.
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
  expect(stored).not.toContain("Demo@1234");
});

// ---------------- Phase 2: platform and driver portals ----------------

const DENIED = "You don't have access to this page";

test("all 14 roles can sign in and land on their own portal", async ({ page }) => {
  test.setTimeout(240_000);
  for (const role of Object.keys(DEMO_ACCOUNTS) as DemoRole[]) {
    await test.step(role, async () => {
      await page.context().clearCookies();
      await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }).catch(() => undefined);
      await login(page, role);
      await expect(page).toHaveURL(new RegExp(`/${portalOf(role)}$`));
    });
  }
});

test("Platform Super Admin opens /platform, and cannot open school records", async ({ page }) => {
  await login(page, "platform_super_admin");
  await expect(page).toHaveURL(/\/platform$/);
  for (const path of ["/admin", "/admin/students", "/teacher/students", "/student"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: DENIED }), path).toBeVisible();
  }
  await expect(page.getByText("Platform Super Admin", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Go to my dashboard" }).click();
  await expect(page).toHaveURL(/\/platform$/);
});

test("School Owner / Super Admin opens /admin and is blocked from the platform", async ({ page }) => {
  await login(page, "super_admin");
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto("/platform");
  await expect(page.getByRole("heading", { name: DENIED })).toBeVisible();
  await page.goto("/platform/schools");
  await expect(page.getByRole("heading", { name: DENIED })).toBeVisible();
});

test("a teacher cannot open the platform portal", async ({ page }) => {
  await login(page, "teacher");
  await page.goto("/platform");
  await expect(page.getByRole("heading", { name: DENIED })).toBeVisible();
});

test("Bus Driver opens /driver and cannot open student academic records", async ({ page }) => {
  await login(page, "bus_driver");
  await expect(page).toHaveURL(/\/driver$/);
  for (const path of ["/admin/students", "/teacher/students", "/student", "/student/subjects", "/parent/performance", "/admin/transport", "/platform"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: DENIED }), path).toBeVisible();
  }
});

test("a deactivated account explains why it can't sign in", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("radio", { name: /School Staff/ }).click();
  await page.getByLabel("Staff role").selectOption({ label: "Receptionist" });
  await page.getByLabel("Email address").fill("inactive@springdale.example");
  await page.getByRole("textbox", { name: "Password", exact: true }).fill("Demo@1234");
  await page.getByRole("button", { name: /^Sign in as/ }).click();
  await expect(page.getByText("Account deactivated")).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});

test("the role picker works with the keyboard", async ({ page }) => {
  await page.goto("/login");
  const student = page.getByRole("radio", { name: /^Student/ });
  await student.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: /^Parent/ })).toBeFocused();
  await expect(page.getByRole("radio", { name: /^Parent/ })).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("radio", { name: /^Platform Admin/ })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("button", { name: "Sign in as Platform Super Admin" })).toBeVisible();
});

test("the driver signs out after confirming, and no password is stored", async ({ page }) => {
  await login(page, "bus_driver");
  await page.getByRole("button", { name: /^Open profile menu/ }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page.getByRole("alertdialog", { name: "Sign out of School Management System?" })).toBeVisible();
  await page.getByRole("alertdialog").getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL(/\/login$/);
  await page.goto("/driver");
  await page.waitForURL(/\/login$/);
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
  expect(stored).not.toContain("Demo@1234");
});
