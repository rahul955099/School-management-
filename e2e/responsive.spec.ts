import { expect, test } from "@playwright/test";
import { expectHealthyPage, horizontalOverflow, login, trackErrors, type DemoRole } from "./support";

/** Runs in the "tablet" (820px) and "mobile" (Pixel 7, 412px) projects. */

const PAGES: Record<string, { role: DemoRole; paths: string[] }> = {
  student: {
    role: "student",
    paths: ["/student", "/student/timetable", "/student/assignments", "/student/mock-tests", "/student/ai-assistant", "/student/settings"],
  },
  parent: { role: "parent", paths: ["/parent", "/parent/attendance", "/parent/performance", "/parent/fees", "/parent/messages"] },
  teacher: {
    role: "teacher",
    paths: ["/teacher", "/teacher/classes", "/teacher/attendance", "/teacher/exams", "/teacher/performance", "/teacher/ai-assistant"],
  },
  admin: {
    role: "super_admin",
    paths: ["/admin", "/admin/students", "/admin/fees", "/admin/finance", "/admin/timetable", "/admin/transport", "/admin/reports", "/admin/settings"],
  },
  platform: {
    role: "platform_super_admin",
    paths: ["/platform", "/platform/schools", "/platform/registrations", "/platform/plans", "/platform/subscriptions", "/platform/analytics", "/platform/support", "/platform/audit-logs", "/platform/settings"],
  },
  driver: {
    role: "bus_driver",
    paths: [
      "/driver", "/driver/trip", "/driver/pickup", "/driver/drop-off", "/driver/bus", "/driver/route", "/driver/checklist", "/driver/gps",
      "/driver/verification", "/driver/attendance", "/driver/history", "/driver/profile", "/driver/emergency",
    ],
  },
};

test("driver controls are large enough to tap", async ({ page }) => {
  await login(page, "bus_driver");
  const targets: [string, "link" | "button" | "radio", RegExp][] = [
    ["/driver", "link", /Start trip/],
    ["/driver", "link", /^Pickup$/],
    ["/driver", "link", /^Drop-off$/],
    ["/driver/checklist", "radio", /^OK$/],
    ["/driver/checklist", "radio", /^Issue$/],
    ["/driver/checklist", "button", /Submit checklist/],
    ["/driver/verification", "button", /Start face verification/],
    ["/driver/verification", "button", /Send code/],
    ["/driver/emergency", "link", /Call 112/],
    ["/driver/emergency", "button", /Send alert/],
  ];
  for (const [path, role, name] of targets) {
    await test.step(`${path} ${name}`, async () => {
      if (new URL(page.url()).pathname !== path) {
        await page.goto(path);
        await expectHealthyPage(page);
      }
      const box = (await page.getByRole(role, { name }).first().boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
    });
  }
});

test("sign-in page fits the screen", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("button", { name: /^Sign in as/ })).toBeVisible();
  await expect(page.getByTestId("demo-mode-indicator")).toBeVisible();
  expect(await horizontalOverflow(page)).toBe(0);
});

for (const [portal, { role, paths }] of Object.entries(PAGES)) {
  test(`${portal} portal pages fit the screen`, async ({ page }) => {
    const errors = trackErrors(page);
    await login(page, role);
    for (const path of paths) {
      await test.step(path, async () => {
        await page.goto(path);
        await expectHealthyPage(page);
        expect(await horizontalOverflow(page), `horizontal overflow on ${path}`).toBe(0);
        await expect(page.getByTestId("demo-mode-indicator")).toBeVisible();
      });
    }
    expect(errors).toEqual([]);
  });
}

test("menu button opens the navigation drawer and navigates", async ({ page }) => {
  await login(page, "teacher");
  const menuButton = page.getByRole("button", { name: "Open navigation menu" });
  await expect(menuButton).toBeVisible(); // the sidebar is hidden below 1024px
  await menuButton.click();
  const drawer = page.getByRole("dialog");
  await drawer.getByRole("link", { name: /Attendance/ }).click();
  await page.waitForURL(/\/teacher\/attendance$/);
  await expect(drawer).toBeHidden();
  await expectHealthyPage(page);
});
