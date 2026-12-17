# School Management System API (Phase 3)

NestJS 12 + Prisma 7 + PostgreSQL 18 + Redis 8. Authentication (school and platform realms), platform administration, school onboarding and the multi-tenant foundation. Design: [docs/architecture/PHASE-3-ARCHITECTURE.md](../../docs/architecture/PHASE-3-ARCHITECTURE.md) (section 13 records what was built).

## Local setup

Requirements: Node 24+, Docker Desktop.

```sh
# 1. Database and Redis (127.0.0.1:5433 and 127.0.0.1:6391)
cp infra/docker/.env.example infra/docker/.env      # then put random passwords in it
docker compose -f infra/docker/docker-compose.yml up -d

# 2. API configuration (generates apps/api/.env from infra/docker/.env; keeps existing secrets)
node infra/scripts/write-api-env.mjs

# 3. Install, migrate, seed reference data, run
cd apps/api
npm install
npx prisma migrate deploy
npm run db:seed
npm run build && npm start          # http://localhost:8088/api/v1, Swagger at /api/docs
```

The first Platform Super Admin: `npm run platform:create-admin -- --email ops@example.com --name "Full Name"` prints a one-time invitation token (72 h). Accept it with `POST /api/v1/platform/auth/invitations/accept`, then sign in and enrol an authenticator app. No password is ever printed or stored by the script.

Frontend against this API: in the repository root `.env.local`, set `VITE_USE_MOCK_API=false` and `VITE_API_BASE_URL=http://localhost:8088/api/v1`.

Phase 3 has **no real SMS or email provider**. Invitations and one-time codes are written to the API log by the development adapter (`[dev-only delivery, not sent]`), and the API refuses to start in production with that adapter.

## Commands

| Command | What it does |
|---|---|
| `npm run typecheck` | TypeScript 6 check (separate from the frontend's TypeScript 7) |
| `npm run build` | Prisma client + SWC build to `dist/` |
| `npm test` | All API tests against a fresh `acharya_test` database and Redis db 15 (Docker stack required) |
| `npx prisma migrate deploy` | Apply migrations (as `acharya_migrator`) |
| `npm run db:seed` | Permissions, role templates, plans, platform settings (idempotent) |
| `sh scripts/reset-db.sh acharya` | Development only: drop and recreate the dev database |

## Tests

- `test/db/*`: real PostgreSQL. Security catalogue (RLS forced, SECURITY DEFINER hardening, role rights), cross-tenant isolation for every school-owned table, role privileges, audit hash chain, and backup/restore verification.
- `test/http/*`: the whole application over HTTP. Session fixation, CSRF and Origin checks, the school picker, cross-tenant access and privilege escalation, password flows, platform TOTP and recovery codes, onboarding end to end, health.

## Migrations

Migrations live in `prisma/migrations`. `foundation` is generated from `schema.prisma`; `security` is hand-written: schemas, roles' grants, RLS policies, SECURITY DEFINER functions and the audit chain. A schema change is a new migration, never an edit to an applied one. Before production, every migration is reviewed for: RLS on any new `school_id` table (the catalogue test fails otherwise), grants, and definer-function rules.

## Backup and restore check

```sh
docker exec -i acharya-postgres-1 sh -s -- acharya < infra/scripts/backup-verify.sh        # add "1" after acharya to keep the dumps
```

It prints `BACKUP-VERIFY: PASS` only if the full dump restores with identical row counts, RLS and policies, restricted definer functions and valid audit chains, and the separate audit-only dump is complete.
