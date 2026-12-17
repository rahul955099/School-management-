import { afterEach, describe, expect, it, vi } from "vitest";
import { apiServices } from "./api";
import { http } from "./api/http";
import { services, ServiceError } from ".";

/** A fetch stub that records calls and answers with the given status/body. */
function stubFetch(status: number, body: unknown) {
  const calls: { url: string; init: RequestInit }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
    }),
  );
  return calls;
}
const bodyOf = (c: { init: RequestInit }) => JSON.parse(String(c.init.body)) as Record<string, unknown>;

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

describe("HTTP errors (Phase 3)", () => {
  it("passes the server's error details through (attempts left, actual role, field errors)", async () => {
    stubFetch(400, { code: "ROLE_MISMATCH", message: "Wrong role", details: { actualRole: "teacher" }, requestId: "r1" });
    const e = await http("POST", "/auth/login", {}).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ServiceError);
    expect(e).toMatchObject({ code: "ROLE_MISMATCH", message: "Wrong role", details: { actualRole: "teacher" } });
  });

  it("maps 429 to RATE_LIMITED, with the wait time", async () => {
    stubFetch(429, { message: "Too many attempts", details: { retryAfterSecs: 30 } });
    await expect(http("POST", "/auth/password/forgot", {})).rejects.toMatchObject({ code: "RATE_LIMITED", details: { retryAfterSecs: 30 } });
  });
});

describe("API adapter: realms and school selection", () => {
  it("platform sign-in goes to the platform realm and returns a second-factor challenge, not a session", async () => {
    const calls = stubFetch(200, { step: "totp" });
    const r = await apiServices.auth.login({ identifier: "ops@example.com", password: "pw", role: "platform_super_admin", remember: false });
    expect(calls[0]!.url).toMatch(/\/platform\/auth\/login$/);
    expect(bodyOf(calls[0]!)).toEqual({ email: "ops@example.com", password: "pw" });
    expect(r.secondFactor).toEqual({ step: "totp" });
    expect(r.user.id).toBe("");
    // Cancelling at the second step ends the pending platform session, not a school one.
    const out = stubFetch(204, null);
    await apiServices.auth.logout();
    expect(out[0]!.url).toMatch(/\/platform\/auth\/logout$/);
  });

  it("second factor and enrolment use the platform endpoints", async () => {
    let calls = stubFetch(200, {});
    await apiServices.auth.verifySecondFactor({ recoveryCode: "ABCDE-FGHIJ" });
    expect(calls[0]!.url).toMatch(/\/platform\/auth\/totp$/);
    expect(bodyOf(calls[0]!)).toEqual({ recoveryCode: "ABCDE-FGHIJ" });
    calls = stubFetch(200, { recoveryCodes: [] });
    await apiServices.auth.completeTotpEnrollment("123456");
    expect(calls[0]!.url).toMatch(/\/platform\/auth\/totp\/enroll$/);
  });

  it("school sign-in and school selection use the school realm; only the school id is sent", async () => {
    let calls = stubFetch(200, { user: { role: "teacher" }, requiresSchoolSelection: true, schools: [] });
    await apiServices.auth.login({ identifier: "t@example.com", password: "pw", role: "teacher", remember: true });
    expect(calls[0]!.url).toMatch(/\/auth\/login$/);
    calls = stubFetch(200, {});
    await apiServices.auth.selectSchool("0193f1c2-0000-7000-8000-000000000000");
    expect(calls[0]!.url).toMatch(/\/auth\/session\/school$/);
    expect(bodyOf(calls[0]!)).toEqual({ schoolId: "0193f1c2-0000-7000-8000-000000000000" });
    calls = stubFetch(204, null);
    await apiServices.auth.logout();
    expect(calls[0]!.url).toMatch(/\/api\/v1\/auth\/logout$|\/auth\/logout$/);
    expect(calls[0]!.url).not.toContain("/platform/");
  });
});

describe("mock school picker (development only)", () => {
  it("asks for a school, then signs in to the chosen one; unknown schools are refused", async () => {
    const r = await services.auth.login({ identifier: "multischool@springdale.example", password: "Demo@1234", role: "teacher", remember: false });
    expect(r.requiresSchoolSelection).toBe(true);
    expect(r.schools?.map((s) => s.id)).toEqual(["sch_sps", "sch_gvps"]);
    expect(r.user.schoolId).toBe("");
    await expect(services.auth.selectSchool("sch_other")).rejects.toMatchObject({ code: "NOT_FOUND" });
    const picked = await services.auth.selectSchool("sch_gvps");
    expect(picked.user).toMatchObject({ schoolId: "sch_gvps", schoolName: "Green Valley Public School", role: "teacher" });
    expect(services.auth.getDemoAccounts().some((a) => a.identifier.startsWith("multischool"))).toBe(false);
  });
});
