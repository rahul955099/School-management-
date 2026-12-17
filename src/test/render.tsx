/** Test helpers: render inside the app's providers, and sign in as a role without the login UI. */
import * as React from "react";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/misc";
import { useAuthStore } from "@/store/auth-store";
import type { Role, SessionUser } from "@/types";

export function renderWithProviders(ui: React.ReactElement, { route = "/" }: { route?: string } = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <TooltipProvider>
        <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

/** Puts a non-secret test session in the store (no password involved). */
export function signInAs(role: Role, extra: Partial<SessionUser> = {}) {
  useAuthStore.getState().setSession(
    {
      user: { id: `usr_test_${role}`, name: "Test User", email: `${role}@test.local`, phone: "9000000000", role, schoolId: "sch_test", ...extra },
      sessionId: "test-session",
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    },
    false,
  );
}

export function signOut() {
  useAuthStore.getState().clear("logout");
}
