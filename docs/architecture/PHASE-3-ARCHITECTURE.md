# AI Acharya — Phase 3 Architecture: Multi-School SaaS and Backend Foundation

**Status:** proposal for review. Nothing in this document has been implemented. The existing frontend has not been moved or changed.
**Stack:** NestJS · PostgreSQL · Prisma · Redis · Swagger (OpenAPI) · Docker.

This document covers the ten Phase 3 design tasks and the eight deliverables requested before implementation:

| Deliverable | Section |
|---|---|
| Proposed repository structure | [1](#1-repository-structure-and-monorepo-migration) |
| Multi-tenant architecture | [2](#2-multi-tenant-saas-architecture) |
| Database ER diagram | [3](#3-database-er-model) |
| Database schema | [4](#4-database-schema) |
| Authentication architecture | [5](#5-authentication-and-authorization) |
| Tenant isolation strategy | [6](#6-tenant-isolation-and-database-security) |
| API endpoint plan | [7](#7-api-endpoint-plan) |
| Audit logging | [8](#8-audit-logging) |
| Migrations, backups and error handling | [9](#9-migrations-backups-and-error-handling) |
| Security threat assessment | [10](#10-security-threat-assessment) |
| Migration and rollback plan | [11](#11-migration-and-rollback-plan) |
| Implementation steps, scope and open decisions | [12](#12-phase-3-implementation-scope-steps-and-decisions) |

---

## 0. Starting point (inspected)

- **Git:** one commit (`b3ce7e0`, Phase 1 initial). All Phase 1 hardening and Phase 2 work (72 paths, including the six pending tagline edits) is **uncommitted**. A pre-Phase 2 backup exists in `../AI-SCHOOL-backups/`.
- **Frontend:** React 19, TypeScript 7 (native compiler), Vite 8, 14 roles, 6 portals, 98 routes; 77 unit and 101 browser tests passing.
- **Service seam:** `src/services/contracts.ts` defines 16 service interfaces. `src/services/api/*` already implements them over HTTP with the conventions the backend must honour:
  - base URL `/api/v1`;
  - session in an **HttpOnly cookie**, sent with `credentials: "include"`; the frontend never sees a token;
  - CSRF: server sets a readable `XSRF-TOKEN` cookie, client echoes it in `X-CSRF-Token` on unsafe methods;
  - errors as `{ code, message }` with codes `INVALID_CREDENTIALS | ACCOUNT_LOCKED | ACCOUNT_DISABLED | ROLE_MISMATCH | INVALID_OTP | OTP_EXPIRED | SESSION_EXPIRED | FORBIDDEN | NOT_FOUND | VALIDATION | CONFLICT | NETWORK | UNKNOWN`;
  - pagination wire format `?page=&pageSize=&q=&sort=field:dir&filter.k=v` → `{ items, total, page, pageSize }` (`src/shared/schemas/pagination.ts`);
  - AI streaming over SSE (`data: {"delta": "..."}`).
- **Shared code:** `src/shared` (zod schemas, role ids, validation primitives, pagination) has no React/app imports, so it can become `packages/shared` unchanged.
- **Tooling on this machine:** Node 24.13, Docker 29.6. PostgreSQL and Redis are not installed locally; they will run in Docker.

---

## 1. Repository structure and monorepo migration

### 1.1 Target layout (npm workspaces)

```
ai-acharya/                          (repository root, current folder)
├─ apps/
│  ├─ web/                           ← current frontend, moved with `git mv` (history kept)
│  │  ├─ src/  e2e/  public/  index.html  vite.config.ts  playwright.config.ts …
│  │  └─ package.json                (name: @acharya/web)
│  ├─ api/                           ← NEW NestJS service
│  │  ├─ src/
│  │  │  ├─ main.ts                  (bootstrap, helmet, cookies, CSRF, Swagger, shutdown hooks)
│  │  │  ├─ app.module.ts
│  │  │  ├─ config/                  (zod-validated env; fails fast on missing secrets)
│  │  │  ├─ common/                  (errors, filters, interceptors, pagination, request-id, logging)
│  │  │  ├─ database/                (PrismaService, TenantDb, PlatformDb, StatsDb, tx helpers)
│  │  │  ├─ auth/                    (school-user realm: sessions, passwords, OTP, invitations)
│  │  │  ├─ platform-auth/           (platform-staff realm: separate sessions, TOTP)
│  │  │  ├─ authz/                   (permission guard, policies, @RequirePermission)
│  │  │  ├─ tenancy/                 (tenant context resolution, school switching)
│  │  │  ├─ platform/                (schools, plans, subscriptions, registrations, support, settings)
│  │  │  ├─ onboarding/              (public registration, provisioning, owner invitation, setup checklist)
│  │  │  ├─ schools/                 (school profile, memberships, roles, permissions for school admins)
│  │  │  ├─ audit/                   (audit writer, query endpoints, hash chain)
│  │  │  ├─ health/                  (liveness/readiness)
│  │  │  └─ …later domain modules (students, attendance, fees, transport, …)
│  │  ├─ prisma/
│  │  │  ├─ schema.prisma
│  │  │  ├─ migrations/              (Prisma SQL + hand-written RLS/grant SQL in the same migration)
│  │  │  └─ seed/                    (plans, permission catalogue, system roles; dev-only demo data)
│  │  ├─ test/
│  │  │  ├─ tenant-isolation/        (cross-tenant tests against a real PostgreSQL)
│  │  │  └─ e2e/                     (HTTP tests with supertest)
│  │  └─ package.json                (name: @acharya/api)
│  └─ mobile/                        (reserved; not created until its phase)
├─ packages/
│  └─ shared/                        ← moved from src/shared (zod schemas, roles, permissions, pagination)
│     └─ package.json                (name: @acharya/shared; builds to ESM + .d.ts)
├─ infra/
│  ├─ docker/
│  │  ├─ docker-compose.yml          (postgres, redis, api; dev only)
│  │  └─ postgres/init/              (database roles; no passwords in files — from env/secrets)
│  └─ env/
│     └─ .env.example                (names only, no values)
├─ tools/lint/                       (existing isolated ESLint toolchain, extended to apps/api)
├─ docs/
└─ package.json                      (workspaces: ["apps/*", "packages/*"]; root scripts call each workspace)
```

**Why npm workspaces, not Turborepo/Nx now:** the project already uses npm; two apps and one package do not need a task orchestrator. Turborepo can be added later without moving files.

### 1.2 Toolchain notes

- **TypeScript version for the API.** The frontend uses the TypeScript 7 native compiler. NestJS relies on legacy decorators and `emitDecoratorMetadata`. I will verify at the start of implementation whether TypeScript 7 supports both; if not, `apps/api` pins its own TypeScript 5.x/6.x (the same isolation pattern already used for `tools/lint`) and builds with SWC. Type checking of `packages/shared` runs under both.
- **Validation shared with the frontend:** request bodies are validated with the zod schemas in `@acharya/shared` (through a zod validation pipe), so the browser and the server apply identical rules (phone `+91`, password policy, pagination limits). Swagger documents are generated from the same schemas.
- **Versions:** current NestJS major, current Prisma major, PostgreSQL 18 (native `uuidv7()`), Redis 7/8 or Valkey. Exact versions are pinned during step 2 of implementation after checking compatibility with Node 24.

---

## 2. Multi-tenant SaaS architecture

### 2.1 Tenancy model

| Option | Isolation | Cost / operations | Decision |
|---|---|---|---|
| Database per school | Strongest | One DB per school: migrations × N, connection pools × N | Not now. Reserve for Enterprise customers that contractually need it. |
| Schema per school | Strong | Migrations × N, catalog bloat with hundreds of schools | No. |
| **Shared schema, `school_id` on every tenant row, PostgreSQL RLS** | Strong when enforced in the database, not just the app | One migration path, one pool, simple analytics | **Chosen.** |

**Tenant = school** (the `schools` row). Campuses/branches are rows *inside* a tenant (`campuses`), because a school's staff and students move between its own campuses. School groups/trusts (Enterprise) are modelled with a nullable `schools.group_id` for later; a group never bypasses per-school isolation.

### 2.2 Two identity realms (Platform Super Admin ≠ School Owner)

```
                 ┌───────────────────────── PLATFORM REALM ─────────────────────────┐
                 │ platform_staff, platform_sessions, plans, schools (registry),     │
                 │ subscriptions, registrations, support, platform settings/audit    │
  platform.      │ Login: POST /api/v1/platform/auth/login  (TOTP mandatory)         │
  aiacharya.com  │ Cookie: __Host-acharya_psid   DB role: acharya_platform           │
                 │ NO grants on school domain tables (students, fees, attendance …)  │
                 └───────────────────────────────────────────────────────────────────┘
                 ┌────────────────────────── SCHOOL REALM ───────────────────────────┐
                 │ users (global identity), school_memberships (user × school × role)│
  app.           │ all school data, every row carries school_id, RLS enforced        │
  aiacharya.com  │ Login: POST /api/v1/auth/login                                    │
                 │ Cookie: __Host-acharya_sid    DB role: acharya_app                │
                 └───────────────────────────────────────────────────────────────────┘
```

- Platform staff and school users are **different tables, different sessions, different cookies, different DB roles**. A person who is both a platform employee and a school owner has two separate accounts.
- The **School Owner / Super Admin** is a school membership with the `super_admin` role: all *school* permissions for *that school only*.
- The **Platform Super Admin** sees school registry data and aggregate counts. It cannot read student, parent, staff, fee or attendance rows; the `acharya_platform` database role has no privileges on those tables. Read-only support access to a school requires an explicit, time-limited grant from that school's owner (section 6.6).

### 2.3 Runtime components

```
 Browser (apps/web) ──HTTPS──► Reverse proxy / load balancer (TLS, HSTS, body size limits)
                                   │
                                   ▼
                       NestJS API (stateless, N instances)
                        │        │            │
           Redis ◄──────┘        │            └──► Object storage (documents; presigned URLs) [later]
 (sessions, rate limits,         ▼
  OTP, queues)           PostgreSQL (primary + PITR; read replica later)
                         roles: acharya_app · acharya_platform · acharya_stats · acharya_migrator
```

- The API is stateless; any instance can serve any request (sessions are in Redis).
- Background jobs (emails, provisioning steps, exports) use BullMQ queues on Redis with a transactional outbox table, so a job is only enqueued if its transaction commits.

---

## 3. Database ER model

### 3.1 Foundation: platform, identity, RBAC, subscriptions, onboarding, audit (built in Phase 3)

```mermaid
erDiagram
  SCHOOL_GROUPS ||--o{ SCHOOLS : "optional (Enterprise)"
  PLANS ||--o{ PLAN_VERSIONS : "priced as"
  PLAN_VERSIONS ||--o{ SCHOOL_SUBSCRIPTIONS : "subscribed at"
  SCHOOLS ||--o{ SCHOOL_SUBSCRIPTIONS : has
  SCHOOL_SUBSCRIPTIONS ||--o{ SUBSCRIPTION_EVENTS : "history"
  SCHOOLS ||--|| SCHOOL_SETTINGS : configures
  SCHOOLS ||--o{ CAMPUSES : has
  SCHOOL_REGISTRATIONS ||--o| SCHOOLS : "provisions"
  SCHOOL_REGISTRATIONS ||--o{ REGISTRATION_DOCUMENTS : attaches
  PLATFORM_STAFF ||--o{ SCHOOL_REGISTRATIONS : reviews
  PLATFORM_STAFF ||--o{ PLATFORM_SESSIONS : "signs in"
  PLATFORM_STAFF ||--o{ SUPPORT_ACCESS_GRANTS : receives
  SCHOOLS ||--o{ SUPPORT_ACCESS_GRANTS : grants
  SCHOOLS ||--o{ SUPPORT_TICKETS : raises
  USERS ||--o{ SCHOOL_MEMBERSHIPS : "belongs to schools via"
  SCHOOLS ||--o{ SCHOOL_MEMBERSHIPS : has
  SCHOOL_MEMBERSHIPS ||--o{ MEMBERSHIP_ROLES : holds
  ROLES ||--o{ MEMBERSHIP_ROLES : "assigned in"
  ROLES ||--o{ ROLE_PERMISSIONS : grants
  PERMISSIONS ||--o{ ROLE_PERMISSIONS : "granted by"
  SCHOOLS ||--o{ ROLES : "custom roles"
  USERS ||--o{ USER_SESSIONS : "signs in"
  USERS ||--o{ USER_CREDENTIALS : authenticates
  SCHOOLS ||--o{ INVITATIONS : sends
  SCHOOLS ||--o{ AUDIT_EVENTS : "school realm"

  SCHOOLS {
    uuid id PK
    text code UK
    text name
    text board
    text city
    text state
    school_status status "active | inactive | trial | suspended"
    text status_reason
    uuid group_id FK "nullable"
    text data_region
    timestamptz created_at
  }
  PLANS { text id PK "trial|basic|standard|premium|enterprise" text name bool is_active }
  PLAN_VERSIONS {
    uuid id PK
    text plan_id FK
    int price_annual_paise "null = quoted"
    int price_monthly_paise
    jsonb limits "students, staff, storage_gb, ai_queries, campuses"
    jsonb features
    date effective_from
  }
  SCHOOL_SUBSCRIPTIONS {
    uuid id PK
    uuid school_id FK
    uuid plan_version_id FK
    subscription_status status "trialing|active|grace|expired|cancelled"
    billing_cycle cycle
    date current_period_start
    date current_period_end
    bool auto_renew
  }
  USERS {
    uuid id PK
    citext email UK "nullable"
    text phone_e164 UK "nullable"
    text full_name
    user_status status "active|disabled|locked"
    timestamptz created_at
  }
  SCHOOL_MEMBERSHIPS {
    uuid id PK
    uuid school_id FK
    uuid user_id FK
    membership_status status "invited|active|suspended|left"
    uuid profile_ref "student/staff/guardian row id"
  }
  ROLES {
    uuid id PK
    uuid school_id FK "null = system template"
    text key "e.g. teacher, accountant"
    role_scope scope "school | platform"
    bool is_system
  }
  PERMISSIONS { text key PK "e.g. students.view" role_scope scope text description }
  PLATFORM_STAFF {
    uuid id PK
    citext email UK
    platform_role role "super_admin|support|billing|onboarding"
    text totp_secret_enc
    staff_status status
  }
  AUDIT_EVENTS {
    uuid id PK "uuidv7"
    timestamptz occurred_at
    realm realm "platform | school"
    uuid school_id "nullable"
    text actor_type
    uuid actor_id
    text action
    text target_type
    uuid target_id
    text outcome
    jsonb changes "redacted"
    bytea prev_hash
    bytea hash
  }
```

### 3.2 School domain (designed now, built feature by feature from Phase 4 on)

Every entity below carries `school_id` and is protected by the same RLS policy. Relationships to other tenant tables use **composite foreign keys `(school_id, id)`**, so a row can never point at another school's row.

```mermaid
erDiagram
  SCHOOLS ||--o{ ACADEMIC_YEARS : runs
  SCHOOLS ||--o{ CAMPUSES : has
  ACADEMIC_YEARS ||--o{ CLASS_SECTIONS : contains
  CAMPUSES ||--o{ CLASS_SECTIONS : hosts
  CLASS_SECTIONS ||--o{ ENROLLMENTS : has
  STUDENTS ||--o{ ENROLLMENTS : "enrolled via"
  STUDENTS ||--o{ STUDENT_GUARDIANS : has
  GUARDIANS ||--o{ STUDENT_GUARDIANS : "is guardian in"
  STAFF ||--o| TEACHER_PROFILES : "may be"
  CLASS_SECTIONS ||--o{ CLASS_SUBJECTS : teaches
  SUBJECTS ||--o{ CLASS_SUBJECTS : "taught as"
  TEACHER_PROFILES ||--o{ CLASS_SUBJECTS : assigned
  CLASS_SUBJECTS ||--o{ TIMETABLE_SLOTS : scheduled
  CLASS_SECTIONS ||--o{ ATTENDANCE_SESSIONS : records
  ATTENDANCE_SESSIONS ||--o{ ATTENDANCE_RECORDS : contains
  STUDENTS ||--o{ ATTENDANCE_RECORDS : "marked in"
  CLASS_SUBJECTS ||--o{ ASSIGNMENTS : sets
  ASSIGNMENTS ||--o{ SUBMISSIONS : receives
  STUDENTS ||--o{ SUBMISSIONS : submits
  EXAMS ||--o{ EXAM_PAPERS : "has papers"
  EXAM_PAPERS ||--o{ MARKS : graded
  STUDENTS ||--o{ MARKS : earns
  FEE_STRUCTURES ||--o{ FEE_STRUCTURE_ITEMS : itemises
  STUDENTS ||--o{ INVOICES : billed
  INVOICES ||--o{ INVOICE_LINES : lists
  INVOICES ||--o{ PAYMENTS : "paid by"
  PAYMENTS ||--o{ REFUNDS : "refunded by"
  STUDENTS ||--o| HEALTH_RECORDS : "restricted"
  ADMISSION_APPLICATIONS ||--o| STUDENTS : "becomes"
  NOTICES ||--o{ NOTICE_AUDIENCES : targets
  CONVERSATIONS ||--o{ CONVERSATION_PARTICIPANTS : has
  CONVERSATIONS ||--o{ MESSAGES : contains
  SCHOOL_MEMBERSHIPS ||--o{ NOTIFICATIONS : receives
  VEHICLES ||--o{ ROUTES : "assigned to"
  ROUTES ||--o{ ROUTE_STOPS : has
  STUDENTS ||--o| STUDENT_TRANSPORT : rides
  ROUTE_STOPS ||--o{ STUDENT_TRANSPORT : "boards at"
  STAFF ||--o| DRIVER_PROFILES : "may be"
  DRIVER_PROFILES ||--o{ TRIPS : drives
  ROUTES ||--o{ TRIPS : "run as"
  TRIPS ||--o{ TRIP_BOARDINGS : records
  TRIPS ||--o{ GPS_PINGS : tracks
  VEHICLES ||--o{ VEHICLE_CHECKLISTS : inspected
  BOOKS ||--o{ BOOK_COPIES : has
  BOOK_COPIES ||--o{ BOOK_ISSUES : lent
  SCHOOL_MEMBERSHIPS ||--o{ AI_CONVERSATIONS : starts
  AI_CONVERSATIONS ||--o{ AI_MESSAGES : contains
```

### 3.3 Table catalogue (domain)

| Module | Tables | Notes |
|---|---|---|
| Academic structure | `academic_years`, `campuses`, `class_sections`, `subjects`, `class_subjects`, `timetable_slots` | `unique(school_id, academic_year_id, grade, section)` |
| People | `students`, `guardians`, `student_guardians`, `staff`, `teacher_profiles`, `driver_profiles`, `enrollments` | Profiles link to `school_memberships.profile_ref`; a guardian with children at two schools has one `users` row and two memberships |
| Attendance | `attendance_sessions`, `attendance_records` | `attendance_records` partitioned by month |
| Assignments & exams | `assignments`, `assignment_files`, `submissions`, `exams`, `exam_papers`, `marks`, `report_cards` | marks locked after publication (status + audit) |
| Fees & finance | `fee_structures`, `fee_structure_items`, `invoices`, `invoice_lines`, `payments`, `refunds`, `ledger_entries`, `budgets` | amounts in **paise (bigint)**; payments immutable, corrections by reversal |
| Admissions | `admission_applications`, `admission_documents` | |
| Communication | `notices`, `notice_audiences`, `conversations`, `conversation_participants`, `messages`, `notifications`, `notification_preferences`, `meetings`, `calendar_events` | |
| Health | `health_records` | **restricted**: separate permission, every read audited |
| Transport | `vehicles`, `routes`, `route_stops`, `student_transport`, `trips`, `trip_stops`, `trip_boardings`, `vehicle_checklists`, `driver_attendance`, `gps_pings`, `emergency_alerts`, `driver_verifications` | `gps_pings` partitioned by day, short retention; `driver_verifications` stores method + result only, **never biometric data** |
| Library & inventory | `books`, `book_copies`, `book_issues`, `inventory_items` | |
| AI | `ai_conversations`, `ai_messages`, `ai_feedback`, `mock_tests`, `mock_test_attempts` | |
| Files | `files` (metadata; bytes in object storage) | |
| Outbox | `outbox_events` | transactional outbox for emails/queues |

---

## 4. Database schema

### 4.1 Conventions

- **Primary keys:** `uuid` generated with `uuidv7()` (time-ordered, not guessable as a sequence).
- **Tenant column:** `school_id uuid not null` on every tenant table, **first column of every composite index and unique constraint**; `unique (school_id, id)` on every tenant table so children can reference `(school_id, x_id)`.
- **Money:** `bigint` paise. **Time:** `timestamptz` (UTC); school time zone in `school_settings` (`Asia/Kolkata` default). **Email:** `citext`. **Phone:** E.164 text with a check constraint.
- **Soft delete:** only where the product needs restore (`deleted_at`); financial and audit rows are never deleted.
- **Enums:** PostgreSQL enums for closed sets that rarely change; lookup tables where schools customise values.
- Columns `created_at`, `updated_at`, `created_by`, `updated_by` on mutable tables (`updated_at` via trigger).

### 4.2 Foundation tables (Prisma excerpt)

```prisma
// prisma/schema.prisma (excerpt — foundation only)

model School {
  id            String        @id @default(dbgenerated("uuidv7()")) @db.Uuid
  code          String        @unique
  name          String
  board         SchoolBoard
  city          String
  state         String
  status        SchoolStatus  @default(trial)
  statusReason  String?       @map("status_reason")
  groupId       String?       @map("group_id") @db.Uuid
  dataRegion    String        @default("ap-south-1") @map("data_region")
  createdAt     DateTime      @default(now()) @map("created_at") @db.Timestamptz
  subscriptions SchoolSubscription[]
  memberships   SchoolMembership[]
  @@map("schools")
}

model User {                      // global identity for the school realm (not tenant-scoped)
  id           String     @id @default(dbgenerated("uuidv7()")) @db.Uuid
  email        String?    @unique @db.Citext
  phoneE164    String?    @unique @map("phone_e164")
  fullName     String     @map("full_name")
  status       UserStatus @default(active)
  createdAt    DateTime   @default(now()) @map("created_at") @db.Timestamptz
  credential   UserCredential?
  memberships  SchoolMembership[]
  @@map("users")
}

model UserCredential {            // separate table: never selected by default, never serialised
  userId             String    @id @map("user_id") @db.Uuid
  passwordHash       String    @map("password_hash")       // argon2id
  passwordChangedAt  DateTime  @map("password_changed_at") @db.Timestamptz
  mustChangePassword Boolean   @default(false) @map("must_change_password")
  failedAttempts     Int       @default(0) @map("failed_attempts")
  lockedUntil        DateTime? @map("locked_until") @db.Timestamptz
  totpSecretEnc      Bytes?    @map("totp_secret_enc")     // envelope-encrypted; optional 2FA for school admins
  user               User      @relation(fields: [userId], references: [id])
  @@map("user_credentials")
}

model SchoolMembership {          // TENANT-SCOPED (RLS)
  id          String           @id @default(dbgenerated("uuidv7()")) @db.Uuid
  schoolId    String           @map("school_id") @db.Uuid
  userId      String           @map("user_id") @db.Uuid
  status      MembershipStatus @default(invited)
  profileType ProfileType?     @map("profile_type")   // student | guardian | staff
  profileRef  String?          @map("profile_ref") @db.Uuid
  school      School           @relation(fields: [schoolId], references: [id])
  user        User             @relation(fields: [userId], references: [id])
  roles       MembershipRole[]
  @@unique([schoolId, userId])
  @@unique([schoolId, id])
  @@map("school_memberships")
}

model Role {
  id        String    @id @default(dbgenerated("uuidv7()")) @db.Uuid
  schoolId  String?   @map("school_id") @db.Uuid     // null = system template (the 12 school roles)
  key       String                                   // "super_admin", "teacher", "bus_driver", custom keys
  name      String
  scope     RoleScope @default(school)               // platform roles live in platform_staff, not here
  isSystem  Boolean   @default(false) @map("is_system")
  @@unique([schoolId, key])
  @@map("roles")
}

model Permission {
  key         String    @id                          // same keys as @acharya/shared permissions
  scope       RoleScope                              // "school" | "driver"; platform permissions are separate
  description String
  @@map("permissions")
}

model SchoolSubscription {
  id                 String             @id @default(dbgenerated("uuidv7()")) @db.Uuid
  schoolId           String             @map("school_id") @db.Uuid
  planVersionId      String             @map("plan_version_id") @db.Uuid
  status             SubscriptionStatus
  billingCycle       BillingCycle       @map("billing_cycle")
  currentPeriodStart DateTime           @map("current_period_start") @db.Date
  currentPeriodEnd   DateTime           @map("current_period_end") @db.Date
  autoRenew          Boolean            @default(false) @map("auto_renew")
  @@map("school_subscriptions")
}
// … PlatformStaff, PlatformSession, Plan, PlanVersion, SubscriptionEvent, SchoolRegistration,
//   RegistrationDocument, Invitation, SupportTicket, SupportAccessGrant, AuditEvent, OutboxEvent.
```

Rules that Prisma cannot express are added as SQL in the same migration:

```sql
-- One active/trialing subscription per school at a time.
CREATE UNIQUE INDEX one_current_subscription ON school_subscriptions (school_id)
  WHERE status IN ('trialing', 'active', 'grace');

-- A membership may only hold school-scope roles of its own school or system templates.
CREATE FUNCTION assert_role_assignable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM roles r WHERE r.id = NEW.role_id AND r.scope IN ('school','driver')
                   AND (r.school_id IS NULL OR r.school_id = NEW.school_id)) THEN
    RAISE EXCEPTION 'role % cannot be assigned in school %', NEW.role_id, NEW.school_id;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER membership_roles_check BEFORE INSERT OR UPDATE ON membership_roles
  FOR EACH ROW EXECUTE FUNCTION assert_role_assignable();

-- Phone format.
ALTER TABLE users ADD CONSTRAINT phone_e164 CHECK (phone_e164 IS NULL OR phone_e164 ~ '^\+[1-9][0-9]{7,14}$');
```

### 4.3 Representative tenant table and its policy

```sql
CREATE TABLE students (
  id            uuid PRIMARY KEY DEFAULT uuidv7(),
  school_id     uuid NOT NULL REFERENCES schools(id),
  admission_no  text NOT NULL,
  first_name    text NOT NULL,
  last_name     text NOT NULL,
  date_of_birth date,
  status        student_status NOT NULL DEFAULT 'active',
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (school_id, id),
  UNIQUE (school_id, admission_no)
);

CREATE TABLE attendance_records (
  school_id     uuid NOT NULL,
  id            uuid NOT NULL DEFAULT uuidv7(),
  student_id    uuid NOT NULL,
  session_id    uuid NOT NULL,
  status        attendance_status NOT NULL,
  -- composite FK: cannot reference another school's student
  FOREIGN KEY (school_id, student_id) REFERENCES students (school_id, id),
  FOREIGN KEY (school_id, session_id) REFERENCES attendance_sessions (school_id, id),
  PRIMARY KEY (school_id, id)
);

ALTER TABLE students ENABLE ROW LEVEL SECURITY;
ALTER TABLE students FORCE ROW LEVEL SECURITY;          -- applies to the table owner too
CREATE POLICY tenant_isolation ON students
  USING      (school_id = app.current_school_id())
  WITH CHECK (school_id = app.current_school_id());
```

---

## 5. Authentication and authorization

### 5.1 Sessions (school realm)

| Aspect | Design |
|---|---|
| Mechanism | **Server-side opaque sessions**, not JWT. 256-bit random id; only its SHA-256 is stored. Immediate revocation (logout, disable, password change, school deactivation) works without token blacklists. |
| Cookie | `__Host-acharya_sid`; `HttpOnly; Secure; SameSite=Lax; Path=/`; no `Domain` (the `__Host-` prefix enforces this). |
| Store | Redis `session:{hash}` → `{userId, activeSchoolId, membershipId, roles, permVersion, createdAt, lastSeenAt, remember, ip, uaHash}` with TTL. Postgres `user_sessions` keeps device metadata for "active sessions" and audit. |
| Lifetime | Matches the frontend: 8 h without "remember me", 7 days with it. Idle timeout 30 min for admin/finance roles, 8 h for others. Absolute maximum 7 days. |
| Rotation | New session id on login, school switch, privilege change and password change (prevents fixation). |
| CSRF | Readable `XSRF-TOKEN` cookie = HMAC(session id, server key); required in `X-CSRF-Token` on POST/PUT/PATCH/DELETE (already sent by `apps/web`). Plus `SameSite=Lax` and an `Origin` allow-list check. |
| Logout | Deletes the Redis key and the cookie; `POST /auth/logout-all` revokes every session of the user. |

### 5.2 Login flow

1. `POST /api/v1/auth/login {identifier, password, role, remember}`, with rate limits per IP and per identifier (Redis sliding window).
2. Look up `users` by email or E.164 phone. Unknown identifier: verify against a dummy Argon2 hash (constant time) and return `INVALID_CREDENTIALS`.
3. Check the lock: `ACCOUNT_LOCKED` (HTTP 423) for 15 min after 5 failures, matching the current UI. A disabled user gets `ACCOUNT_DISABLED`.
4. Verify the password with Argon2id (OWASP parameters: m=19 MiB, t=2, p=1; re-hash when parameters change).
5. Load active memberships. **The role sent by the client is never trusted**: it is only compared with the memberships to return the existing friendly `ROLE_MISMATCH {actualRole}` message. Authority always comes from the membership rows.
6. One membership: bind the session to it. Several (a parent with children at two schools, a teacher at two schools): return `{ requiresSchoolSelection: true, schools: [{id, name}] }`, then `POST /auth/session/school {schoolId}`. The server checks that the membership exists before binding.
7. The school must be `active` or `trial`. An `inactive` school gets a clear message and no session.
8. Response: `LoginResult` (non-secret user profile + expiry) plus `Set-Cookie`. The `sessionId` field required by the current contract is filled with a non-secret display id, never the session secret.

**Contract changes (additive):** `LoginResult.requiresSchoolSelection?`, `LoginResult.schools?`, `AuthService.selectSchool?`. The UI needs a small school picker for multi-school users. That is a frontend change, made only after this review.

### 5.3 Passwords, OTP, invitations

- **Password policy:** the existing `@acharya/shared` rules (minimum 8, mixed classes) plus a server check against a breached-password list (k-anonymity range API, optional and behind a flag; not connected without approval). Reuse of the last 5 passwords is blocked.
- **Reset OTP:** 6 digits from a CSPRNG; stored as an HMAC in Redis with a 10-min TTL; 5 attempts; resend after 30 s; the response is the same whether or not the account exists. A successful reset revokes all sessions.
- **Delivery:** `SmsProvider` / `EmailProvider` interfaces. Phase 3 ships a **development adapter that writes to the server log in development only**. No real SMS or email provider is connected without your approval.
- **Invitations (school onboarding, staff, parents):** single-use token (256-bit, stored hashed), 72 h expiry, bound to email or phone. Accepting it sets the password and activates the membership.

### 5.4 Platform realm

- Separate endpoints (`/api/v1/platform/auth/*`), table (`platform_staff`), sessions (`platform:session:*`) and cookie (`__Host-acharya_psid`).
- **TOTP 2FA mandatory** (RFC 6238); recovery codes stored hashed. Idle timeout 15 min, absolute 12 h.
- Optional IP allow-list for platform staff, set by configuration.
- Platform roles: `platform_super_admin`, `support`, `billing`, `onboarding`, each with its own `platform.*` permissions. The frontend's `services.auth.login` routes `platform_super_admin` to these endpoints in the API adapter only; no UI change is needed.

### 5.5 Authorization layers (every request passes all of them)

```
Request
  → RateLimitGuard           (per route class: auth, writes, reads)
  → SessionGuard             (cookie → Redis session; 401 SESSION_EXPIRED)
  → CsrfGuard                (unsafe methods)
  → RealmGuard               (platform routes accept only platform sessions, and the reverse)
  → PermissionGuard          (@RequirePermission('students.view') against the session's permission set;
                              same keys as @acharya/shared, so UI and API agree)
  → TenantTransaction        (BEGIN; set_config('app.school_id', …, true) …; handler; COMMIT)
  → Resource policy          (ownership: teacher → own classes, parent → own children,
                              driver → own route, student → self)
  → PostgreSQL RLS           (last line: wrong school ⇒ zero rows / insert rejected)
```

- Permissions are cached per session with a `permVersion`. Editing a role bumps the school's version and forces a reload on the next request.
- Cross-tenant ids return **404 Not Found**, not 403, so the response does not reveal that another school's record exists.

---

## 6. Tenant isolation and database security

### 6.1 Principles

1. **The tenant comes from the server-side session only.** No API accepts `school_id` in a body, query, header or path for school-realm routes. Body DTOs are strict (unknown keys rejected), so a smuggled `schoolId` fails validation.
2. **The database enforces isolation** (RLS + composite FKs), so an application bug yields an empty result, not a data leak.
3. **Fail closed.** No tenant context means no rows.
4. **Least-privilege database roles.** The runtime role cannot bypass RLS, alter tables or read platform-only tables. The platform role cannot read school data tables.

### 6.2 Database roles

| Role | Login | Used by | Privileges |
|---|---|---|---|
| `acharya_migrator` | yes | CI/CD migration job only | **owns all objects** (as built; replaces the separate `acharya_owner` design). FORCE RLS binds it too |
| `acharya_app` | yes | API, school realm | SELECT/INSERT/UPDATE/DELETE on tenant tables (subject to RLS); INSERT/SELECT on `audit_events`; **no BYPASSRLS, not owner, not superuser** |
| `acharya_platform` | yes | API, platform realm | registry tables (schools, plans, subscriptions, registrations, support, platform staff/sessions); EXECUTE on `stats.*` functions; **no privileges on school domain tables** |
| `acharya_public` | no | entered with `SET LOCAL ROLE` from the platform pool for anonymous registration | INSERT a pending application; SELECT status columns only |
| `acharya_definer_auth`, `acharya_definer_stats`, `acharya_definer_audit` | no | own the `auth.*`, `stats.*`, `audit.*` SECURITY DEFINER functions (as built; replaces `acharya_stats`) | no BYPASSRLS: they read through narrow RLS policies and column grants written for them; no CREATE after migration |
| `acharya_backup` | yes | backup tooling (managed service in production) | read-only, BYPASSRLS, network-restricted |

Passwords for login roles come from the secret store or the Docker environment. They are never written in migrations or committed files.

### 6.3 Transaction-scoped tenant context

```sql
CREATE SCHEMA app;
CREATE FUNCTION app.current_school_id() RETURNS uuid LANGUAGE sql STABLE AS
  $$ SELECT nullif(current_setting('app.school_id', true), '')::uuid $$;
CREATE FUNCTION app.current_user_id() RETURNS uuid LANGUAGE sql STABLE AS
  $$ SELECT nullif(current_setting('app.user_id', true), '')::uuid $$;
```

```ts
// apps/api/src/database/tenant-db.ts (sketch)
async run<T>(ctx: TenantContext, work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  return this.prisma.$transaction(async (tx) => {
    // is_local = true: the setting disappears at COMMIT/ROLLBACK, so a pooled
    // connection can never carry one school's context into another request.
    await tx.$executeRaw`SELECT set_config('app.school_id', ${ctx.schoolId}, true),
                                set_config('app.user_id',   ${ctx.userId},   true),
                                set_config('app.membership_id', ${ctx.membershipId}, true)`;
    return work(tx);
  }, { isolationLevel: 'ReadCommitted', timeout: 10_000 });
}
```

- `ctx` is built **only** by the `TenantContext` provider from the session. Controllers cannot construct it.
- Domain modules receive only `TenantDb`. The raw `PrismaClient` is not exported from `DatabaseModule`, and a lint rule forbids importing `@prisma/client` outside `database/`.
- `$queryRawUnsafe` / `$executeRawUnsafe` are banned by lint. Only tagged-template raw queries, which are parameterised, are allowed.
- This works with PgBouncer in **transaction** pooling mode, because the context is transaction-local.

### 6.4 Policies

| Table class | Policy |
|---|---|
| Tenant data (students, fees, …) | `school_id = app.current_school_id()` for USING and WITH CHECK; ENABLE + FORCE RLS |
| `schools` (seen by school users) | `acharya_app`: `id = app.current_school_id()`, SELECT only |
| `school_memberships` | Tenant policy, plus a login-time SECURITY DEFINER function `auth.memberships_for_user(user_id)` returning `(school_id, school name, status, role keys)` only |
| `users` | Not tenant-scoped (global identity). `acharya_app` reads it only through a view exposing id/name/email/phone, joined via memberships of the current school |
| `health_records` | Tenant policy **plus** `app.has_permission('health.view')`, from a transaction-local setting written by the API |
| Driver data | `driver_route_students` view (SECURITY INVOKER) exposes only first name + initial, class, stop and status for routes assigned to `app.current_user_id()` |
| `audit_events` | INSERT for app/platform; SELECT where `school_id = app.current_school_id()` (school realm) or `realm = 'platform'` (platform role); no UPDATE/DELETE grants, plus a trigger that rejects them |

### 6.5 Platform aggregates without student access

```sql
CREATE SCHEMA stats;
CREATE FUNCTION stats.school_counts()
RETURNS TABLE (school_id uuid, students bigint, staff bigint, guardians bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT s.id,
         (SELECT count(*) FROM students st WHERE st.school_id = s.id AND st.status = 'active'),
         (SELECT count(*) FROM staff    sf WHERE sf.school_id = s.id AND sf.status = 'active'),
         (SELECT count(*) FROM guardians g WHERE g.school_id = s.id)
  FROM schools s $$;
ALTER FUNCTION stats.school_counts() OWNER TO acharya_stats;
REVOKE ALL ON FUNCTION stats.school_counts() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION stats.school_counts() TO acharya_platform;
```

The platform role can obtain counts but cannot `SELECT * FROM students`; that fails with "permission denied". At scale, a nightly materialised `stats.school_usage` replaces live counting.

### 6.6 Support access (break-glass), designed now and built later

`support_access_grants(school_id, platform_staff_id, granted_by_membership, scope 'read_only', reason, expires_at ≤ 72 h, revoked_at)`. While a grant is active, a platform staff member can open a **separate read-only support session** bound to that school and recorded in both the platform and the school audit log. The school owner sees and can revoke active grants.

### 6.7 Tenant isolation test plan (automated, real PostgreSQL)

Run against PostgreSQL in Docker (Testcontainers or the compose service), with migrations applied and two seeded schools A and B.

| # | Test | Expected |
|---|---|---|
| 1 | Catalogue check: every table with a `school_id` column has RLS **enabled and forced** and a policy | Fails CI if a new table forgets RLS |
| 2 | As `acharya_app` with context A: `SELECT` from each tenant table | Only A's rows |
| 3 | Context A: `UPDATE`/`DELETE … WHERE id = <B's id>` | 0 rows affected |
| 4 | Context A: `INSERT` with `school_id = B` | Rejected by WITH CHECK |
| 5 | Context A: insert an attendance record pointing at B's student | Rejected by the composite FK |
| 6 | No context set | 0 rows from every tenant table |
| 7 | Same pooled connection: tx1 with A, then tx2 without context | tx2 sees nothing (no leakage) |
| 8 | `acharya_platform`: `SELECT` from students/guardians/fees | `permission denied` |
| 9 | `acharya_app`: `SET row_security = off`, `ALTER TABLE`, `SET ROLE acharya_owner` | All refused |
| 10 | HTTP: session of school A requests `/students/<B id>`, `/fees/invoices/<B id>` | 404, audited as a denied cross-tenant attempt |
| 11 | HTTP: body/query contains `schoolId: B` | 400 VALIDATION (unknown key) |
| 12 | HTTP: user with memberships in A and B switches school | New session id; data follows the selected school only |
| 13 | School Owner session calls `/platform/*`; platform session calls `/students` | 403 / 401 (realm guard) |
| 14 | Membership role assignment with a platform or another school's role | Rejected by trigger |
| 15 | School deactivated while users are signed in | Their next request returns 401 and the sessions are revoked |

---

## 7. API endpoint plan

All paths are under `/api/v1`. JSON throughout. Errors: `{ code, message, details?, requestId }`. Swagger/OpenAPI at `/api/docs`, enabled in development; in production disabled or behind platform authentication.

### 7.1 Auth (school realm): Phase 3

| Method | Path | Purpose |
|---|---|---|
| POST | `/auth/login` | Sign in (section 5.2) |
| POST | `/auth/session/school` | Choose or switch school (multi-membership users) |
| POST | `/auth/logout` · `/auth/logout-all` | End this session / all sessions |
| GET | `/auth/session` | Current session user (hydrates the frontend store on reload) |
| POST | `/auth/password/forgot` · `/verify-otp` · `/reset` | Already called by `apps/web` |
| POST | `/auth/password/change` | Already called by `apps/web` |
| POST | `/auth/invitations/:token/accept` | Set password and activate membership |
| GET | `/auth/csrf` | Issue a CSRF cookie for anonymous forms |
| GET/DELETE | `/me/sessions`, `/me/sessions/:id` | Active devices; revoke one |

### 7.2 Platform realm: Phase 3 (maps to the existing `PlatformService` contract)

| Method | Path | Permission |
|---|---|---|
| POST | `/platform/auth/login` · `/platform/auth/totp` · `/platform/auth/logout` | — |
| GET | `/platform/overview` | `platform.dashboard` |
| GET | `/platform/schools?q=&status=&planId=&page=&pageSize=` | `platform.schools.view` |
| GET | `/platform/schools/:id` | `platform.schools.view` |
| POST | `/platform/schools/:id/status` `{status, reason}` | `platform.schools.manage` |
| GET | `/platform/registrations` · `/platform/registrations/:id` | `platform.registrations.review` |
| POST | `/platform/registrations/:id/review` `{decision, note}` | `platform.registrations.review` |
| GET | `/platform/plans` | `platform.subscriptions.view` |
| POST/PATCH | `/platform/plans/:id/versions` (new price version; never edits history) | `platform.subscriptions.view` + super_admin |
| GET | `/platform/subscriptions` · `/platform/subscriptions/alerts` | `platform.subscriptions.view` |
| POST | `/platform/schools/:id/subscription` `{planId, cycle}` (change plan; **no payment processing**) | `platform.schools.manage` |
| GET | `/platform/users` · POST `/platform/users/invite` · PATCH `/platform/users/:id` | `platform.users.manage` |
| GET | `/platform/analytics` | `platform.analytics.view` |
| GET | `/platform/support/tickets` · PATCH `/platform/support/tickets/:id` | `platform.support.manage` |
| GET | `/platform/audit-logs?…` | `platform.audit.view` |
| GET/PATCH | `/platform/settings` | `platform.settings.manage` |

### 7.3 School onboarding: Phase 3

| Method | Path | Who | Notes |
|---|---|---|---|
| POST | `/public/school-registrations` | anonymous | Strict rate limit; honeypot field; CAPTCHA hook (provider needs your approval); idempotency key |
| POST | `/public/school-registrations/:id/documents` | applicant (signed upload token) | Presigned upload; size/type limits; virus scan later |
| GET | `/public/school-registrations/:id/status?token=` | applicant | Status only |
| (platform) | `/platform/registrations/:id/review` | platform | **Approve** runs provisioning (below) |
| POST | `/auth/invitations/:token/accept` | invited owner | Owner sets password |
| GET/PATCH | `/school/onboarding` | School Owner | Checklist: profile, academic year, campuses, classes, staff invite, branding |
| GET/PATCH | `/school/profile` | `school.profile` | Own school only (from session) |
| GET/POST/PATCH | `/school/members`, `/school/members/:id/roles` | `users.manage` | Invite staff/parents; assign school roles |
| GET/PUT | `/school/roles`, `/school/roles/:id/permissions` | `permissions.manage` | School-scope permissions only |
| GET | `/school/audit-logs` | `audit.view` | Own school only |
| POST | `/school/support/tickets` · GET `/school/support/access-grants`, POST/DELETE | School Owner | Raise tickets; grant or revoke support access |

**Provisioning on approval** (one idempotent job, steps recorded so a retry resumes safely):
1. Create the `schools` row (status `trial`), `school_settings` and the default campus.
2. Create the trial `school_subscriptions` row (plan `trial`, period = platform trial days).
3. Copy system role templates (school-scope only) into school roles.
4. Find or create the owner `users` row; create the membership (`invited`) with role `super_admin`; create the invitation.
5. Enqueue the invitation message (development adapter only in Phase 3).
6. Write audit events in both realms. Mark the registration `approved` with `school_id`.

### 7.4 School domain endpoints (designed; built per feature from Phase 4)

These keep the paths already used by `apps/web/src/services/api/index.ts`, for example:
- `GET /students/:id/dashboard`, `GET /parents/me/children`
- `GET /attendance/classes/:classId?date=`, `PUT /attendance/classes/:classId?date=`
- `GET /students?page=…`
- `GET /driver/me/trips/today`

Resource ids in paths are lookups *within* the session's school. They never select the school.

---

## 8. Audit logging

| Aspect | Design |
|---|---|
| Storage | `audit_events`, partitioned by month; append-only (INSERT/SELECT grants only + trigger rejecting UPDATE/DELETE) |
| Event shape | `id (uuidv7), occurred_at, realm, school_id?, actor_type (user/platform_staff/system), actor_id, actor_role, session_id_hash, action ("school.status.changed"), target_type, target_id, outcome (success/denied/failed), reason?, changes (before/after diff, PII-redacted), request_id, ip (inet), user_agent_hash, prev_hash, hash` |
| Tamper evidence | Hash chain per realm/school: `hash = SHA-256(prev_hash ‖ canonical_json(event))`; nightly verifier job; daily anchor hash exported to write-once storage |
| Written | In the **same transaction** as the change (no committed change without its audit row). Denied and failed security events are written in their own transaction |
| What is audited | Logins (success, failure, lockout), password/2FA changes, session revocation; membership and role/permission changes; school status, subscription and plan changes; registration decisions; settings; data exports; **sensitive reads** (health records, driver viewing guardian contact, support-access sessions); cross-tenant denials; payment/refund actions (later) |
| Redaction | Never stores passwords, OTPs, tokens or full documents. Personal fields are masked in diffs (`phone: "+91•••••3210"`) |
| Access | Schools see their own events; platform sees platform-realm events. Neither can edit them |
| Retention | Configurable: default 7 years for financial/security events, 1 year for routine events. Archived partitions are exported to cold storage before being dropped |
| Application logs (separate) | Structured JSON (pino) with request id; secrets and personal data redacted by key list; not a substitute for the audit log |

---

## 9. Migrations, backups and error handling

### 9.1 Database migrations

- **Prisma Migrate** generates SQL. Every migration is reviewed. RLS policies, grants, triggers, partial indexes and functions are added **by hand to the same migration file**, so schema and security change together.
- **Expand → migrate → contract** for zero-downtime changes. Example: add a nullable column → backfill in batches → enforce NOT NULL in a later release.
- Migrations run as `acharya_migrator` in a dedicated job before the new API version starts. The API never runs DDL.
- **Rollback:** Prisma does not generate down migrations. Each migration that is risky to undo ships a reviewed `down.sql` in its folder. The default rollback is a **forward fix**; the snapshot taken before migration (9.2) is the last resort.
- **CI gates:** `prisma migrate diff` (schema drift), the RLS catalogue test (6.7 #1), all tenant-isolation tests, and a migrate-from-empty plus migrate-from-previous-release check.

### 9.2 Backups and recovery

| Item | Plan |
|---|---|
| PostgreSQL (production) | Managed service in the Indian region (e.g. Mumbai) with encryption at rest, **point-in-time recovery** (continuous WAL), daily snapshots kept 35 days, monthly kept 12 months. Provider to be chosen at deployment (not part of Phase 3) |
| Before every migration | Manual snapshot, retained 14 days |
| Restore drills | Quarterly restore to an isolated instance, with checksum and row-count verification; documented RTO 4 h / RPO 15 min target |
| Single-school restore | Shared schema means one school can't be restored in place. Runbook: restore PITR to a side instance, export that school's rows (`school_id = X`) and re-import through a verified script |
| School data export / offboarding | Per-school export job (JSON/CSV, signed download link, audited). Supports data portability, and deletion after the contractual retention period |
| Redis | Sessions, rate limits, OTP and queues: losing it means users sign in again. AOF on for queues; not part of backups |
| Local development | `docker compose` volumes; `npm run db:reset` re-seeds. Demo data is development-only and never present in production seeds |

### 9.3 Error handling

- **One global exception filter** maps every error to `{ code, message, details?, requestId }`, using the `ServiceErrorCode` values the frontend already understands, with the HTTP status the frontend already maps (400/422 VALIDATION, 401 SESSION_EXPIRED, 403 FORBIDDEN, 404 NOT_FOUND, 409 CONFLICT, 423 ACCOUNT_LOCKED).
- **Prisma mapping:** `P2002` (unique) → 409 CONFLICT, `P2025` (not found) → 404, FK violations → 409 or 422 with a safe message. Raw database messages and stack traces are never returned.
- **Validation:** zod issues become `details: [{ path, message }]` (the frontend's form error summary can show them).
- **Idempotency:** `Idempotency-Key` header on registration, provisioning and future payment endpoints (responses cached 24 h in Redis).
- **Resilience:** request timeouts, graceful shutdown (drain, close pools), readiness fails while the DB or Redis is unreachable, retries only for idempotent operations, outbox for side effects.
- **Health:** `GET /health/live`, `GET /health/ready` (DB + Redis + migrations up to date).

---

## 10. Security threat assessment

Likelihood (L) and Impact (I): H = high, M = medium, L = low. Each threat has a test, either in 6.7 or in the API test suite.

| # | Threat | L | I | Mitigation | Verified by |
|---|---|---|---|---|---|
| T1 | **Cross-tenant read/write via a guessed or leaked id (IDOR)** | H | H | Tenant from session only; RLS (ENABLE+FORCE); composite FKs; 404 for foreign ids; UUIDv7 ids | 6.7 #2–5, #10 |
| T2 | Client-supplied `schoolId` / tenant header injection | H | H | No school-realm endpoint accepts a school id; strict DTOs reject unknown keys; context built only from session | 6.7 #11 |
| T3 | RLS bypass: app connects as owner/superuser, `BYPASSRLS`, missing `FORCE`, new table without policy | M | H | Dedicated non-owner `acharya_app`; FORCE RLS; CI catalogue test; migrations reviewed | 6.7 #1, #9 |
| T4 | Tenant context leaking between pooled connections | M | H | `set_config(..., true)` transaction-local; all tenant work inside one transaction; fail-closed when unset | 6.7 #6–7 |
| T5 | Platform staff reading student data / insider abuse | M | H | Separate realm and DB role with **no grants** on domain tables; aggregates via SECURITY DEFINER counts; break-glass grants approved by the school owner and audited | 6.7 #8, #13 |
| T6 | Privilege escalation: school admin assigns `super_admin`, a platform permission, or another school's role | M | H | `permissions.manage` only for School Owner; trigger restricts role scope/school; permission keys carry scope; role changes audited and sessions refreshed | 6.7 #14 |
| T7 | SQL injection | L | H | Prisma query builder; only parameterised tagged-template raw SQL; `*Unsafe` banned by lint | Lint rule + review |
| T8 | Session hijacking / fixation | M | H | HttpOnly Secure `__Host-` cookie; id rotation on login and privilege change; hashed ids in store; idle and absolute timeouts; revoke on password change | Auth e2e tests |
| T9 | CSRF | M | M | SameSite=Lax + HMAC double-submit token + Origin check | Auth e2e tests |
| T10 | XSS leading to account actions | M | H | React escaping; strict CSP (no inline scripts), `helmet` headers; the cookie is unreadable to JS; markdown sanitised | CSP header test; existing UI review |
| T11 | Credential stuffing / brute force | H | M | Redis rate limits per IP and identifier; lockout after 5; Argon2id; optional breached-password check; 2FA for platform (mandatory) and school admins (optional) | Rate-limit tests |
| T12 | OTP brute force / reset abuse | M | H | 6-digit HMAC-stored OTP, 10 min TTL, 5 attempts, 30 s resend, per-destination daily cap; all sessions revoked after reset | OTP tests |
| T13 | Account enumeration | M | L | Identical responses and timing for unknown and known identifiers on login and reset | Timing-insensitive response test |
| T14 | Invitation token theft/replay | L | H | 256-bit, hashed, single-use, 72 h, bound to the invited email/phone | Invitation tests |
| T15 | Mass assignment (e.g. `status`, `role`, `schoolId` in PATCH bodies) | M | H | Per-endpoint zod schemas with explicit fields; strict mode | DTO tests |
| T16 | Malicious uploads (registration documents) | M | M | Presigned uploads to a quarantine bucket, type/size allow-list, virus scan before review (scan provider later), never served from the API origin | Later phase |
| T17 | Audit log tampering / deletion | L | H | No UPDATE/DELETE grants + trigger; hash chain + external anchor; separate retention | Audit tests |
| T18 | Secrets exposure (repo, logs, images) | M | H | `.env` git-ignored, `.env.example` names only; config validated at boot; log redaction; secrets from secret manager / Docker secrets; no secrets in images; dependency and secret scanning in CI | CI scan |
| T19 | Sensitive personal data of children | M | H | Data minimisation (driver view, platform aggregates); restricted health records; purpose-bound access; India-region hosting; parental-consent records and data-subject requests designed with the school onboarding flow (India DPDP Act and Rules: verifiable parental consent for children; no tracking or targeted advertising directed at children) | Design review; legal review recommended |
| T20 | Biometric data (driver face verification) | M | H | **Not built.** API returns `501` until a vetted provider, explicit consent, purpose limitation and no-retention design are approved. Only method/result/timestamp are stored | Design gate |
| T21 | Location data (GPS) misuse | M | M | Pings only during trips; visible to the transport manager and guardians of riders; 30-day retention; partitioned and auto-dropped | Later phase |
| T22 | Denial of service / expensive queries | M | M | Rate limits; `pageSize ≤ 100` (shared schema); statement timeout for `acharya_app` (e.g. 5 s); body size limits; indexes on `(school_id, …)` | Load test later |
| T23 | Swagger / health endpoints exposing internals | L | M | Swagger off or authenticated in production; readiness returns status only | Config test |
| T24 | Inactive or expired school continuing to use the system | M | M | Status checked at login and on every request (cached in Redis, invalidated on change); sessions revoked on deactivation; expired subscriptions become read-only | 6.7 #15 |
| T25 | Backup leakage | L | H | Encrypted snapshots; restricted backup role; restore drills on isolated networks | Ops runbook |

---

## 11. Migration and rollback plan

### 11.1 Monorepo migration (frontend move): only after this review is approved

| Step | Change | Verification (must pass before the next step) | Rollback |
|---|---|---|---|
| 0 | **Safety point.** Full backup (tracked patch + untracked tar, as in Phase 2). **Decision needed (12.3 #1)** on a Git safety commit | Backup integrity check (`git apply --check -R`) | n/a |
| 1 | Create root `package.json` with workspaces; `git mv` frontend files into `apps/web/` (src, e2e, public, configs, tsconfigs, index.html) | `npm install`; in `apps/web`: lint (0 errors / 29 warnings), typecheck, 77 unit, build, **101 Playwright** | `git mv` back, or restore from step 0 |
| 2 | Move `src/shared` → `packages/shared` as `@acharya/shared`; `apps/web` keeps the `@/shared/*` alias pointing at the package (no app import changes) | Same as step 1 | Revert the alias and move back |
| 3 | Root scripts: `dev:web`, `dev:api`, `test`, `test:e2e`, `check` delegate to workspaces; `tools/lint` covers all workspaces | Same as step 1, from the root | Restore root scripts |
| 4 | Add `apps/api` and `infra/` (new files only) | `docker compose up` healthy; API unit/integration/isolation tests | Delete the new folders |

Rules: the six tagline edits move with their files and are not altered. No frontend behaviour changes in steps 1–3. The frontend keeps running in mock mode by default; connecting it to the real API is a later, explicit step.

### 11.2 Database migration and rollback

- **Baseline migration:** foundation schema, roles, RLS, grants, audit triggers and seeds (plans, permissions, role templates).
- **Rollback (development, Phase 3):** `npm run db:reset` rebuilds from migrations.
- **Rollback (production, later):** forward-fix first; `down.sql` for risky migrations; restore from the snapshot taken before the migration as a last resort. API versions stay compatible with schema N and N-1 (expand/contract), so the application can roll back without a database rollback.

---

## 12. Phase 3 implementation: scope, steps and decisions

### 12.1 In scope after approval (foundation)

1. Monorepo migration (11.1, steps 0–3), with every existing check green.
2. `apps/api` skeleton: config validation, logging, error filter, request id, helmet/CSP, cookies, CSRF, rate limiting, Swagger, health, graceful shutdown.
3. `infra/docker`: PostgreSQL 18 + Redis containers, database-role bootstrap, `.env.example`.
4. Prisma foundation schema + baseline migration with RLS, grants, triggers, `stats.*` functions; seeds (plans, permission catalogue from `@acharya/shared`, 12 school role templates + bus driver); development-only demo data, clearly separated.
5. Auth (school realm), platform auth with TOTP, sessions, school selection, password reset with the development OTP adapter, invitations.
6. Authorization: permission guard, realm guard, tenant transaction, resource-policy scaffolding.
7. Platform APIs (7.2) and onboarding APIs (7.3), including provisioning.
8. Audit logging (section 8).
9. Tests: unit; HTTP e2e; **tenant-isolation suite (6.7, all 15 cases)**; RLS catalogue test.
10. Documentation: runbooks for local setup, migrations, backup/restore, and the security model.

**Not in Phase 3:** the school domain modules (students, attendance, fees, …), real SMS/email/payment/CAPTCHA providers, file scanning, real face verification, connecting the frontend to the API by default, production deployment, and mobile.

### 12.2 Order of work, with checkpoints

1. Monorepo move → full frontend verification (lint, typecheck, 77 unit, build, 101 e2e).
2. API skeleton + Docker → health checks green.
3. Schema + RLS + roles → isolation suite green **before** any endpoint is written.
4. Auth + authz → auth tests green.
5. Platform + onboarding + audit → API e2e green; Swagger reviewed.
6. Final report: files, endpoints, test results (including every isolation case), limitations.

### 12.3 Decisions (approved 2026-12-10)

Approved answers: 1 no automatic commits, the user reviews and approves commits; 2 separate TypeScript inside `apps/api` (6.0.3); 3 production domains `platform.aiacharya.com` and `app.aiacharya.com`; 4 school-admin 2FA optional initially (not built in Phase 3, `school_settings.two_factor_policy` reserved); 5 Platform Super Admin 2FA mandatory (built); 6 multi-school picker in Phase 3 (built); 7 no real SMS, email, payment or CAPTCHA (development adapter only); 8 hosting and region decided at deployment.

The original recommendations follow for reference.

| # | Decision | Recommendation |
|---|---|---|
| 1 | **Git safety point before moving files.** Phase 1+2 work (72 paths) is uncommitted; moving it with `git mv` while uncommitted is recoverable only from backups | You make (or authorise) one commit of the approved Phase 1+2 state before step 1. Otherwise I proceed with the backup-only method used in Phase 2 |
| 2 | API TypeScript version if TypeScript 7 lacks decorator metadata | Pin TypeScript 5.x/6.x inside `apps/api` only (same isolation as `tools/lint`) |
| 3 | Separate subdomain for the platform console (`platform.` vs `app.`) | Yes in production; same origin with a separate cookie in development |
| 4 | 2FA for school admin roles (School Owner, School Admin, Accountant) | Optional in Phase 3, enforceable by school setting later |
| 5 | Multi-school users: school picker after login (small additive frontend change, later) | Yes |
| 6 | Real providers (SMS, email, CAPTCHA, breached-password API) | None in Phase 3; development adapters only |
| 7 | Hosting provider and region | Decide before deployment; design assumes a managed PostgreSQL in India |

---

## 13. As built (Phase 3 implementation record)

This section records what was actually implemented and where it differs from sections 1–12. Where they disagree, this section is correct.

### 13.1 Deviations from the design

| Topic | Design | As built | Why |
|---|---|---|---|
| Object owner | separate `acharya_owner` role | `acharya_migrator` owns all objects; FORCE RLS applies to it | One fewer role; the migrator is never used at runtime |
| Definer functions | one `acharya_stats` role with BYPASSRLS | three NOLOGIN roles (`acharya_definer_auth`, `_stats`, `_audit`) with **no** BYPASSRLS, each limited by RLS policies and column grants written for it | A bug in a definer function cannot read beyond what its own policies allow |
| `users` visibility | a view | RLS on `users`: the session user, or members of the current school; only the user may update their own row | Same effect without a view |
| Session permissions | union of the membership's roles | **only the permissions of the role signed in with** (`role_permissions` map from `auth.memberships_for_user`) | Least privilege; the API matches what the UI shows |
| Invitation accept route | `POST /auth/invitations/:token/accept` | `POST /auth/invitations/accept` with the token in the body | Tokens never appear in URLs or access logs |
| Monorepo move | step 1 of the work | **not done yet**: the `src` folder is held open by the running Vite dev server; `apps/api` is self-contained and reads the shared package from `src/shared` | See the completion report |
| Outbox, table partitioning | listed | deferred (no consumer exists yet in Phase 3) | |

### 13.2 Security controls and their tests

| Requirement | Control | Test |
|---|---|---|
| Separate host-only cookies per portal | `__Host-acharya_sid` (school), `__Host-acharya_psid` (platform): Secure, HttpOnly, Path=/, no Domain | `test/http/session-security.test.ts` (cookie attributes, realm separation) |
| Never trust frontend school ids | No route takes a school id except the picker, which only names a choice; strict bodies and queries refuse extra fields | `test/http/cross-tenant.test.ts` |
| Revalidate membership on selection | `selectSchool` re-reads memberships from the database; the guard re-checks when `permver:school:{id}` moves | `session-security.test.ts` (school picker block) |
| SECURITY DEFINER hardening | fixed `search_path = pg_catalog, pg_temp`; owned by NOLOGIN definer roles; PUBLIC EXECUTE revoked; explicit grants per realm | `test/db/catalogue.test.ts` (exact EXECUTE matrix) |
| Platform statistics have no people | `stats.school_counts()` returns counts per school only | `test/db/privileges.test.ts`, `test/http/platform.test.ts` |
| Cross-tenant isolation for every school-owned table | RLS ENABLE + FORCE, composite foreign keys | `test/db/isolation.test.ts` discovers every table with `school_id` from the catalogue; the fixture must give each table rows in both schools |
| Audit log protection | append-only triggers (also against the owner and superuser), no UPDATE/DELETE grants, hash chain, separate audit-only backup | `test/db/audit.test.ts`, `test/db/backup.test.ts` |
| Session fixation and CSRF | unknown ids ignored and never adopted; new id on sign-in, school selection, second factor; CSRF token = HMAC of the session, rotates with it; per-portal Origin allow-list | `session-security.test.ts` |
| Backup restoration verification | `infra/scripts/backup-verify.sh` | `test/db/backup.test.ts` |

Defects found by these tests and fixed during implementation: definer functions still had PUBLIC EXECUTE (grants were issued after the ownership transfer and silently did nothing); `audit.verify_chains()` could not run; the OTP attempt limit could be bypassed with parallel requests (now an atomic counter, and the code is single-use); a reused `Idempotency-Key` returned another applicant's application (the key is now bound to the request body).

### 13.3 Runbook: platform TOTP recovery

1. **Lost device, recovery codes available.** Sign in with the password, choose "Use a recovery code", enter one code. Each code works once. Then regenerate codes (`POST /platform/auth/recovery-codes/regenerate` with a current authenticator code) or ask for a reset to move to a new device.
2. **Lost device and codes.** Another Platform Super Admin verifies the person's identity out of band (video call or known phone number; never by email alone), then calls `POST /platform/users/:id/reset-2fa` with a written reason (minimum 10 characters). No one can reset their own second factor. The reset deletes the secret and all recovery codes, ends every session of that person and is written to the audit chain (`platform.staff.totp_reset`). At the next sign-in the person must enrol a new authenticator.
3. **Only one super admin exists and has lost everything.** There is no API path, by design. An operator with database access to production disables the account, creates a new invited super admin with `npm run platform:create-admin`, and records the incident. Keep at least two super admins enrolled.
4. Review `platform.staff.totp_reset` events in the audit log weekly.

### 13.4 Runbook: backups, independent audit copies and restore drills

- Full logical backup with the read-only `acharya_backup` role (BYPASSRLS so RLS cannot silently drop rows from the dump), plus a separate dump of `audit_events` and `audit_chain_heads` with its own checksum. In production the audit dump goes to a different storage account with write-once retention, so losing or tampering with the main backups does not lose the audit trail.
- `infra/scripts/backup-verify.sh` restores the full dump into a scratch database and checks: row counts of every table, RLS enabled and forced with the same policies, SECURITY DEFINER functions still restricted, and every audit hash chain valid. Run it after every backup job change and at least monthly against production backups (in an isolated restore environment).
- Managed-service point-in-time recovery is the primary production restore path; the logical dumps are the independent copy.

### 13.5 Not built in Phase 3

School-admin 2FA (optional by decision; `school_settings.two_factor_policy` reserved), break-glass support access (6.6), real SMS/email/CAPTCHA/payment providers, outbox and partitioning, school domain tables (Phase 4), and the monorepo move of the frontend (pending, see 13.1).
