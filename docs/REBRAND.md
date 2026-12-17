# Rename: AI Acharya → School Management System (2026-12-16)

This is the only document that still uses the old name; it records the rename so it can be traced
and reversed. The product is now **School Management System**. The fictional demo school is
**Springdale Public School**. Demo email addresses use the reserved `.example` domain.

## What changed

| Area | Before | After |
|---|---|---|
| Product name, page title, logo, sign-in, emails, TOTP issuer, Swagger title, docs | AI Acharya | School Management System |
| Tagline | AI-Powered School Management & Learning Platform | Run your whole school from one place |
| Demo school | AI Acharya International School (`sch_aais`, `AAIS/…`, `AAIS-T…`) | Springdale Public School (`sch_sps`, `SPS/…`, `SPS-T…`) |
| School demo accounts | `…@aiacharya.edu.in`, `…@students.aiacharya.edu.in` | `…@springdale.example`, `…@students.springdale.example` |
| Platform demo accounts, support | `…@aiacharya.app`, `support@aiacharya.example` | `…@sms.example`, `support@sms.example` |
| Domains in docs | `platform.aiacharya.com`, `app.aiacharya.com` | `platform.sms.example`, `app.sms.example` (placeholders until a real domain is chosen) |
| AI features | AI Study Assistant, AI Teaching Assistant, AI Insights, AI Mock Tests | Study Assistant (Demo), Teaching Assistant (Demo), Insights Assistant (Demo), Practice Tests (Demo). Every assistant screen says its answers are pre-written samples and that no AI model is connected. Routes (`/…/ai-assistant`, `/student/mock-tests`) and the `ai.use` permission key are unchanged. |
| Role picker | Student, Parent, Teacher, School staff, Bus driver, Platform team | The six role families: Student, Parent, Teacher, School Staff, Bus Driver, Platform Admin (`ROLE_FAMILIES` in `src/constants/roles.ts`) |

### Internal identifiers

| Kind | Before | After |
|---|---|---|
| Session cookies (API) | `__Host-acharya_sid`, `__Host-acharya_psid` | `__Host-sms_sid`, `__Host-sms_psid` |
| Browser storage keys | `acharya-session`, `acharya-ui`, `acharya-mock-test`, `acharya-system-settings` | `sms-session`, `sms-ui`, `sms-mock-test`, `sms-system-settings` |
| Browser event | `acharya:session-expired` | `sms:session-expired` |
| Packages | `ai-acharya-frontend`, `@acharya/api`, `@acharya/shared`, `@ai-acharya/lint-tooling` | `school-management-system`, `@sms/api`, `@sms/shared`, `@sms/lint-tooling` |
| Docker env variables | `ACHARYA_MIGRATOR_PASSWORD`, `ACHARYA_APP_PASSWORD`, `ACHARYA_PLATFORM_PASSWORD`, `ACHARYA_BACKUP_PASSWORD` | `DB_MIGRATOR_PASSWORD`, `DB_APP_PASSWORD`, `DB_PLATFORM_PASSWORD`, `DB_BACKUP_PASSWORD` |
| Script/test env variables | `ACHARYA_SHARED_DIR`, `ACHARYA_PG_CONTAINER` | `SMS_SHARED_DIR`, `PG_CONTAINER` |
| Log/connection names, Nest metadata keys | `acharya-api`, `acharya-seed`, `acharya:realm`, … | `sms-api`, `sms-seed`, `sms:realm`, … |

## Everyone is signed out once

The session cookie and browser storage names changed, so:

- **Real-API mode:** existing `__Host-acharya_*` cookies are no longer read. Every user, school and
  platform, must sign in again once. Old server-side sessions in Redis simply expire (they are never
  reused). Platform admins keep their enrolled authenticator; only the label shown in the app changes
  for new enrolments.
- **Mock mode:** the old `acharya-*` storage entries are ignored, so the demo session, theme,
  in-progress practice test and admin system settings reset to defaults once. The old entries can be
  cleared from the browser's site data; they contain no secrets.

## Local configuration

`infra/docker/.env` (git-ignored) had its four variable names renamed in place; values were not
changed or printed. A copy of the file as it was is kept outside the repository in
`../AI-SCHOOL-backups/pre-rebrand-env-20261216-1505/` with instructions to undo. `apps/api/.env`
needed no change. Anyone else with a local `infra/docker/.env` must rename the same four variables
(see `infra/docker/.env.example`). The running containers are unaffected; the next
`docker compose up` recreates the Postgres container with the new variable names and keeps the data
volume (the init script only runs on an empty volume).

## Deliberately kept (database-related)

These still contain "acharya" and are not visible to users:

- PostgreSQL roles `acharya_migrator`, `acharya_app`, `acharya_platform`, `acharya_public`,
  `acharya_backup`, `acharya_definer_auth`, `acharya_definer_stats`, `acharya_definer_audit`, and the
  databases `acharya` and `acharya_test`. Renaming them needs a new migration, new connection strings
  and new grants; deferred by decision.
- The frozen migration `20261210000100_security` (role names, header comment, the
  `acharya-audit-genesis:` hash seed). Editing it would change its checksum, and the audit-chain seed is
  part of every stored hash.
- The Docker Compose project name `acharya` and container `acharya-postgres-1`: the project name
  prefixes the data volumes, so renaming it would start an empty database.
- Rows already in local databases (for example the seeded platform name) keep the old text until the
  database is reseeded. No database was modified by the rename.

## Unchanged

All 14 roles, their keys and permissions; every route; the API endpoints and error contract; the
database schema and migrations; SaaS plans, prices and the subscription design (plan marketing text
such as "AI study & teaching assistants" and the "AI queries / month" limit belong to that design and
were left as they are).
