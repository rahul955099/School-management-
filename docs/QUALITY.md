# Quality foundation (Phase 1 — foundation hardening; extended in Phase 2)

How School Management System's frontend is linted, formatted, tested and checked for accessibility, plus the
contracts prepared for the backend. Read this before adding a feature or a test.

## Commands

| Command | What it does |
|---|---|
| `npm run lint:setup` | One-time: installs the ESLint toolchain into `tools/lint/node_modules`. |
| `npm run lint` / `lint:fix` | ESLint over the whole repo. Errors fail; warnings are reviewed (see below). |
| `npm run format` / `format:check` | Prettier for files added in Phase 1 (tests, `src/shared`, configs). |
| `npm run typecheck` | `tsc -b`: the app, Vite/Vitest/Playwright configs and the e2e tests. |
| `npm run test` | Vitest + React Testing Library in jsdom (`src/**/*.test.ts(x)`). |
| `npm run test:e2e` | Playwright against a dev server on port 5180, using the installed Google Chrome. |
| `npm run check` | lint → typecheck → unit tests → production build. |

## Why ESLint lives in `tools/lint`

The app compiles with **TypeScript 7** (the native compiler). TypeScript 7 no longer ships the
JavaScript compiler API that `typescript-eslint` uses to parse code, and `typescript-eslint`
supports TypeScript up to 6.0. npm cannot install two root versions of `typescript`, so the lint
toolchain has its own `package.json` with **TypeScript 6.0 used for parsing only**.

- `eslint.config.js` (repo root) re-exports `tools/lint/eslint.config.js`.
- Type checking is still done only by `tsc -b` with TypeScript 7.
- In the planned monorepo this folder becomes a shared ESLint config package.
- VS Code's ESLint extension: point `eslint.nodePath` at `tools/lint/node_modules` if it can't find ESLint.

### Rules

- `@eslint/js` recommended, `typescript-eslint` recommended, React Hooks (`rules-of-hooks` error,
  `exhaustive-deps` warn), React Refresh (warn), **jsx-a11y recommended**, `eslint-config-prettier`.
- `src/shared/**` may not import React or app code (`@/...`), so it can move to `packages/shared` unchanged.

### Known warnings (29, reviewed)

- **23 × `react-refresh/only-export-components`.** Development hot-reload hint only; some modules
  export helpers next to components. No runtime effect.
- **6 × `react-hooks/exhaustive-deps`.** All of them reset a form when a dialog opens (`[open, editing]`).
  Adding `form`/`opts` as the rule suggests would re-run the reset on every render and wipe user input.
  Intentional.

## Formatting

`.prettierrc.json` matches the existing style (double quotes, semicolons, trailing commas, 160 columns).
Only files created in Phase 1 are formatted. Running Prettier over the existing ~120 source files would
reflow almost every line, so that is a separate one-shot "format only" commit, to be done only on approval.

## Unit and component tests (Vitest)

| File | Covers |
|---|---|
| `src/shared/shared.test.ts` | Validation primitives, auth schemas, role list in sync with `Role`, pagination wire format and in-memory paging, old import paths still working. |
| `src/constants/navigation.test.ts` | 14 roles and their portals. Every menu link in all six portals resolves to a real route. Admin, platform and driver menu permissions match the permission each route enforces. No role sees a link the route would refuse. Platform, school and driver permissions stay apart (the School Owner has every school permission and no platform permission; the Platform Super Admin has no school permission). |
| `src/components/components.test.tsx` | Button loading state, accessible form fields, badges, empty state, demo-data indicator, role-filtered navigation (accountant, librarian, super admin, student), route guards. |
| `src/services/services.test.ts` | Mock services are the default. The `listPage` HTTP request format, error mapping, and cookie credentials. Mock `listPage` semantics and copy-on-read. |
| `src/services/roles-phase2.test.ts` | Sign-in for each of the 14 demo accounts, deactivated account, School Owner refused as platform. Mock platform service: refuses every other role, aggregate counts only (no student fields), status changes need a reason and are audited, registration approval creates a trial school once. Mock driver service: refuses other roles, scopes to the driver's own route, minimised student fields, trip rules (verification and checklist before start, no marking while paused, no ending with students on board, critical checklist failures block the trip), guardian contact only during a trip, nothing secret in storage. |

Helpers: `src/test/render.tsx` (`renderWithProviders`, `signInAs`). `src/test/setup.ts` resets the
session and storage after every test.

## Browser tests (Playwright, `e2e/`)

| Spec | Project | Covers |
|---|---|---|
| `routes.spec.ts` | desktop 1440 px | Signs in through the real form as **each of the 14 roles** and opens **every page in that role's menu**. Each page must have no error boundary, no Vite error overlay, no console or page errors, and no horizontal overflow, with the demo badge visible. Also covers detail pages (student profile, class, teacher's student) and the mock-test generate → take → submit flow. |
| `access.spec.ts` | desktop | Signed-out redirect. Student blocked from admin. Accountant blocked from Users (menu and URL). Librarian blocked from Fees. 404 page. Wrong password. Sign-out ends the session, and no password is left in storage. Phase 2: all 14 roles sign in to their own portal; Platform Super Admin blocked from school pages; School Owner and teacher blocked from `/platform`; driver blocked from student academic records and transport admin; deactivated account message; keyboard role picker; driver sign-out confirmation. |
| `platform.spec.ts` | desktop | Platform dashboard and its 11-item menu (no AI assistant, no student names). School filter, search, details, deactivate with a required reason, audit log entry. Registration review (note required to reject, approval creates a trial school). Plan comparison and billing toggle. Support status change. Settings validation. |
| `driver.spec.ts` | desktop | Driver dashboard. Full trip: checklist, verification, start, stop arrival, pickup, drop-off, end. Pause and resume. Simulated face verification failure, retry and Transport Manager approval. OTP alternative. Guardian contact only during a trip, with the logging warning. Checklist validation. Emergency page (112 and simulated alert). Attendance check-in and check-out. |
| `responsive.spec.ts` | tablet 820 px, mobile 412 px | Key pages of all six portals fit the screen (every driver page). The mobile navigation drawer works. Driver controls are at least 44 px tall. |
| `a11y.spec.ts` | desktop | axe-core WCAG 2.1 A/AA on the Phase 1 pages including dark mode, plus 7 platform and 7 driver pages added in Phase 2. Fails on critical/serious violations. Skip-link keyboard check. |

The test server runs on port 5180 with `--bypass-lock`, so it can run next to your own `npm run dev`
(port 5173). Reports go to `playwright-report/` (git-ignored).

Demo credentials in `e2e/support.ts` are the development-only mock accounts from
`src/services/mock/auth.ts`. They protect no real data and do not exist in API mode.

## Demo-data indicator

`src/components/common/demo-mode-indicator.tsx` shows a dashed **"Demo data"** badge in the sticky top
bar of every portal and on the sign-in screens whenever mock services are active. It opens a short
explanation: sample data, simulated sign-in, nothing sent anywhere, resets on reload. It disappears
when `VITE_USE_MOCK_API=false`. The existing in-page development banner is unchanged.

## Pagination contract (for the backend)

Defined once in `src/shared/schemas/pagination.ts` and used by the mock, the HTTP client and tests.

```
GET /students?page=2&pageSize=25&q=sharma&sort=name:asc&filter.status=Active&filter.grade=9&filter.grade=10
→ { "items": [...], "total": 412, "page": 2, "pageSize": 25 }
```

- `page` starts at 1. `pageSize` defaults to 25 and is capped at **100**. Field names are validated
  (letters, digits, `_` and `.`), so nothing arbitrary reaches a query builder.
- Filters are exact matches; repeating a key means "any of". `q` is a free-text search.
- The server applies **tenant and role scoping from the session first**. Filters can only narrow results.
- `CollectionService` gained `listPage(query)` **in addition to** `list()`. Existing screens are
  unchanged; screens move to `listPage` as their endpoints get server paging (Phase 3+).
- `pageResponseSchema(itemSchema)` validates paginated API responses at runtime.

## Shared code (`src/shared`, future `packages/shared`)

- `validation/primitives.ts`: every validation schema previously in `src/lib/validation.ts`, moved
  verbatim. `@/lib/validation` re-exports them, so no import changed. `validateFile(File)` stays in
  the web module and wraps the platform-neutral `validateFileMeta`.
- `constants/phone.ts`: `COUNTRY_CODES`, re-exported from `@/constants`.
- `schemas/auth.ts`: login, OTP, reset and change-password request schemas, plus the role list.
  These describe request shapes only and implement no authentication.
- `schemas/pagination.ts`: see above.

## Accessibility review

Automated (axe-core, WCAG 2.1 AA): **0 critical/serious violations on 18 audited pages** (light and
dark). The review found and fixed:

| Issue | Fix |
|---|---|
| Light-theme status colours below 4.5:1. Success green was 3.4:1 on white, so white text on success buttons also failed. | Darkened `--success`, `--destructive` and `--info` (light theme only). Badge text is mixed toward the foreground so it stays readable on tinted panels. The chart palette is unchanged. |
| Text faded with `opacity`/`/80` below 4.5:1: sidebar group labels, completed timetable periods, timetable cells, child chip, syllabus lines. | Full-contrast text. "Completed" is shown with a muted background and a "Done"/"Completed" label instead of fading. |
| Tabs used as filters (about 12 places) pointed `aria-controls` at panels that don't exist. | `TabsTrigger` keeps `aria-controls` only while its panel is rendered (one component fix). |
| Accessible names that hid the visible text (WCAG 2.5.3): search, profile menu, child switcher, timetable slots, demo badge. | Visible text is now part of each name; extra context is added as screen-reader-only text. |
| Attendance calendar used `grid`/`gridcell` without rows. Future dates were 1.8:1. | List semantics with a spoken label per day. Future days use readable text with a dashed outline. |
| `aria-label` on the loading skeleton without a role. | `role="status"`. |
| Form upload control had `aria-invalid` on a `<button>`. | Error linked through `aria-describedby`. |

Already in place and verified: skip link to main content, visible focus rings, labelled form fields
with `aria-invalid` and `aria-describedby`, reduced-motion support, keyboard-operable table rows,
`lang="en"`.

Still needed (manual): a screen-reader pass (NVDA on Windows, TalkBack on Android), and a full
keyboard-only pass through complex widgets (timetable editor, chat, mock test).
