import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NAVIGATION } from "@/constants/navigation";
import { PORTAL_ROUTES } from "@/app/router";
import { services } from "@/services";
import { renderWithProviders, signInAs, signOut } from "@/test/render";
import type { Notice } from "@/types";
import SettingsPage from "@/features/settings/settings-page";
import { ConfirmProvider } from "@/components/common/confirm";
import { useAuthStore } from "@/store/auth-store";
import { DEMO_IDS } from "@/services/mock/data/db";
import { StudentNoticePopup } from "./notice-popup";
import { maskEmail, maskPhone } from "./mask";
import { StudentSecurityTab } from "./security-tab";
import { describeDevice } from "./session-info";
import { POPUP_MAX, noticePriority, readDismissed, rememberDismissed, selectPopupNotices } from "./notice-utils";

const NOW = new Date("2026-12-20T12:00:00");
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 86_400_000).toISOString();
const notice = (id: string, over: Partial<Notice> = {}): Notice => ({
  id,
  title: `Notice ${id}`,
  body: `Body of ${id}`,
  category: "General",
  postedBy: "Office",
  postedAt: daysAgo(1),
  audience: ["Students"],
  ...over,
});

describe("notice priority and popup selection", () => {
  it("derives priority from category and pinned flag", () => {
    expect(noticePriority({ category: "Emergency" })).toBe("Urgent");
    expect(noticePriority({ category: "Academic", pinned: true })).toBe("Important");
    expect(noticePriority({ category: "Sports" })).toBeNull();
  });

  it("shows only recent, student-facing notices, important first", () => {
    const list = [
      notice("a", { postedAt: daysAgo(1) }),
      notice("b", { postedAt: daysAgo(3), pinned: true }),
      notice("old", { postedAt: daysAgo(20) }),
      notice("parents", { audience: ["Parents", "Teachers"] }),
      notice("all", { audience: ["All"], postedAt: daysAgo(2) }),
    ];
    expect(selectPopupNotices(list, new Set(), NOW).map((n) => n.id)).toEqual(["b", "a", "all"]);
  });

  it("skips dismissed normal notices but never suppresses important or emergency ones", () => {
    const list = [notice("a"), notice("b", { category: "Emergency" }), notice("c", { pinned: true })];
    expect(selectPopupNotices(list, new Set(["a", "b", "c"]), NOW).map((n) => n.id)).toEqual(["b", "c"]);
  });

  it("never shows the same notice twice in one popup", () => {
    const dup = notice("a", { pinned: true });
    expect(selectPopupNotices([dup, notice("b"), { ...dup }], new Set(), NOW).map((n) => n.id)).toEqual(["a", "b"]);
  });

  it("caps the popup length", () => {
    const list = Array.from({ length: 9 }, (_, i) => notice(`n${i}`));
    expect(selectPopupNotices(list, new Set(), NOW)).toHaveLength(POPUP_MAX);
  });

  it("stores dismissals per user and survives bad storage data", () => {
    sessionStorage.clear();
    rememberDismissed("u1", ["x", "y"]);
    expect([...readDismissed("u1")]).toEqual(["x", "y"]);
    expect(readDismissed("u2").size).toBe(0);
    sessionStorage.setItem("sms-dismissed-notices:u3", "{not json");
    expect(readDismissed("u3").size).toBe(0);
  });
});

describe("student notice popup", () => {
  beforeEach(() => {
    sessionStorage.clear();
    signInAs("student", { id: "usr_popup" });
  });
  afterEach(() => signOut());

  const recent = [notice("p1", { pinned: true, postedAt: new Date().toISOString() }), notice("p2", { postedAt: new Date().toISOString(), category: "Sports" })];

  it("lets the student page through notices and dismiss them", async () => {
    const user = userEvent.setup();
    const view = renderWithProviders(<StudentNoticePopup notices={recent} />);
    expect(await screen.findByRole("dialog")).toHaveTextContent("Notice p1");
    expect(screen.getByText("Important")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next notice" }));
    expect(screen.getByRole("dialog")).toHaveTextContent("Notice p2");
    expect(screen.getByRole("button", { name: "Next notice" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(readDismissed("usr_popup")).toEqual(new Set(["p1", "p2"]));
    view.unmount();

    // Every later dashboard visit in the same session: the important (pinned) notice comes back on its own.
    for (let visit = 0; visit < 2; visit++) {
      const again = renderWithProviders(<StudentNoticePopup notices={recent} />);
      expect(await screen.findByRole("dialog")).toHaveTextContent("Notice p1");
      expect(screen.getByRole("dialog")).not.toHaveTextContent("Notice p2");
      expect(screen.queryByRole("button", { name: "Next notice" })).not.toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Dismiss" }));
      again.unmount();
    }
  });

  it("supports keyboard: arrows move between notices, Escape closes", async () => {
    const user = userEvent.setup();
    renderWithProviders(<StudentNoticePopup notices={recent} />);
    await screen.findByRole("dialog");
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("dialog")).toHaveTextContent("Notice p2");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("renders nothing when there is nothing new", () => {
    renderWithProviders(<StudentNoticePopup notices={[notice("old", { postedAt: "2020-01-01T00:00:00Z" })]} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("student security tab", () => {
  afterEach(() => signOut());

  it("is view only: account info and this device, no password form, switch or sign-out", () => {
    signInAs("student", { schoolName: "Test School" });
    const view = renderWithProviders(<StudentSecurityTab />);
    expect(screen.getByText("Not available yet")).toBeInTheDocument();
    expect(screen.getByText("This device")).toBeInTheDocument();
    expect(screen.getByText("student@test.local")).toBeInTheDocument();
    expect(screen.getByText("Test School")).toBeInTheDocument();
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/password/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    view.unmount();
  });

  it("masks contact details", () => {
    expect(maskPhone("9876543210")).toBe("+91 98•••••210");
    expect(maskEmail("rajesh.sharma@example.com")).toBe("r•••@example.com");
  });

  it("describes common devices", () => {
    expect(describeDevice("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36")).toEqual({
      browser: "Chrome",
      os: "Windows",
      kind: "desktop",
    });
    expect(describeDevice("Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36")).toEqual({
      browser: "Chrome",
      os: "Android",
      kind: "mobile",
    });
    expect(
      describeDevice("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"),
    ).toEqual({ browser: "Safari", os: "iOS", kind: "tablet" });
  });
});

describe("student portal scope", () => {
  it("has no Achievements link or route", () => {
    const links = NAVIGATION.student.flatMap((g) => g.items.map((i) => i.to));
    expect(links).not.toContain("/student/achievements");
    expect(PORTAL_ROUTES.student.map((r) => r.path)).not.toContain("achievements");
  });

  it("students only receive notices addressed to students or everyone", async () => {
    const list = await services.communication.listNotices("student");
    expect(list.length).toBeGreaterThan(0);
    for (const n of list) expect(n.audience.some((a) => a === "All" || a === "Students")).toBe(true);
  });

  it("search never returns parent- or teacher-only notices to a student", async () => {
    const student = {
      id: "usr_student",
      name: "Aarav Sharma",
      email: "s@test.local",
      phone: "9000000000",
      role: "student" as const,
      schoolId: "sch_test",
      profileId: "stu_test",
    };
    const results = await services.search.search(student, "Parent", ["Notice"]);
    expect(results.map((r) => r.title).join(" | ")).not.toMatch(/Parent–Teacher Meeting/);
  });
});

describe("student settings tabs", () => {
  afterEach(() => signOut());

  it("students have no Privacy tab but keep Notifications", () => {
    signInAs("student");
    const view = renderWithProviders(<SettingsPage />);
    expect(screen.queryByRole("tab", { name: /Privacy/ })).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Notifications/ })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Security/ })).toBeInTheDocument();
    expect(screen.queryByText(/privacy/i)).not.toBeInTheDocument();
    // The data export moved from the removed Privacy tab to Profile (the default tab).
    expect(screen.getByRole("button", { name: /Download my data/ })).toBeInTheDocument();
    view.unmount();
  });

  it("other roles keep the Privacy tab unchanged", () => {
    signInAs("teacher");
    const view = renderWithProviders(<SettingsPage />);
    expect(screen.getByRole("tab", { name: /Privacy/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Download my data/ })).not.toBeInTheDocument(); // still under Privacy for them
    view.unmount();
  });
});

describe("student settings are view only", () => {
  afterEach(() => signOut());
  const WRITE_BUTTONS = /save|update|discard|delete|remove|reset|upload|sign out/i;

  it("shows the student's own details and no way to edit them, on every tab", async () => {
    const user = userEvent.setup();
    const record = await services.students.get(DEMO_IDS.student);
    signInAs("student", { profileId: DEMO_IDS.student, name: record.name });
    const view = renderWithProviders(<SettingsPage />);
    expect(screen.getByText(/view only/i)).toBeInTheDocument();

    // Profile: academic, contact and guardian details; guardian contacts masked.
    expect(await screen.findByText(record.admissionNo)).toBeInTheDocument();
    expect(screen.getAllByText(`Grade ${record.grade}-${record.section}`).length).toBeGreaterThan(0);
    for (const g of record.guardians) {
      expect(screen.getByText(g.name)).toBeInTheDocument();
      expect(document.body.textContent).not.toContain(g.phone);
      expect(document.body.textContent).not.toContain(g.email);
    }
    expect(screen.getByRole("button", { name: /Download my data/ })).toBeEnabled();

    for (const tab of ["Profile", "Security", "Notifications", "Appearance"]) {
      await user.click(screen.getByRole("tab", { name: new RegExp(tab) }));
      const panel = screen.getByRole("tabpanel");
      if (tab === "Notifications") await within(panel).findByText("Channels");
      expect(within(panel).queryAllByRole("textbox"), tab).toHaveLength(0);
      expect(within(panel).queryAllByRole("combobox"), tab).toHaveLength(0);
      expect(within(panel).queryAllByRole("radio"), tab).toHaveLength(0);
      for (const sw of within(panel).queryAllByRole("switch")) expect(sw, tab).toBeDisabled();
      for (const input of panel.querySelectorAll("input")) expect(input, tab).toBeDisabled();
      expect(within(panel).queryAllByRole("button", { name: WRITE_BUTTONS }), tab).toHaveLength(0);
    }
    view.unmount();
  });

  it("the services refuse student writes even if called directly", async () => {
    signInAs("student", { profileId: DEMO_IDS.student });
    const student = useAuthStore.getState().session!.user;
    const prefs = await services.notifications.getPreferences(student);
    await expect(services.profile.updateProfile(student, { phone: "9000000001" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(services.notifications.savePreferences(student, prefs)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(services.auth.changePassword("Demo@1234", "N3w-Passw0rd!")).rejects.toMatchObject({ code: "FORBIDDEN" });
    // Claiming another role in the request does not help: the session decides.
    await expect(services.notifications.savePreferences({ ...student, role: "teacher" }, prefs)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("other roles keep editable settings", async () => {
    const user = userEvent.setup();
    signInAs("teacher");
    const teacher = useAuthStore.getState().session!.user;
    const view = renderWithProviders(
      <ConfirmProvider>
        <SettingsPage />
      </ConfirmProvider>,
    );
    expect(screen.queryByText(/view only/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeInTheDocument();
    expect(screen.getByLabelText(/Full name/)).toBeEnabled();
    await user.click(screen.getByRole("tab", { name: /Security/ }));
    expect(screen.getByRole("button", { name: "Update password" })).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Two-step verification" })).toBeEnabled();
    view.unmount();
    const prefs = await services.notifications.getPreferences(teacher);
    await expect(services.notifications.savePreferences(teacher, prefs)).resolves.toBeUndefined();
  });
});
