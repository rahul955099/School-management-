import { expect, test, type Page } from "@playwright/test";
import { expectHealthyPage, login, trackErrors } from "./support";

/** Platform Super Admin portal (mock platform service). State lives in memory, so tests navigate with the menu, not page.goto. */

const nav = (page: Page) => page.getByRole("navigation", { name: "Main navigation" }).first();
async function open(page: Page, name: string | RegExp) {
  await nav(page).getByRole("link", { name }).click();
  await expectHealthyPage(page);
}

test("Platform Super Admin lands on the platform dashboard with its own menu", async ({ page }) => {
  const errors = trackErrors(page);
  await login(page, "platform_super_admin");
  await expect(page).toHaveURL(/\/platform$/);
  await expect(page.getByRole("heading", { name: "Platform overview", level: 1 })).toBeVisible();
  await expect(page.getByText("Mock platform service.").first()).toBeVisible();
  for (const label of ["Total schools", "Monthly revenue (sample)", "Platform users", "Subscription alerts", "Recent registrations", "Recent activity"]) {
    await expect(page.getByText(label, { exact: true }).first()).toBeVisible();
  }
  const labels = await nav(page).getByRole("link").allInnerTexts();
  expect(labels.map((l) => l.replace(/\d+\s*unread/, "").trim())).toEqual([
    "Platform Dashboard", "School Management", "School Registration Overview", "Subscription Plans", "Subscription Overview",
    "Platform Users", "Platform Analytics", "Support Management", expect.stringMatching(/^Notifications/), "Audit Logs", "Platform Settings",
  ]);
  // The AI assistant and school data are not part of this portal.
  await expect(page.getByRole("button", { name: "Open AI Acharya assistant" })).toHaveCount(0);
  await expect(page.getByText("Aarav")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("school management: filter, open details, deactivate with a reason and see it in the audit log", async ({ page }) => {
  const errors = trackErrors(page);
  await login(page, "platform_super_admin");
  await open(page, "School Management");

  await page.getByRole("button", { name: "Trial", exact: true }).click();
  await expect(page).toHaveURL(/status=Trial/);
  await expect(page.locator("main tbody tr").first().getByText("Trial", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "All", exact: true }).click();

  await page.getByPlaceholder("Search school, city or admin…").fill("Greenfield");
  await page.getByRole("link", { name: "Greenfield Public School" }).click();
  await expectHealthyPage(page);
  for (const t of ["Subscription", "Registered administrator", "Configuration summary"]) await expect(page.getByText(t, { exact: true }).first()).toBeVisible();

  await page.getByRole("button", { name: "Deactivate school" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog.getByRole("button", { name: "Deactivate school" })).toBeDisabled(); // reason required
  await dialog.getByRole("textbox").fill("Requested by the school trust");
  await dialog.getByRole("button", { name: "Deactivate school" }).click();
  await expect(page.getByText("Greenfield Public School is now inactive")).toBeVisible();
  await expect(page.getByRole("button", { name: "Activate school" })).toBeVisible();

  await open(page, "Audit Logs");
  await expect(page.getByText("Deactivated school").first()).toBeVisible();
  await expect(page.getByText(/Greenfield Public School: Requested by the school trust/).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("registration review: a note is required to reject, and approval creates a trial school", async ({ page }) => {
  const errors = trackErrors(page);
  await login(page, "platform_super_admin");
  await open(page, "School Registration Overview");
  await page.getByRole("button", { name: "Review Greenwood High" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Reject" }).click();
  await expect(dialog.getByText(/Add a note for the applicant/)).toBeVisible();
  await dialog.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText("Greenwood High: Approved")).toBeVisible();

  await open(page, "School Management");
  await page.getByPlaceholder("Search school, city or admin…").fill("Greenwood");
  await expect(page.getByRole("link", { name: "Greenwood High" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("subscription plans compare limits and switch billing frequency", async ({ page }) => {
  await login(page, "platform_super_admin");
  await open(page, "Subscription Plans");
  for (const p of ["Free trial", "Basic", "Standard", "Premium", "Enterprise"]) await expect(page.getByRole("heading", { name: p, level: 2 })).toBeVisible();
  const table = page.getByRole("table", { name: "Plan comparison" });
  await expect(table.getByRole("rowheader", { name: "AI queries / month" })).toBeVisible();
  await expect(table.getByText("₹1,50,000 / year")).toBeVisible();
  await page.getByRole("button", { name: "Monthly" }).click();
  await expect(table.getByText("₹13,500 / month")).toBeVisible();
  await expect(page.getByText(/no payment is processed/i)).toBeVisible();
});

test("support tickets can change status", async ({ page }) => {
  await login(page, "platform_super_admin");
  await open(page, "Support Management");
  await page.getByRole("combobox", { name: "Status of SUP-2381" }).click();
  await page.getByRole("option", { name: "In progress" }).click();
  await expect(page.getByText("SUP-2381 → In progress")).toBeVisible();
});

test("platform settings validate before saving", async ({ page }) => {
  await login(page, "platform_super_admin");
  await open(page, "Platform Settings");
  const trial = page.getByLabel("Free trial length (days)");
  await trial.fill("200");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Between 7 and 90 days")).toBeVisible();
  await trial.fill("45");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Platform settings saved")).toBeVisible();
});
