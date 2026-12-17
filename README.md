# School Management System

Run your whole school from one place. Sample school: **Springdale Public School** (fictional).

> Renamed from "AI Acharya" on 2026-12-16. See [docs/REBRAND.md](docs/REBRAND.md) for what changed, what was kept and why existing sign-ins end once.

A frontend-only multi-school ERP covering six portals: Student, Parent, Teacher, Admin, Platform and Driver. The Admin portal serves 9 school staff roles (including the School Owner / Super Admin). The Platform portal serves the Platform Super Admin, who runs the SaaS across schools, and the Driver portal serves bus drivers: 14 roles in all, shown in the interface as six role families: Student, Parent, Teacher, School Staff, Bus Driver and Platform Admin. The four school portals include a role-aware **Assistant (Demo)**: its answers are pre-written samples, and no AI model is connected.

Phase 1 runs entirely in the browser against **mock services**. Every screen, form and button works against seeded Indian sample data (₹ INR, +91 mobiles), and real HTTP implementations are wired to the same interfaces, ready for the Phase 2 backend.

> ⚠️ **Development build.** Sign-in is simulated in the browser and is **not secure**. Route guards and permission checks are UX conveniences only; the backend must enforce authentication, authorisation and data scoping.

## Quick start

```bash
npm install
cp .env.example .env.local      # VITE_USE_MOCK_API=true by default
npm run dev                     # http://localhost:5173
npm run build                   # type-check + production build
npm run typecheck
```

Requires Node.js 20.19+ or 22.12+ (Vite requirement).

### Quality checks

```bash
npm run lint:setup              # once: installs the isolated ESLint toolchain in tools/lint
npm run lint                    # ESLint (TypeScript, React hooks, jsx-a11y)
npm run format:check            # Prettier (new/test files; see docs/QUALITY.md)
npm run typecheck               # tsc -b: app, configs, unit and e2e tests
npm run test                    # Vitest + React Testing Library (unit/component)
npm run test:e2e                # Playwright in your installed Chrome (routes, roles, responsive, axe)
npm run check                   # lint + typecheck + unit tests + production build
```

Details, conventions and the accessibility review are in [docs/QUALITY.md](docs/QUALITY.md).

> If `VITE_USE_MOCK_API` is not set, the app runs in **mock mode** (demo accounts and sample data are bundled). Set `VITE_USE_MOCK_API=false` for any deployed build.

## Demo accounts (mock mode only)

Open **"Development only: demo accounts"** on the sign-in page and click an account to fill it in.

| Role | Sign-in |
|---|---|
| Student | aarav.sharma@students.springdale.example |
| Parent / Guardian | rajesh.sharma@example.com (two children) |
| Teacher | priya.venkatesh@springdale.example |
| Platform Super Admin | platform@sms.example (all schools; no student records) |
| School Owner / Super Admin | superadmin@springdale.example |
| School Administrator | admin@springdale.example |
| Principal / Vice Principal | principal@ / vp@springdale.example |
| Accountant | accounts@springdale.example |
| HR Manager | hr@springdale.example |
| Librarian | library@springdale.example |
| Transport Manager | transport@springdale.example |
| Receptionist | frontdesk@springdale.example |
| Bus Driver | driver@springdale.example (bus 3, route R3) |

- **Password:** every demo account uses the password `Demo@1234`.
- **One-time code:** the password-reset OTP is `123456`.
- **Locked account:** `locked@springdale.example` demonstrates the locked-account flow.
- **Deactivated account:** `inactive@springdale.example` (choose School staff → Receptionist) shows the account-deactivated message.
- **Driver identity check:** face verification is simulated (no camera is opened). The one-time code alternative is `123456`.
- **Lockout:** five wrong passwords also lock any account.

Each admin role sees only the modules and actions its permissions allow. Use the School Owner / Super Admin account to see every school module. The Platform Super Admin has platform permissions only and cannot open any school portal.

### Platform and Driver portals (Phase 2)

- **Platform** (`/platform`): dashboard, school management (search, status filter, details, activate/deactivate with an audit-logged reason), registration review, subscription plans and overview, platform users, analytics, support tickets, notifications, audit logs and settings. It shows school-level aggregate counts only. Revenue and plan prices are sample figures; **no payment is processed**.
- **Driver** (`/driver`, mobile-first): dashboard, trip management (start, pause, resume, stop arrivals, end), student pickup and drop-off, vehicle checklist, simulated GPS, simulated face verification with OTP and Transport Manager approval alternatives, attendance, trip history, profile and emergency support. The mock driver service resolves the bus and route from the session, so a driver sees only students on their own route: first name and last initial, class and stop. A guardian's phone is shown only on request during a running trip, and each view is audit-logged.

## What's included

| Area | Screens |
|---|---|
| Authentication | Sign in by email or mobile, forgot password, OTP verification, reset/create password with strength rules, password changed, account locked, session expired, unauthorised (403) and not found (404) |
| Student | Dashboard, timetable (daily and weekly), assignments (upload and history), subjects and materials, practice tests (demo; setup, timed test, analysis, review), achievements and certificates, Study Assistant (Demo) |
| Parent | Child switcher, dashboard, attendance calendar, performance and report card, assignments, exams and events (.ics export), health card, fees (invoices, receipts, mock payment), messages and meetings |
| Teacher | Dashboard, classes and class detail, students, attendance register (unsaved-change guard), assignments and grading, exams (marks entry, publish, question bank), performance analytics, calendar and leave, Teaching Assistant (Demo) (draft → review → use) |
| Admin | Dashboard and Insights Assistant (Demo), school profile, admissions pipeline, students (promote, transfer, alumni), teachers and staff (leave, payroll), academic setup, timetable editor with clash detection, attendance, examinations and results, fees, finance, transport, library, inventory, communication (broadcast, emergency, notices, templates), users and permissions (audit trail), reports, settings |
| Shared | Global search (Ctrl+K), notification center and preferences, messages, notices, profile/security/privacy settings, light/dark/system theme, floating Assistant (Demo) |

Tables support search, filters, sorting, pagination, row selection and export to CSV, Excel or a print-ready PDF.

Destructive actions use confirmation dialogs; high-risk actions also require a typed confirmation or a reason.

## Architecture

```
src/
  app/            providers, router, layouts, route guards
  components/     ui primitives · common · forms · charts · navigation · data-display (DataTable, CrudTable)
  features/<module>/   pages and module components
  services/
    contracts.ts  service interfaces: the integration seam for the backend
    mock/         in-browser implementations + seeded data (development only)
    api/          HTTP implementations of the same interfaces
    index.ts      picks mock or api via VITE_USE_MOCK_API
  store/          Zustand: session (no secrets), UI prefs, mock-test state, system settings
  lib/            formatting (INR, dates, +91), validation (Zod), export
  constants/      roles, permissions, per-portal navigation
  types/          domain models
```

Moving to the real backend means setting `VITE_USE_MOCK_API=false` and `VITE_API_BASE_URL`, then implementing the endpoints listed in `src/services/api/index.ts`. No page imports mock code directly.

## Security notes

- No passwords, OTPs or secrets are stored in localStorage or sessionStorage, and none are logged.
  - The session store holds only the user profile, role and expiry.
  - "Keep me signed in" selects localStorage; otherwise sessionStorage is used.
- Never put API keys (LLM, SMS, payment) in `VITE_*` variables. Vite bundles them into public JavaScript.
- The payment dialog is labelled **Development mode — no real money**. It never collects card numbers; a real gateway (for example Razorpay Checkout) must handle card data in Phase 2.
- Temporary credentials generated in *Users & permissions* are:
  - random (`crypto.getRandomValues`);
  - shown once and masked by default;
  - expected to be changed at first sign-in.
- Frontend checks are not security. The server must enforce:
  - authentication and session expiry;
  - role and permission checks on every request;
  - per-student data scoping (a parent sees only their own children, a teacher only their own classes);
  - rate limiting, account lockout and audit logging.

## Assistant (Demo) safeguards

- The assistant is role-scoped. Mock answers use only data the signed-in user can see, and each answer cites its sources.
- Predictions (grades, revenue forecasts, at-risk students) are labelled **estimates**. The assistant never takes automatic decisions about a child.
- Teacher assistant tools produce **drafts**. Copy and download stay disabled until the teacher ticks "I have reviewed this". The admin setting requiring teacher review cannot be switched off.
- All assistant replies are mock responses, labelled "Demo" in the interface. No AI provider is called, and none must be presented as production AI until a real, server-side provider exists.

## Known limitations (Phases 1–2)

- **Mock data lives in memory.** A full page reload resets it to the seed.
  - UI preferences, the session, the in-progress mock test and admin system settings do persist.
- **System settings** (Admin → Settings → System) are saved in this browser only.
  - In production they belong on the server, which enforces them.
- **Permission matrix edits** are saved by the mock service, but in-app gating still uses the static role → permission map in `constants/permissions.ts`.
- **Attendance remarks** are not persisted by the mock attendance service.
- **Timetable substitute finder** is informational: it lists free teachers but does not create substitution records.
- **Payments, SMS and email** are simulated; delivery counts are generated by the mock.
- **PDF export** uses the browser print dialog ("Save as PDF"), so pop-ups must be allowed.
- **Platform and driver state** (school status changes, registration decisions, trips, checklists, verification) is kept in memory and resets on reload.
- **Face verification, GPS, emergency alerts and the Transport Manager approval are simulated.** No camera, location, SMS or notification is used; the approval arrives automatically after a few seconds.
- **Platform users** are read-only (no invite/remove until the backend exists).
- **Bundle size:** the charting library makes a ~500 kB lazy-loaded chunk that only loads on pages with charts.

## Phase 2 checklist

- [ ] Backend implementing `services/contracts.ts`:
  - [ ] Auth with httpOnly secure cookies, refresh-token rotation and CSRF protection
  - [ ] Server-side RBAC and data scoping
- [ ] Real OTP delivery (SMS/email), 2FA for administrative roles, and account lockout on the server
- [ ] Payment gateway integration with webhooks and reconciliation; receipts generated server-side
- [ ] AI gateway on the server:
  - [ ] Retrieval scoped to the user's permissions, with prompt-injection defences
  - [ ] Moderation, audit logs and a teacher review workflow
- [ ] File storage with virus scanning for uploads (assignments, documents, logos)
- [ ] WebSocket/SSE for notifications and messages; live GPS for transport
- [ ] Persist the permission matrix and drive `useCan()` from the server
- [x] End-to-end tests (Playwright) and automated accessibility audit (axe): added in foundation hardening, see [docs/QUALITY.md](docs/QUALITY.md)
- [ ] Manual screen-reader pass (NVDA/TalkBack), i18n (Hindi/Telugu)

See also [docs/DEVELOPMENT_PLAN.md](docs/DEVELOPMENT_PLAN.md).
