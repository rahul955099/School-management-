import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router";
import { services, ServiceError, type LoginResult } from "@/services";
import { useAuthStore } from "@/store/auth-store";
import { renderWithProviders, signOut } from "@/test/render";
import LoginPage from "./login-page";
import { SchoolPickerStep, SecondFactorStep } from "./login-steps";

const result = (extra: Partial<LoginResult["user"]> = {}): LoginResult => ({
  user: { id: "u1", name: "Kavya Reddy", email: "k@example.com", phone: "", role: "teacher", schoolId: "s2", schoolName: "Green Valley", ...extra },
  sessionId: "x",
  expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
});

afterEach(() => {
  vi.restoreAllMocks();
  signOut();
});

describe("school picker step", () => {
  it("sends only the chosen school id and hands back the server's result", async () => {
    const picked = result();
    const select = vi.spyOn(services.auth, "selectSchool").mockResolvedValue(picked);
    const onPicked = vi.fn();
    renderWithProviders(<SchoolPickerStep schools={[{ id: "s1", name: "Sunrise School" }, { id: "s2", name: "Green Valley" }]} onPicked={onPicked} onCancel={() => {}} />);
    expect(screen.getByRole("heading", { name: "Choose a school" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Green Valley/ }));
    expect(select).toHaveBeenCalledWith("s2");
    await waitFor(() => expect(onPicked).toHaveBeenCalledWith(picked));
  });

  it("shows the server's refusal and lets the user pick again", async () => {
    vi.spyOn(services.auth, "selectSchool").mockRejectedValue(new ServiceError("NOT_FOUND", "School not found."));
    const onPicked = vi.fn();
    renderWithProviders(<SchoolPickerStep schools={[{ id: "s1", name: "Sunrise School" }]} onPicked={onPicked} onCancel={() => {}} />);
    await userEvent.click(screen.getByRole("button", { name: /Sunrise School/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("School not found.");
    expect(onPicked).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /Sunrise School/ })).toBeEnabled();
  });
});

describe("platform second-factor step", () => {
  it("first sign-in: shows the setup key, confirms the code, then shows recovery codes once", async () => {
    const enrol = vi.spyOn(services.auth, "completeTotpEnrollment").mockResolvedValue({ ...result({ role: "platform_super_admin" }), recoveryCodes: ["AAAAA-BBBBB", "CCCCC-DDDDD"] });
    const onDone = vi.fn();
    renderWithProviders(<SecondFactorStep challenge={{ step: "enroll", otpauthUrl: "otpauth://totp/x", secret: "JBSWY3DPEHPK3PXP" }} onDone={onDone} onCancel={() => {}} />);
    expect(screen.getByTestId("totp-secret")).toHaveTextContent("JBSWY3DPEHPK3PXP");
    const submit = screen.getByRole("button", { name: "Confirm and continue" });
    expect(submit).toBeDisabled();
    await userEvent.type(screen.getByLabelText(/Authentication code/), "123456");
    await userEvent.click(submit);
    expect(enrol).toHaveBeenCalledWith("123456");
    expect(await screen.findByRole("list", { name: "Recovery codes" })).toHaveTextContent("AAAAA-BBBBB");
    expect(onDone).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "I have saved these codes" }));
    expect(onDone).toHaveBeenCalled();
  });

  it("later sign-ins accept an authenticator code or a recovery code", async () => {
    const verify = vi.spyOn(services.auth, "verifySecondFactor").mockRejectedValueOnce(new ServiceError("INVALID_OTP", "That code is incorrect or has already been used.")).mockResolvedValue(result({ role: "platform_super_admin" }));
    const onDone = vi.fn();
    renderWithProviders(<SecondFactorStep challenge={{ step: "totp" }} onDone={onDone} onCancel={() => {}} />);
    await userEvent.type(screen.getByLabelText(/Authentication code/), "111111");
    await userEvent.click(screen.getByRole("button", { name: "Verify" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("already been used");
    await userEvent.click(screen.getByRole("button", { name: /Use a recovery code/ }));
    await userEvent.type(screen.getByLabelText(/Recovery code/), "ABCDE-FGHIJ");
    await userEvent.click(screen.getByRole("button", { name: "Verify" }));
    expect(verify).toHaveBeenLastCalledWith({ recoveryCode: "ABCDE-FGHIJ" });
    await waitFor(() => expect(onDone).toHaveBeenCalled());
  });
});

describe("login page with the school picker (mock mode)", () => {
  it("stores no session until a school is chosen, then opens the chosen school", async () => {
    renderWithProviders(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/teacher/*" element={<p>Teacher home</p>} />
      </Routes>,
      { route: "/login" },
    );
    await userEvent.click(screen.getByRole("radio", { name: /Teacher/ }));
    await userEvent.type(screen.getByLabelText(/Email address/), "multischool@springdale.example");
    await userEvent.type(screen.getByLabelText(/^Password/), "Demo@1234");
    await userEvent.click(screen.getByRole("button", { name: /Sign in as Teacher/ }));
    expect(await screen.findByRole("heading", { name: "Choose a school" }, { timeout: 4000 })).toBeInTheDocument();
    expect(useAuthStore.getState().session).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: /Green Valley Public School/ }));
    expect(await screen.findByText("Teacher home", {}, { timeout: 4000 })).toBeInTheDocument();
    expect(useAuthStore.getState().session?.user).toMatchObject({ schoolId: "sch_gvps", role: "teacher" });
  });
});
