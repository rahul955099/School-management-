# AI Acharya — School Management & Learning Ecosystem (Frontend, Phase 1)

A frontend-only school ERP covering four portals: Student, Parent, Teacher and Admin. The Admin portal serves 9 staff roles, giving 12 roles in all. It includes a role-aware AI assistant.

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

> If `VITE_USE_MOCK_API` is not set, the app runs in **mock mode** (demo accounts and sample data are bundled). Set `VITE_USE_MOCK_API=false` for any deployed build.

## Demo accounts (mock mode only)

Open **"Development only: demo accounts"** on the sign-in page and click an account to fill it in.

| Role | Sign-in |
|---|---|
| Student | aarav.sharma@students.aiacharya.edu.in |
| Parent / Guardian | rajesh.sharma@example.com (two children) |
| Teacher | priya.venkatesh@aiacharya.edu.in |
| School Super Admin | superadmin@aiacharya.edu.in |
| School Administrator | admin@aiacharya.edu.in |
| Principal / Vice Principal | principal@ / vp@aiacharya.edu.in |
| Accountant | accounts@aiacharya.edu.in |
| HR Manager | hr@aiacharya.edu.in |
| Librarian | library@aiacharya.edu.in |
| Transport Manager | transport@aiacharya.edu.in |
| Receptionist | frontdesk@aiacharya.edu.in |

- **Password:** every demo account uses the password `Demo@1234`.
- **One-time code:** the password-reset OTP is `123456`.
- **Locked account:** `locked@aiacharya.edu.in` demonstrates the locked-account flow.
- **Lockout:** five wrong passwords also lock any account.

Each admin role sees only the modules and actions its permissions allow. Use the Super Admin account to see everything.

## What's included

| Area | Screens |
|---|---|
| Authentication | Sign in by email or mobile, forgot password, OTP verification, reset/create password with strength rules, password changed, account locked, session expired, unauthorised (403) and not found (404) |
| Student | Dashboard, timetable (daily and weekly), assignments (upload and history), subjects and materials, AI mock tests (setup, timed test, analysis, review), achievements and certificates, AI study assistant |
| Parent | Child switcher, dashboard, attendance calendar, performance and report card, assignments, exams and events (.ics export), health card, fees (invoices, receipts, mock payment), messages and meetings |
| Teacher | Dashboard, classes and class detail, students, attendance register (unsaved-change guard), assignments and grading, exams (marks entry, publish, question bank), performance analytics, calendar and leave, AI teaching assistant (draft → review → use) |
| Admin | Dashboard and AI insights, school profile, admissions pipeline, students (promote, transfer, alumni), teachers and staff (leave, payroll), academic setup, timetable editor with clash detection, attendance, examinations and results, fees, finance, transport, library, inventory, communication (broadcast, emergency, notices, templates), users and permissions (audit trail), reports, settings |
| Shared | Global search (Ctrl+K), notification center and preferences, messages, notices, profile/security/privacy settings, light/dark/system theme, floating AI assistant |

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

## AI safeguards

- The assistant is role-scoped. Mock answers use only data the signed-in user can see, and each answer cites its sources.
- Predictions (grades, revenue forecasts, at-risk students) are labelled **estimates**. The assistant never takes automatic decisions about a child.
- Teacher AI tools produce **drafts**. Copy and download stay disabled until the teacher ticks "I have reviewed this". The admin setting requiring teacher review cannot be switched off.
- All AI replies in Phase 1 are mock responses. No AI provider is called from the browser.

## Known limitations (Phase 1)

- **Mock data lives in memory.** A full page reload resets it to the seed.
  - UI preferences, the session, the in-progress mock test and admin system settings do persist.
- **System settings** (Admin → Settings → System) are saved in this browser only.
  - In production they belong on the server, which enforces them.
- **Permission matrix edits** are saved by the mock service, but in-app gating still uses the static role → permission map in `constants/permissions.ts`.
- **Attendance remarks** are not persisted by the mock attendance service.
- **Timetable substitute finder** is informational: it lists free teachers but does not create substitution records.
- **Payments, SMS and email** are simulated; delivery counts are generated by the mock.
- **PDF export** uses the browser print dialog ("Save as PDF"), so pop-ups must be allowed.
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
- [ ] End-to-end tests (Playwright), accessibility audit (axe), i18n (Hindi/Telugu)

See also [docs/DEVELOPMENT_PLAN.md](docs/DEVELOPMENT_PLAN.md).
