import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/forms";
import { StatusBadge } from "@/components/common/status-badge";
import { EmptyState } from "@/components/common/states";
import { DemoModeIndicator } from "@/components/common/demo-mode-indicator";
import { NavList } from "@/components/navigation/sidebar";
import { RequireAuth, RequirePermission } from "@/app/guards";
import { renderWithProviders, signInAs } from "@/test/render";
import type { Role } from "@/types";

describe("design-system primitives", () => {
  it("Button shows a busy, disabled state while loading", () => {
    renderWithProviders(<Button loading>Save</Button>);
    const btn = screen.getByRole("button", { name: "Save" });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute("aria-busy", "true");
  });

  it("TextField links its label, required state and error message for screen readers", () => {
    renderWithProviders(<TextField label="Student name" required error="Name is required" />);
    const input = screen.getByLabelText(/Student name/);
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute("aria-required", "true");
    expect(input).toHaveAccessibleDescription("Name is required");
  });

  it("StatusBadge renders the status text (never colour alone)", () => {
    renderWithProviders(<StatusBadge status="Overdue" />);
    expect(screen.getByText("Overdue")).toBeInTheDocument();
  });

  it("EmptyState renders its title, description and action", () => {
    renderWithProviders(<EmptyState title="No invoices" description="Nothing is due." action={<Button>Create invoice</Button>} />);
    expect(screen.getByRole("heading", { name: "No invoices" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create invoice" })).toBeInTheDocument();
  });
});

describe("demo data indicator", () => {
  it("is shown in mock mode and explains what is simulated", async () => {
    renderWithProviders(<DemoModeIndicator enabled />);
    const badge = screen.getByTestId("demo-mode-indicator");
    expect(badge).toHaveAccessibleName(/^Demo data/);
    await userEvent.click(badge);
    expect(await screen.findByText(/Never enter real passwords here/)).toBeInTheDocument();
  });

  it("is absent when the app runs against the real API", () => {
    renderWithProviders(<DemoModeIndicator enabled={false} />);
    expect(screen.queryByTestId("demo-mode-indicator")).not.toBeInTheDocument();
  });

  it("defaults to on, because mock services are the default in development", () => {
    renderWithProviders(<DemoModeIndicator />);
    expect(screen.getByTestId("demo-mode-indicator")).toBeInTheDocument();
  });
});

describe("role-based navigation", () => {
  const menuFor = (role: Role, route: string) => {
    signInAs(role);
    renderWithProviders(<NavList />, { route });
    return within(screen.getByRole("navigation", { name: "Main navigation" }));
  };

  it("accountant sees finance tools but not user management or transport", () => {
    const nav = menuFor("accountant", "/admin");
    expect(nav.getByRole("link", { name: /Fees & Billing/ })).toBeInTheDocument();
    expect(nav.getByRole("link", { name: /Finance/ })).toBeInTheDocument();
    expect(nav.queryByRole("link", { name: /Users & Access/ })).not.toBeInTheDocument();
    expect(nav.queryByRole("link", { name: /Transport/ })).not.toBeInTheDocument();
  });

  it("librarian sees the library but not fees", () => {
    const nav = menuFor("librarian", "/admin");
    expect(nav.getByRole("link", { name: /Library/ })).toBeInTheDocument();
    expect(nav.queryByRole("link", { name: /Fees/ })).not.toBeInTheDocument();
  });

  it("school super admin sees every admin module", () => {
    const nav = menuFor("super_admin", "/admin");
    for (const label of ["Admissions", "Students", "Fees & Billing", "Transport", "Library", "Users & Access", "School Profile", "Reports"]) {
      expect(nav.getByRole("link", { name: new RegExp(label) })).toBeInTheDocument();
    }
  });

  it("student portal shows the student menu", () => {
    const nav = menuFor("student", "/student");
    expect(nav.getByRole("link", { name: /Practice Tests \(Demo\)/ })).toHaveAttribute("href", "/student/mock-tests");
    expect(nav.queryByRole("link", { name: /Fees/ })).not.toBeInTheDocument();
  });
});

describe("route guards (UI only; the server must enforce the same rules)", () => {
  const app = (
    <Routes>
      <Route path="/login" element={<p>login page</p>} />
      <Route path="/unauthorized" element={<p>unauthorized page</p>} />
      <Route path="/admin" element={<RequireAuth portal="admin" />}>
        <Route
          path="users"
          element={
            <RequirePermission permission="users.manage">
              <p>users page</p>
            </RequirePermission>
          }
        />
        <Route
          path="fees"
          element={
            <RequirePermission permission="fees.view">
              <p>fees page</p>
            </RequirePermission>
          }
        />
      </Route>
    </Routes>
  );

  it("sends signed-out visitors to the login page", () => {
    renderWithProviders(app, { route: "/admin/fees" });
    expect(screen.getByText("login page")).toBeInTheDocument();
  });

  it("blocks another portal's users", () => {
    signInAs("student");
    renderWithProviders(app, { route: "/admin/fees" });
    expect(screen.getByText("unauthorized page")).toBeInTheDocument();
  });

  it("blocks admin pages the role lacks permission for", () => {
    signInAs("accountant");
    renderWithProviders(app, { route: "/admin/users" });
    expect(screen.getByText("unauthorized page")).toBeInTheDocument();
  });

  it("allows pages the role has permission for", () => {
    signInAs("accountant");
    renderWithProviders(app, { route: "/admin/fees" });
    expect(screen.getByText("fees page")).toBeInTheDocument();
  });
});
