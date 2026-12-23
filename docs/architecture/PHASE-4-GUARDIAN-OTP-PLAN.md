# Phase 4 plan: student sign-in verified by a parent or guardian

Status: **plan only, not implemented.** Needs Phase 4 approval before any code, migration or provider account is created.

Requirement (confirmed 2026-12-23): two-step verification for student accounts, with the code sent to the **student's registered father's** phone number or email address, taken from the real student and guardian records.

## 1. Where things stand today

| Piece | Today | Gap |
|---|---|---|
| Student and guardian records | Only in the frontend mock data (`Student.guardians`, relation Father/Mother/Guardian) | No `students`, `guardians` or `student_guardians` tables. `school_memberships.profile_ref` is reserved for them (Phase 3 doc, section 3.2) |
| Sign-in | Password, then school choice. Platform staff have TOTP; school roles have no second factor | No pending-verification step for school sessions |
| One-time codes | Password reset: 6-digit CSPRNG code, HMAC in Redis, 10 min TTL, 5 attempts, 30 s resend, per-IP and per-identifier rate limits (`auth.service.ts`, `rate-limit.ts`) | Reusable as the pattern; not bound to a session |
| Delivery | `MessageDelivery` abstraction with a dev-only log adapter; the API refuses to start in production with it | No real SMS or email provider |
| Active sessions | Redis sessions with a per-user index; `logout-all` exists | Sessions carry no device info; no endpoint lists or ends one session |
| School policy | `school_settings.two_factor_policy` column, reserved | Not read anywhere |

## 2. Proposed flow

1. The student signs in with their password, as now.
2. If the school's policy requires it (`student_login_verification`, section 3) and this device is not trusted, the session is created in a new stage, `guardian_otp_pending`. It grants nothing; every other endpoint rejects it, like the platform `mfa_pending` stage.
3. The server picks the destination itself: the student's guardian with relation **father** whose contact is **verified** (phone first, email if no verified phone). The client never sends or chooses a phone number or email, so a student cannot redirect codes. What happens when no father is on record, or his contact is unverified, is decision D3.
4. The server sends a 6-digit code. The screen shows only the masked destination ("Code sent to your father's phone +91 98•••••210").
5. The parent reads the code to the student, who enters it. On success the session id rotates and becomes `active`. Optional "Trust this device for 30 days".
6. The guardian gets a short notice for each new-device sign-in ("Aarav signed in on Chrome, Windows, 22 Dec 10:14"), so misuse is visible.

The message names the student and device and says "Only share this code if you are helping your child sign in", so a code tricked out of a parent is less likely.

## 3. Database requirements (one new, additive migration)

All tables carry `school_id`, have **forced row-level security** like every Phase 3 school table, and must pass the existing catalogue test (`test/db/catalogue.test.ts`).

- **`students`**: core student profile (admission no., name, class link, status). Linked from `school_memberships.profile_ref`.
- **`guardians`**: name, `phone_e164`, `email`, `phone_verified_at`, `email_verified_at`, `contact_changed_at`. A guardian with children in two schools has one `users` row and one guardian row per school.
- **`student_guardians`**: `student_id`, `guardian_id`, `relation` (father, mother, guardian), `is_primary`. At most one `father` link per student (partial unique index), so the code destination is never ambiguous.
- **`trusted_devices`**: `user_id`, `token_hash` (SHA-256 of a random cookie token), device summary, `created_at`, `last_used_at`, `expires_at`, `revoked_at`.
- **`school_settings.student_login_verification`**: `off` | `new_device` | `always`, default `off`. The reserved `two_factor_policy` column stays for staff 2FA.
- New audit event kinds: `auth.guardian_otp` (sent, verified, failed, locked), `guardian.contact_verified`, `guardian.contact_changed`.

The `students` and `guardians` tables are shared with all of Phase 4 (attendance, fees, parent portal), so their full shape should be agreed once, not for this feature alone.

## 4. Guardian contact verification

An admission form is not proof that a number belongs to the parent. A contact is used for sign-in codes only after it is verified:

- **Verifying:** the school office or the guardian (in the Parent Portal) triggers a verification code to that phone or email. Entering it sets `*_verified_at`.
- **Who may edit:** school staff with a new `guardians.manage` permission, and the guardian for their own record. **Students can never edit guardian contacts**; the API enforces this, not just the UI.
- **Changing a contact:** clears its verification, sends a notice to the old contact, and blocks sign-in codes to the new one for 24 hours. This stops "change the number to my own, then pass the check".
- **No verified contact:** see open decision D3.

## 5. OTP security rules

Reuse the password-reset design, tightened:

| Rule | Value |
|---|---|
| Code | 6 digits, CSPRNG; stored only as an HMAC in Redis |
| Bound to | the pending session's hash; useless in any other session |
| Expiry | 5 minutes |
| Wrong attempts | 5 per code, then the code is deleted |
| Resend | after 60 s, at most 3 per pending session |
| Per student | 6 codes an hour, 15 a day |
| Per guardian contact | 15 a day across all their children (stops SMS flooding) |
| Per IP | 20 an hour (existing `otpPerIp`) |
| After success | session id rotates; attempts and resend counters cleared |
| Lockout | when limits are hit: wait, or ask the school office (D4) |
| Responses | identical wording whether a contact exists or not; destination always masked; codes never logged (the dev adapter logs them only outside production) |
| Trusted-device cookie | HttpOnly, Secure, SameSite=Strict, 30 days; only its hash is stored; revoked on password change and from Active sessions |

## 6. Delivery provider (decision needed)

The provider plugs in behind the existing `MessageDelivery` class, so the choice stays changeable.

- **SMS in India** requires DLT registration with TRAI: a registered sender ID and pre-approved message templates. Allow 1–3 weeks. Candidates: MSG91, Gupshup, Twilio, AWS SNS (all support DLT).
- **Email**: Amazon SES, Postmark or SendGrid, with SPF, DKIM and DMARC on the sending domain.
- Needed in the code: new message kinds (`student_login_otp`, `guardian_contact_verification`, `guardian_signin_notice`), provider delivery-status webhooks (signed), retries through an outbox so a slow provider cannot block sign-in, and a per-school monthly SMS cap for cost.
- Secrets live in the server environment only, never in the frontend.

## 7. Active sessions (delivered alongside)

The same work makes the student's Active sessions list real:

- Store a device summary (browser, OS), a coarse location from the IP, `createdAt` and `lastSeenAt` in each session record.
- `GET /auth/sessions` lists the user's sessions by an opaque public id (never the hash). `DELETE /auth/sessions/:id` ends one. `logout-all` stays.
- The Security tab then shows real devices, and the 2FA card shows the real status and masked destination.

## 8. Backend API endpoints

All under `/api/v1`, school realm, CSRF and Origin checks as today. Request bodies validated with Zod (`.strict()`); every response masks contacts.

| Method and path | Who | Purpose |
|---|---|---|
| `POST /auth/login` (changed) | public | After the password check, may return `{ secondFactor: { step: "guardian_otp", channel, maskedDestination, resendAfterSecs } }` with a session in stage `guardian_otp_pending` |
| `POST /auth/guardian-otp/verify` | pending session | `{ code, trustDevice }`. Rotates the session to `active`; sets the trusted-device cookie when asked |
| `POST /auth/guardian-otp/resend` | pending session | Sends a new code within the resend limits; returns the new `resendAfterSecs` |
| `GET /auth/sessions` | signed-in user | This user's sessions: public id, browser, OS, coarse location, created, last seen, `current` |
| `DELETE /auth/sessions/:id` | signed-in user | Ends one of the user's own sessions (never another user's) |
| `GET /auth/trusted-devices`, `DELETE /auth/trusted-devices/:id` | signed-in user | List and revoke trusted devices |
| `GET /students/me/second-factor` | student | Status for the Security tab: policy, whether a verified father's contact exists, masked destination |
| `POST /guardians/:id/contacts/verify/start`, `POST /guardians/:id/contacts/verify/confirm` | school office (`guardians.manage`) or that guardian | Verify a father's phone or email before it can receive codes |
| `PATCH /guardians/:id/contacts` | school office or that guardian; **never a student** | Change a contact; clears verification, notifies the old contact, starts the 24-hour cooldown |
| `PATCH /school/settings` (field added) | school admin (`settings.manage`) | `student_login_verification`: `off`, `new_device` or `always` |
| `POST /delivery/webhooks/:provider` | provider only (signed) | Delivery status for sent codes |

### 8.1 Student accounts: settings are view only (decided 2026-12-23)

Student Settings in the frontend are read-only. The server must enforce the same rule, so hiding buttons is never the only protection:

| Endpoint | Rule for the `student` role |
|---|---|
| `POST /auth/password/change` (exists today) | **Refuse with 403.** Students cannot change their password through the authenticated endpoint. They use the public Forgot Password flow (`/auth/password/forgot`, `verify-otp`, `reset`) or ask the school office |
| `PATCH /me` (profile and contact details) | Refuse with 403. Corrections go through the school office |
| `PUT /notifications/preferences` | Refuse with 403; reads (`GET`) stay allowed |
| Guardian contact endpoints (section 4) | Already staff and guardian only; never students |

- The role is taken from the server session (membership roles), never from the request body.
- Each refusal is written to the audit log (`auth.password_change`, outcome `denied`, reason `student view-only`).
- Tests: a student session gets 403 from each endpoint above; the same calls still succeed for teachers, parents and staff; the Forgot Password flow still works for students.
- The frontend mock services already refuse these writes for students (development only).

## 9. Privacy and consent

- India's DPDP Act 2023 requires verifiable parental consent to process children's data. Guardian verification (section 4) can double as the consent record; legal review is needed before launch.
- Guardian contacts are visible only to the school office and the guardian. Students, teachers and drivers see only the masked form.
- Codes and device details are kept no longer than needed: codes 5 minutes, sign-in notices 90 days in the audit log.

## 10. Migration requirements

- One new migration; applied migrations are never edited. New tables start empty: no backfill and no change to existing rows.
- Review checklist before it runs (Phase 3 rule): forced RLS on each new table, grants for `acharya_app` only, no new SECURITY DEFINER functions without review.
- Order: run on a local copy, then staging, with `backup-verify.sh` passing before and after. Production only with your explicit approval.
- Rollback: the feature ships behind `student_login_verification = off`, so turning it off restores today's sign-in. A down migration drops only the new, empty tables. Guardian data entered later is exported before any drop.
- Importing existing guardian contacts (from admission records or spreadsheets) is a separate, reviewed step; imported contacts start **unverified**.

## 11. Tests required

- DB: RLS isolation for every new table; a student cannot read or change any guardian row.
- HTTP: pending stage grants nothing; codes bound to their session; expiry; attempt, resend and daily limits; session rotation; cross-school denial; contact change cooldown; trusted-device revocation on password change.
- Frontend: the code step on the login screen, masked destination, resend countdown, lockout message, keyboard and screen-reader use.
- Provider: contract tests against the provider sandbox; webhook signature checks.

## 12. Suggested order of work

1. Agree the `students` and `guardians` schema for Phase 4 as a whole.
   - Small, separate first step: the student view-only rules in section 8.1 (no migration needed).
2. Migration with the tables in section 3, plus RLS tests.
3. Guardian contact verification and the admin and parent screens for it.
4. Session device metadata plus the list and end-session endpoints (real Active sessions).
5. Guardian OTP sign-in step behind the school policy flag, dev adapter only.
6. Provider integration (after DLT approval), staging trial with one school, then rollout.

## 13. Decisions needed from you

- **D1 Provider:** which SMS provider, and email as well or as a fallback?
- **D2 Who receives codes:** decided 2026-12-23: the student's registered father.
- **D3 No father on record, or his contact unverified:** block student sign-in, fall back to the mother or guardian, or allow sign-in and alert the school office?
- **D4 Locked out (parent unreachable, say during an exam):** may the school office issue a one-time bypass code (audited)?
- **D5 When to ask:** every sign-in, or only on a new device (recommended)?
- **D6 Scope:** students only, or offer the same to parents and staff later?
