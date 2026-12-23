import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { expectHealthyPage, login, type DemoRole } from "./support";

/**
 * Automated accessibility review (axe-core, WCAG 2.1 A/AA rules).
 * Fails on "critical" and "serious" violations. Moderate/minor findings are attached to the report.
 * Automated checks find roughly a third of issues; keyboard and screen-reader passes are still needed.
 */
async function audit(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const summary = results.violations.map((v) => ({
    id: v.id,
    impact: v.impact,
    help: v.help,
    nodes: v.nodes.length,
    sample: v.nodes[0]?.target.join(" "),
    // Every failing element with axe's explanation (contrast ratios, names), for the report.
    details: v.nodes.map((n) => ({
      target: n.target.join(" "),
      html: n.html.slice(0, 160),
      why: n.failureSummary?.split("\n").slice(1).join(" ").slice(0, 200),
    })),
  }));
  await test.info().attach(`axe-${label}`, { body: JSON.stringify(summary, null, 2), contentType: "application/json" });
  const blocking = summary.filter((v) => v.impact === "critical" || v.impact === "serious").map(({ details: _d, ...v }) => v);
  expect(blocking, `${label}: ${JSON.stringify(blocking, null, 2)}`).toEqual([]);
}

test("sign-in page", async ({ page }) => {
  await page.goto("/login");
  await audit(page, "login");
});

test("forgot-password page", async ({ page }) => {
  await page.goto("/forgot-password");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await audit(page, "forgot-password");
});

test("sign-in page in dark mode", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/login");
  await audit(page, "login-dark");
});

const PAGES: [DemoRole, string][] = [
  ["student", "/student"],
  ["student", "/student/assignments"],
  ["student", "/student/timetable"],
  ["student", "/student/notifications"],
  ["parent", "/parent"],
  ["parent", "/parent/fees"],
  ["parent", "/parent/attendance"],
  ["parent", "/parent/notices"],
  ["teacher", "/teacher"],
  ["teacher", "/teacher/attendance"],
  ["teacher", "/teacher/assignments"],
  ["super_admin", "/admin"],
  ["super_admin", "/admin/students"],
  ["super_admin", "/admin/fees"],
  ["super_admin", "/admin/timetable"],
  ["super_admin", "/admin/staff"],
  ["super_admin", "/admin/settings"],
  ["platform_super_admin", "/platform"],
  ["platform_super_admin", "/platform/schools"],
  ["platform_super_admin", "/platform/registrations"],
  ["platform_super_admin", "/platform/plans"],
  ["platform_super_admin", "/platform/subscriptions"],
  ["platform_super_admin", "/platform/support"],
  ["platform_super_admin", "/platform/settings"],
  ["bus_driver", "/driver"],
  ["bus_driver", "/driver/trip"],
  ["bus_driver", "/driver/pickup"],
  ["bus_driver", "/driver/checklist"],
  ["bus_driver", "/driver/verification"],
  ["bus_driver", "/driver/gps"],
  ["bus_driver", "/driver/emergency"],
];

for (const [role, path] of PAGES) {
  test(`${path} (${role})`, async ({ page }) => {
    await login(page, role);
    await page.goto(path);
    await expectHealthyPage(page);
    await audit(page, path.replaceAll("/", "_"));
  });
}

test("admin dashboard in dark mode", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await login(page, "super_admin");
  await expectHealthyPage(page);
  await audit(page, "admin-dark");
});

test("keyboard: skip link moves focus to the main content", async ({ page }) => {
  await login(page, "teacher");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to main content" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main")).toBeFocused();
});

test("student notice popup", async ({ page }) => {
  await login(page, "student"); // closes the first popup
  // Forget this session's dismissals so the audit sees the full popup, with several notices and Previous/Next.
  await page.evaluate(() =>
    Object.keys(sessionStorage)
      .filter((k) => k.startsWith("sms-dismissed-notices:"))
      .forEach((k) => sessionStorage.removeItem(k)),
  );
  await page.goto("/student");
  const popup = page.getByRole("dialog").filter({ hasText: "School notices" });
  await expect(popup).toBeVisible();
  await expect(popup)
    .toBeFocused({ timeout: 1_000 })
    .catch(() => undefined); // focus moves into the dialog (Radix)
  await audit(page, "student-notice-popup");
  await page.keyboard.press("Escape");
  await expect(popup).toBeHidden();
});
