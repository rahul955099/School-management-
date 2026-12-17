# School Management System — Phase 1 Frontend Development Plan

## 0. Starting point

- Project directory was empty: no existing code, dependencies or configuration to preserve.
- Reference: the original "All Screen Functionality" specification (35 pages). Its screen descriptions
  (Student, Teacher, Parent and Admin portals, plus the AI enhancement page) are the
  functional baseline. The PDF's images could not be rendered in the build environment,
  so the visual design is new rather than derived from the mock-ups.

## 1. Stack

React 19 · TypeScript (strict) · Vite · Tailwind CSS v4 · Radix primitives
(shadcn/ui pattern, components owned in `src/components/ui`) · Lucide · React Router ·
React Hook Form + Zod · TanStack Query · Zustand · Recharts · date-fns · Sonner · cmdk.

## 2. Architecture

```
src/
  app/            App shell: providers, router, layouts, route guards
  components/
    ui/           Design-system primitives (button, input, dialog, tabs …)
    common/       Page header, stat card, empty/error states, confirm dialog …
    forms/        Form fields, phone input, password input + strength meter
    charts/       Themed Recharts wrappers
    navigation/   Sidebar, top bar, breadcrumbs, global search, notification center
    data-display/ DataTable, CrudTable (generic list/create/edit/delete/export)
  features/<module>/  pages + module-specific components + schemas
  services/
    contracts.ts  Service interfaces (the integration seam for the backend)
    mock/         In-browser mock implementations + seeded sample data
    api/          HTTP implementations (stubs wired to the same interfaces)
    index.ts      Chooses mock or API by VITE_USE_MOCK_API
  store/          Zustand: session (no secrets), UI preferences
  lib/            Utilities, formatting (INR, dates), export (CSV / print)
  types/          Domain models
  constants/      Roles, permissions, navigation per portal
```

### Key decisions

1. **Twelve roles, four portals.** Student, Parent and Teacher each get their own portal.
   The nine staff roles (Super Admin, School Admin, Principal, Vice Principal,
   Accountant, HR Manager, Librarian, Transport Manager, Receptionist) share the
   Administrator portal; navigation and routes are filtered by a per-role permission
   map, so an Accountant sees Fees/Finance/Reports but not Users & Permissions.
2. **Route guards are UX, not security.** `RequireAuth`/`RequirePermission` only shape
   the interface. Authorization must be enforced server-side in Phase 2.
3. **Mock auth is labelled as mock.** The login page shows a "Development only" panel
   listing demo accounts. Passwords are never stored in local or session storage; the
   session store keeps only a user profile and an opaque mock session id.
4. **Generic CRUD engine.** `CrudTable` + `EntityFormDialog` take a column list, a field
   list and a Zod schema, then provide search, filters, sorting, pagination, add/edit
   forms with validation, delete with confirmation, and CSV export. Transport,
   library, inventory, academics and many other admin modules use it, so every
   button on those screens works.
5. **Mock data is deterministic** (seeded random generator), Indian names, +91 numbers,
   INR. Mutations live in memory and reset on reload — documented as development-only.
6. **AI is a service interface** (`aiService.chat`) with role-aware mock responses, and
   answers carry "estimate" wording and source references. Teacher-facing AI output is
   saved as a draft and must be approved before it can be published.

## 3. Build order

1. Tooling, design tokens, UI primitives, toasts, theme.
2. Types, seeded mock data, service contracts + mock implementations.
3. Auth flow (login, forgot, OTP, reset, create password, success, locked,
   unauthorized, session expired, logout confirmation).
4. Portal layout: sidebar, top bar, breadcrumbs, search, notifications, profile menu.
5. Student → Parent → Teacher → Admin portals.
6. Shared AI assistant (floating + page), notification center, global search.
7. Type-check, build, run and check every route in a browser.

## 4. Backend integration (Phase 2) checklist

- Implement `src/services/api/*` against the real API; flip `VITE_USE_MOCK_API=false`.
- Replace mock session with HttpOnly, Secure, SameSite cookies; the HTTP client already
  sends `credentials: "include"` and an `X-CSRF-Token` header read from a cookie.
- Enforce RBAC, tenant isolation, rate limiting and audit trails on the server.
- Proxy every LLM call through the backend: no AI API keys in the browser.
