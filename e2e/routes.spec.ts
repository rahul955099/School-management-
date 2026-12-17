import { expect, test } from "@playwright/test";
import { DEMO_ACCOUNTS, expectHealthyPage, horizontalOverflow, login, navLinks, portalOf, trackErrors, type DemoRole } from "./support";

/**
 * Signs in as each of the 14 roles and opens every page in that role's menu,
 * checking each one renders (no error boundary, no uncaught errors, nothing wider than the screen).
 */
for (const role of Object.keys(DEMO_ACCOUNTS) as DemoRole[]) {
  test(`${role}: every menu page loads`, async ({ page }) => {
    const errors = trackErrors(page);
    await login(page, role);
    await expect(page.getByTestId("demo-mode-indicator")).toBeVisible();

    const links = await navLinks(page);
    expect(links.length).toBeGreaterThan(3);
    expect(links.every((l) => l.startsWith(`/${portalOf(role)}`))).toBe(true);

    for (const href of links) {
      await test.step(href, async () => {
        await page.getByRole("navigation", { name: "Main navigation" }).first().locator(`a[href="${href}"]`).click();
        await page.waitForURL((u) => u.pathname === href);
        await expectHealthyPage(page);
        expect(await horizontalOverflow(page), `horizontal overflow on ${href}`).toBe(0);
        // The demo badge stays visible on every page (it lives in the sticky top bar).
        await expect(page.getByTestId("demo-mode-indicator")).toBeVisible();
      });
    }
    expect(errors).toEqual([]);
  });
}

test("admin: student detail opens from the student list", async ({ page }) => {
  const errors = trackErrors(page);
  await login(page, "super_admin");
  await page.goto("/admin/students");
  await page
    .getByRole("button", { name: /^Actions for / })
    .first()
    .click();
  await page.getByRole("menuitem", { name: "Open full profile" }).click();
  await page.waitForURL(/\/admin\/students\/[^/]+$/);
  await expectHealthyPage(page);
  expect(errors).toEqual([]);
});

test("teacher: class and student detail pages open from their lists", async ({ page }) => {
  const errors = trackErrors(page);
  await login(page, "teacher");
  await page.goto("/teacher/classes");
  await page.locator("main a[href^='/teacher/classes/']").first().click();
  await page.waitForURL(/\/teacher\/classes\/[^/]+$/);
  await expectHealthyPage(page);
  await page.goto("/teacher/students");
  // Rows open on click or Enter (keyboard): use the keyboard path.
  const row = page.locator("main tbody tr[tabindex='0']").first();
  await row.focus();
  await page.keyboard.press("Enter");
  await page.waitForURL(/\/teacher\/students\/[^/]+$/);
  await expectHealthyPage(page);
  expect(errors).toEqual([]);
});

test("student can generate, take and submit an AI mock test", async ({ page }) => {
  const errors = trackErrors(page);
  await login(page, "student");
  await page.goto("/student/mock-tests");
  await page
    .getByRole("button", { name: /Generate|Start/ })
    .first()
    .click();
  await page.waitForURL(/\/student\/mock-tests\/take/);
  await expectHealthyPage(page);
  await page
    .getByRole("button", { name: /Submit/ })
    .first()
    .click();
  const confirm = page.getByRole("alertdialog");
  if (await confirm.isVisible().catch(() => false)) await confirm.getByRole("button", { name: /Submit/ }).click();
  await page.waitForURL(/\/student\/mock-tests\/result/);
  await expectHealthyPage(page);
  expect(errors).toEqual([]);
});
