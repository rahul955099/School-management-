import { expect, test, type Page } from "@playwright/test";
import { expectHealthyPage, login, trackErrors } from "./support";

/**
 * Bus Driver portal (mock driver service, simulated face verification and GPS).
 * Trip state lives in memory, so tests move between pages with the menu, never page.goto.
 */

const nav = (page: Page) => page.getByRole("navigation", { name: "Main navigation" }).first();
async function open(page: Page, name: string | RegExp) {
  await nav(page).getByRole("link", { name, exact: typeof name === "string" }).click();
  await expectHealthyPage(page);
}

async function submitChecklist(page: Page) {
  await open(page, "Vehicle Checklist");
  for (const item of ["Brakes", "Tyres", "Lights & indicators", "Fuel", "First aid kit", "Emergency equipment", "General condition"]) {
    await page.getByRole("radiogroup", { name: item }).getByRole("radio", { name: "OK" }).click();
  }
  await page.getByLabel("Odometer (km)").fill("48210");
  await page.getByRole("button", { name: "Submit checklist" }).click();
  await expect(page.getByRole("heading", { name: /Submitted at/ })).toBeVisible();
}

async function verifyByFace(page: Page) {
  await open(page, "Face Verification");
  await page.getByRole("button", { name: "Start face verification" }).click();
  await expect(page.getByText(/You can start today's trip/)).toBeVisible();
}

test("driver dashboard shows the bus, route, trip status and emergency contacts", async ({ page }) => {
  const errors = trackErrors(page);
  await login(page, "bus_driver");
  await expect(page).toHaveURL(/\/driver$/);
  await expect(page.getByText(/TS 09 \w+ \d{4} · Bus/)).toBeVisible();
  await expect(page.getByText("R3 · Banjara Hills – Gachibowli")).toBeVisible();
  await expect(page.getByText(/Morning trip: Not started/)).toBeVisible();
  await expect(page.getByText("Before you start")).toBeVisible();
  for (const label of ["Students on route", "Picked up", "On board now", "Dropped off"]) await expect(page.getByText(label, { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /Transport Manager/ })).toHaveAttribute("href", /^tel:/);
  await expect(page.getByRole("button", { name: "Open AI Acharya assistant" })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a full trip: checklist, verification, start, stop arrival, pickup, drop-off and end", async ({ page }) => {
  const errors = trackErrors(page);
  await login(page, "bus_driver");

  await open(page, "Trip Management");
  await expect(page.getByText("Verify your identity first.")).toBeVisible();
  await submitChecklist(page);
  await verifyByFace(page);

  await open(page, "Trip Management");
  await page.getByRole("button", { name: "Start trip" }).click();
  await expect(page.getByText("Trip started. Drive safely.")).toBeVisible();
  await page.getByRole("button", { name: /^Arrived at / }).click();
  await expect(page.getByText(/^Arrived at /).first()).toBeVisible();

  await open(page, "Student Pickup");
  const pickupButtons = page.getByRole("button", { name: /^Mark .+ picked up$/ });
  const firstLabel = (await pickupButtons.first().getAttribute("aria-label"))!;
  const name = firstLabel.replace(/^Mark (.+) picked up$/, "$1");
  await pickupButtons.first().click();
  await expect(page.getByRole("button", { name: `Undo: mark ${name} waiting` })).toBeVisible();

  await open(page, "Student Drop-off");
  await page.getByRole("button", { name: `Mark ${name} dropped off` }).click();
  await expect(page.getByText("Nobody is marked on board.")).toBeVisible();

  await open(page, "Trip Management");
  await page.getByRole("button", { name: "End trip" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "End trip" }).click();
  await expect(page.getByText("Trip ended. Thank you!")).toBeVisible();
  await expect(page.getByText(/^Completed at/)).toBeVisible();
  expect(errors).toEqual([]);
});

test("the trip can be paused and resumed, and students can't be marked while paused", async ({ page }) => {
  await login(page, "bus_driver");
  await submitChecklist(page);
  await verifyByFace(page);
  await open(page, "Trip Management");
  await page.getByRole("button", { name: "Start trip" }).click();
  await page.getByRole("button", { name: "Pause" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Pause trip" }).click();
  await expect(page.getByText("Trip paused")).toBeVisible();
  await open(page, "Student Pickup");
  await expect(page.getByText("The trip is paused. Resume it to mark students.")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Mark .+ picked up$/ }).first()).toBeDisabled();
  await open(page, "Trip Management");
  await page.getByRole("button", { name: "Resume trip" }).click();
  await expect(page.getByText("Trip resumed")).toBeVisible();
});

test("face verification is clearly simulated, shows failure, retry and the alternatives", async ({ page }) => {
  const errors = trackErrors(page);
  await login(page, "bus_driver");
  await open(page, "Face Verification");
  await expect(page.getByText(/No real face recognition happens in this build/)).toBeVisible();
  await expect(page.getByText("About camera access")).toBeVisible();
  await expect(page.getByRole("img", { name: /Camera preview placeholder/ })).toBeVisible();

  await page.getByLabel("Development: simulate a failed match").check();
  await page.getByRole("button", { name: "Start face verification" }).click();
  await expect(page.getByRole("button", { name: "Verifying…" })).toBeVisible();
  await expect(page.getByText("Not matched", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();

  // Transport Manager approval: waiting state, then the simulated approval.
  await page.getByLabel("Reason").fill("Face check failing in low light");
  await page.getByRole("button", { name: "Request approval" }).click();
  await expect(page.getByText(/Waiting for the Transport Manager/)).toBeVisible();
  await expect(page.getByText(/Verified by Transport Manager approval/)).toBeVisible({ timeout: 20_000 });
  expect(errors).toEqual([]);
});

test("one-time code is an alternative to face verification", async ({ page }) => {
  await login(page, "bus_driver");
  await open(page, "Face Verification");
  await page.getByRole("button", { name: "Send code" }).click();
  const code = page.getByLabel(/^Code sent to \+91/);
  await code.fill("000000");
  await page.getByRole("button", { name: "Verify code" }).click();
  await expect(page.getByText("The verification code is incorrect.")).toBeVisible();
  await code.fill("123456");
  await page.getByRole("button", { name: "Verify code" }).click();
  await expect(page.getByText(/Verified by OTP/)).toBeVisible();
});

test("guardian contact is available only during a trip, with a logging warning", async ({ page }) => {
  await login(page, "bus_driver");
  await open(page, "Student Pickup");
  await expect(page.getByRole("button", { name: /^Emergency contact for / })).toHaveCount(0);
  await submitChecklist(page);
  await verifyByFace(page);
  await open(page, "Trip Management");
  await page.getByRole("button", { name: "Start trip" }).click();
  await open(page, "Student Pickup");
  await page.getByRole("button", { name: /^Emergency contact for / }).first().click();
  const dialog = page.getByRole("dialog", { name: "Emergency contact" });
  await expect(dialog.getByText(/recorded in the school's audit log/)).toBeVisible();
  await dialog.getByRole("button", { name: "Show contact" }).click();
  await expect(dialog.getByRole("link", { name: /^Call / })).toHaveAttribute("href", /^tel:\d{10}$/);
});

test("the vehicle checklist requires every item and a description for issues", async ({ page }) => {
  await login(page, "bus_driver");
  await open(page, "Vehicle Checklist");
  await page.getByRole("button", { name: "Submit checklist" }).click();
  await expect(page.getByText("Mark brakes as OK or Issue")).toBeVisible();
  await page.getByRole("radiogroup", { name: "Brakes" }).getByRole("radio", { name: "Issue" }).click();
  await expect(page.getByLabel("Describe the brakes issue")).toBeVisible();
});

test("emergency support offers 112 and a clearly simulated alert", async ({ page }) => {
  await login(page, "bus_driver");
  await open(page, "Emergency Support");
  await expect(page.getByRole("link", { name: "Call 112" })).toHaveAttribute("href", "tel:112");
  await expect(page.getByText(/Simulated alert: nobody is actually notified/)).toBeVisible();
  await page.getByRole("button", { name: "Send alert" }).click();
  await expect(page.getByText(/Reference EMG-/)).toBeVisible();
});

test("driver attendance check-in and check-out", async ({ page }) => {
  await login(page, "bus_driver");
  await open(page, "Driver Attendance");
  await page.getByRole("button", { name: "Check in" }).click();
  await expect(page.getByText(/^Checked in at \d{2}:\d{2}/).first()).toBeVisible();
  await page.getByRole("button", { name: "Check out" }).click();
  await expect(page.getByText(/^Checked out at/)).toBeVisible();
});
