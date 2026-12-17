import { Inject, Injectable } from "@nestjs/common";
import type Redis from "ioredis";
import { ROLE_IDS, type RoleId } from "@sms/shared";
import { AuditService } from "../audit/audit.service";
import { ApiError, Errors } from "../common/errors";
import type { RequestMeta } from "../common/request";
import { ENV, type Env } from "../config/env";
import { tenantContext } from "../database/tenant-context";
import { TenantDb } from "../database/tenant-db";
import { MessageDelivery } from "../delivery/delivery";
import { hmac, maskIdentifier, numericCode, randomToken, safeEqual, sha256, sha256Hex } from "../security/crypto";
import { PasswordService } from "../security/passwords";
import { LIMITS, RateLimiter } from "../security/rate-limit";
import { REDIS } from "../security/redis";
import { tenantOf } from "../sessions/decorators";
import { Memberships, permissionsFor, usable, type MembershipRow } from "../sessions/memberships";
import { SessionStore } from "../sessions/session.store";
import type { LoadedSession, SchoolSession } from "../sessions/types";

export const MAX_FAILED_LOGINS = 5;
export const LOCK_MINUTES = 15;
const HOUR = 3600;
const OTP_TTL_SECS = 600;
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_SECS = 30;
const RESET_TOKEN_TTL_SECS = 900;
const INVITE_UUID = /^[A-Za-z0-9_-]{43}$/;

interface LoginRow {
  user_id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  status: "active" | "disabled";
  password_hash: string | null;
  failed_attempts: number | null;
  locked_until: Date | null;
  must_change_password: boolean | null;
}

/** What the web app's AuthService.login receives (LoginResult in src/services/contracts.ts). */
export interface LoginResult {
  user: {
    id: string;
    name: string;
    email: string;
    phone: string;
    role: RoleId;
    schoolId: string;
    schoolName?: string;
    profileId?: string;
    childIds?: string[];
  };
  /** Non-secret display id (prefix of the session hash). The real id is only in the HttpOnly cookie. */
  sessionId: string;
  expiresAt: string;
  mustChangePassword?: boolean;
  /** Phase 3 (additive): the account belongs to several schools for this role; choose one. */
  requiresSchoolSelection?: boolean;
  schools?: { id: string; name: string }[];
}

export interface IssuedSession {
  id: string;
  hash: string;
  data: SchoolSession;
}

const isRole = (r: string): r is RoleId => (ROLE_IDS as readonly string[]).includes(r);

@Injectable()
export class AuthService {
  constructor(
    private readonly db: TenantDb,
    private readonly sessions: SessionStore,
    private readonly memberships: Memberships,
    private readonly passwords: PasswordService,
    private readonly limiter: RateLimiter,
    private readonly audit: AuditService,
    private readonly delivery: MessageDelivery,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(ENV) private readonly env: Env,
  ) {}

  // ------------------------------------------------------------------ sign-in

  async login(
    input: { identifier: string; password: string; role: RoleId; remember: boolean },
    meta: RequestMeta,
    existing: LoadedSession | undefined,
  ): Promise<{ result: LoginResult; session: IssuedSession }> {
    const identifier = input.identifier.trim();
    await this.limiter.hit(LIMITS.loginPerIp, meta.ip ?? "unknown");
    await this.limiter.hit(LIMITS.loginPerIdentifier, identifier.toLowerCase());

    const [u] = await this.db.runWithoutTenant((tx) => tx.$queryRaw<LoginRow[]>`SELECT * FROM auth.login_lookup(${identifier})`);
    // Always run Argon2 (dummy hash when unknown) so timing does not reveal whether the account exists.
    const passwordOk = await this.passwords.verify(u?.password_hash, input.password);
    const label = maskIdentifier(identifier);

    if (!u || !u.password_hash) {
      await this.audit.auth("auth.login", "failed", label, null, null, "unknown account or no password set", meta);
      throw new ApiError(400, "INVALID_CREDENTIALS", "Incorrect email/phone or password.");
    }
    if (u.locked_until && u.locked_until.getTime() > Date.now()) {
      await this.audit.auth("auth.login", "denied", label, u.user_id, null, "account locked", meta);
      throw new ApiError(423, "ACCOUNT_LOCKED", "Too many failed attempts. Try again later or reset your password.", { lockedUntil: u.locked_until.toISOString() });
    }
    if (!passwordOk) {
      const [f] = await this.db.runWithoutTenant((tx) =>
        tx.$queryRaw<{ failed_attempts: number; locked_until: Date | null }[]>`SELECT * FROM auth.record_login_failure(${u.user_id}::uuid, ${MAX_FAILED_LOGINS}::int, ${LOCK_MINUTES}::int)`,
      );
      const locked = !!f?.locked_until;
      await this.audit.auth(locked ? "auth.lockout" : "auth.login", "failed", label, u.user_id, null, locked ? "locked after repeated failures" : "wrong password", meta);
      if (locked) throw new ApiError(423, "ACCOUNT_LOCKED", "Too many failed attempts. Your account is locked for 15 minutes.", { lockedUntil: f.locked_until!.toISOString() });
      throw new ApiError(400, "INVALID_CREDENTIALS", "Incorrect email/phone or password.", { attemptsLeft: Math.max(0, MAX_FAILED_LOGINS - (f?.failed_attempts ?? 0)) });
    }
    if (u.status !== "active") {
      await this.audit.auth("auth.login", "denied", label, u.user_id, null, "account disabled", meta);
      throw new ApiError(403, "ACCOUNT_DISABLED", "This account has been deactivated. Contact your school administrator.");
    }
    await this.db.runWithoutTenant((tx) => tx.$executeRaw`SELECT auth.record_login_success(${u.user_id}::uuid)`);

    // Authority comes from memberships in the database, never from the role the client sent.
    const all = await this.memberships.forUser(u.user_id);
    const candidates = all.filter((m) => usable(m, input.role));
    if (candidates.length === 0) {
      const other = all.find((m) => m.membership_status === "active" && m.school_status !== "inactive" && m.role_keys.some(isRole));
      await this.audit.auth("auth.login", "denied", label, u.user_id, null, other ? "role mismatch" : "no usable membership", meta);
      if (other) {
        throw new ApiError(400, "ROLE_MISMATCH", "This account is not registered for the selected role.", { actualRole: other.role_keys.find(isRole) });
      }
      const inactive = all.some((m) => m.membership_status === "active" && m.school_status === "inactive");
      throw new ApiError(403, "ACCOUNT_DISABLED", inactive ? "Your school's account is inactive. Contact your school." : "This account has no active school access.");
    }

    // A session presented at sign-in is discarded: the new session always gets a new id.
    if (existing) await this.sessions.destroy(existing.data.realm, existing.hash);

    const now = Date.now();
    const base: SchoolSession = {
      realm: "school",
      stage: "select_school",
      userId: u.user_id,
      name: u.full_name,
      email: u.email,
      phone: u.phone,
      role: input.role,
      schoolId: null,
      schoolName: null,
      membershipId: null,
      roles: [],
      permissions: [],
      profileType: null,
      profileRef: null,
      permVersion: 0,
      mustChangePassword: !!u.must_change_password,
      remember: input.remember,
      createdAt: now,
      absoluteExpiresAt: now + (input.remember ? 7 * 24 : 8) * HOUR * 1000,
      idleSecs: 600,
    };

    if (candidates.length > 1) {
      const session = { ...(await this.sessions.create(base)), data: base };
      await this.audit.auth("auth.login", "success", label, u.user_id, null, "school selection required", meta);
      return {
        session,
        result: { ...this.result(session), requiresSchoolSelection: true, schools: candidates.map((m) => ({ id: m.school_id, name: m.school_name })) },
      };
    }
    const session = await this.bind(base, candidates[0], null, meta, "auth.login");
    return { session, result: this.result(session) };
  }

  /**
   * Choose (or switch to) a school. The id is only a choice: the membership is re-read from the
   * database and must be active, in an active/trial school, and hold the signed-in role.
   * The session id is rotated.
   */
  async selectSchool(loaded: LoadedSession<SchoolSession>, schoolId: string, meta: RequestMeta): Promise<{ result: LoginResult; session: IssuedSession }> {
    const m = (await this.memberships.forUser(loaded.data.userId)).find((x) => x.school_id === schoolId && usable(x, loaded.data.role));
    if (!m) {
      await this.audit.auth("auth.school_selected", "denied", loaded.data.name, loaded.data.userId, null, "no usable membership for requested school", meta);
      throw Errors.notFound("School not found.");
    }
    const session = await this.bind(loaded.data, m, loaded.hash, meta, "auth.school_selected");
    return { session, result: this.result(session) };
  }

  async schoolsFor(loaded: LoadedSession<SchoolSession>) {
    return (await this.memberships.forUser(loaded.data.userId))
      .filter((m) => usable(m, loaded.data.role))
      .map((m) => ({ id: m.school_id, name: m.school_name, current: m.school_id === loaded.data.schoolId }));
  }

  async logout(loaded: LoadedSession<SchoolSession>, meta: RequestMeta, everywhere: boolean) {
    if (everywhere) await this.sessions.revokePrincipal("school", loaded.data.userId);
    await this.sessions.destroy("school", loaded.hash);
    if (loaded.data.stage === "active") {
      await this.db.run(tenantOf(loaded.data), (tx) => this.audit.school(tx, loaded.data, { action: everywhere ? "auth.logout_all" : "auth.logout" }, meta));
    }
  }

  result(session: IssuedSession): LoginResult {
    const s = session.data;
    return {
      user: {
        id: s.userId,
        name: s.name,
        email: s.email ?? "",
        phone: s.phone ?? "",
        role: s.role,
        schoolId: s.schoolId ?? "",
        schoolName: s.schoolName ?? undefined,
        profileId: s.profileRef ?? undefined,
        // Guardian–student links arrive with the school domain tables (Phase 4).
        childIds: s.role === "parent" ? [] : undefined,
      },
      sessionId: session.hash.slice(0, 16),
      expiresAt: new Date(s.absoluteExpiresAt).toISOString(),
      mustChangePassword: s.mustChangePassword || undefined,
    };
  }

  private async bind(base: SchoolSession, m: MembershipRow, oldHash: string | null, meta: RequestMeta, action: string): Promise<IssuedSession> {
    const permissions = permissionsFor(m, base.role);
    const admin = permissions.includes("admin.dashboard") || permissions.includes("fees.manage");
    const data: SchoolSession = {
      ...base,
      stage: "active",
      schoolId: m.school_id,
      schoolName: m.school_name,
      membershipId: m.membership_id,
      roles: m.role_keys,
      permissions,
      profileType: m.profile_type,
      profileRef: m.profile_ref,
      permVersion: await this.memberships.version(m.school_id),
      // Idle timeout: 30 minutes for administration and finance roles, 8 hours for others.
      idleSecs: admin ? 1800 : 8 * HOUR,
    };
    const issued = await this.sessions.rotate(oldHash, data);
    await this.db.run(tenantOf(data), (tx) => this.audit.school(tx, data, { action, targetType: "school_membership", targetId: m.membership_id }, meta));
    return { ...issued, data };
  }

  // ----------------------------------------------------------- password reset

  private otpKey(identifier: string) {
    return `otp:${sha256Hex(identifier.trim().toLowerCase())}`;
  }

  /** Same response whether or not the account exists (no account enumeration). */
  async requestPasswordReset(identifier: string, meta: RequestMeta) {
    const id = identifier.trim();
    await this.limiter.hit(LIMITS.otpPerIp, meta.ip ?? "unknown");
    await this.limiter.hit(LIMITS.otpPerIdentifier, id.toLowerCase());
    const resend = await this.redis.set(`${this.otpKey(id)}:resend`, "1", "EX", OTP_RESEND_SECS, "NX");
    if (resend !== "OK") throw Errors.rateLimited(OTP_RESEND_SECS);

    const channel = id.startsWith("+") ? ("SMS" as const) : ("Email" as const);
    const [u] = await this.db.runWithoutTenant((tx) => tx.$queryRaw<LoginRow[]>`SELECT * FROM auth.login_lookup(${id})`);
    if (u && u.status === "active" && u.password_hash) {
      const code = numericCode(6);
      await this.redis.multi()
        .set(this.otpKey(id), JSON.stringify({ userId: u.user_id, h: hmac(this.env.SESSION_SECRET, `otp:${u.user_id}:${code}`).toString("base64url") }), "EX", OTP_TTL_SECS)
        .del(`${this.otpKey(id)}:attempts`)
        .exec();
      await this.delivery.send({
        kind: "password_reset_otp",
        channel: channel === "SMS" ? "sms" : "email",
        to: id,
        subject: "School Management System password reset code",
        body: `Your code is ${code}. It expires in 10 minutes. If you did not ask for it, ignore this message.`,
      });
    }
    await this.audit.auth("auth.password_reset_requested", "success", maskIdentifier(id), u?.user_id ?? null, null, u ? null : "unknown identifier", meta);
    return { maskedDestination: maskIdentifier(id), channel, resendAfterSecs: OTP_RESEND_SECS };
  }

  async verifyOtp(identifier: string, otp: string, meta: RequestMeta) {
    const key = this.otpKey(identifier);
    const raw = await this.redis.get(key);
    if (!raw) throw new ApiError(400, "OTP_EXPIRED", "This code has expired. Request a new one.");
    const state = JSON.parse(raw) as { userId: string; h: string };
    // Atomic counter: parallel guesses each consume an attempt (no read-modify-write race).
    const [[, attempts]] = (await this.redis.multi().incr(`${key}:attempts`).expire(`${key}:attempts`, OTP_TTL_SECS, "NX").exec()) as [[null, number], unknown];
    if (attempts > OTP_MAX_ATTEMPTS) {
      await this.redis.del(key, `${key}:attempts`);
      throw new ApiError(400, "OTP_EXPIRED", "Too many incorrect codes. Request a new one.");
    }
    if (!safeEqual(hmac(this.env.SESSION_SECRET, `otp:${state.userId}:${otp}`).toString("base64url"), state.h)) {
      await this.audit.auth("auth.password_reset_otp", "failed", maskIdentifier(identifier), state.userId, null, "wrong code", meta);
      throw new ApiError(400, "INVALID_OTP", "That code is incorrect.", { attemptsLeft: OTP_MAX_ATTEMPTS - attempts });
    }
    // Single use: only the request that actually deletes the code gets a reset token.
    if ((await this.redis.del(key)) !== 1) throw new ApiError(400, "OTP_EXPIRED", "This code has expired. Request a new one.");
    await this.redis.del(`${key}:attempts`);
    const resetToken = randomToken(32);
    await this.redis.set(`reset:${sha256Hex(resetToken)}`, state.userId, "EX", RESET_TOKEN_TTL_SECS);
    return { resetToken };
  }

  async resetPassword(resetToken: string, newPassword: string, meta: RequestMeta) {
    const key = `reset:${sha256Hex(resetToken)}`;
    const userId = await this.redis.get(key);
    if (!userId) throw new ApiError(400, "OTP_EXPIRED", "This reset request has expired. Start again.");
    await this.assertNotReused(userId, newPassword);
    if ((await this.redis.del(key)) !== 1) throw new ApiError(400, "OTP_EXPIRED", "This reset request has expired. Start again.");
    const hash = await this.passwords.hash(newPassword);
    await this.db.runWithoutTenant((tx) => tx.$executeRaw`SELECT auth.reset_password(${userId}::uuid, ${hash})`);
    await this.sessions.revokePrincipal("school", userId);
    await this.audit.auth("auth.password_reset", "success", "user", userId, null, "all sessions ended", meta);
  }

  async changePassword(loaded: LoadedSession<SchoolSession>, currentPassword: string, newPassword: string, meta: RequestMeta) {
    const s = loaded.data;
    const cred = await this.db.run(tenantOf(s), (tx) => tx.userCredential.findUnique({ where: { userId: s.userId } }));
    if (!cred || !(await this.passwords.verify(cred.passwordHash, currentPassword))) {
      throw new ApiError(400, "INVALID_CREDENTIALS", "Your current password is incorrect.");
    }
    await this.assertNotReused(s.userId, newPassword);
    const hash = await this.passwords.hash(newPassword);
    await this.db.run(tenantOf(s), async (tx) => {
      await tx.userCredential.update({
        where: { userId: s.userId },
        data: { passwordHash: hash, passwordChangedAt: new Date(), mustChangePassword: false, passwordHistory: [cred.passwordHash, ...cred.passwordHistory].slice(0, 5) },
      });
      await this.audit.school(tx, s, { action: "auth.password_changed", targetType: "user", targetId: s.userId }, meta);
    });
    // Other devices are signed out; this one stays.
    await this.sessions.revokePrincipal("school", s.userId, loaded.hash);
    if (s.mustChangePassword) await this.sessions.update(loaded.hash, { ...s, mustChangePassword: false });
  }

  private async assertNotReused(userId: string, password: string) {
    const [row] = await this.db.runWithoutTenant((tx) => tx.$queryRaw<{ hashes: string[] | null }[]>`SELECT auth.password_hashes(${userId}::uuid) AS hashes`);
    for (const h of row?.hashes ?? []) {
      if (await this.passwords.verify(h, password)) throw Errors.validation("Choose a password you haven't used recently.", { fields: [{ path: "newPassword", message: "Recently used" }] });
    }
  }

  // ------------------------------------------------------------- invitations

  /**
   * Accept an invitation. New people set a password; people who already have an account
   * confirm their existing password (an invitation can never reset someone's password).
   * The school comes from the invitation row in the database, never from the request.
   */
  async acceptInvitation(input: { token: string; newPassword?: string; currentPassword?: string }, meta: RequestMeta) {
    await this.limiter.hit(LIMITS.invitationPerIp, meta.ip ?? "unknown");
    if (!INVITE_UUID.test(input.token)) throw Errors.notFound("This invitation is not valid.");
    const tokenHash = sha256(input.token);
    const [inv] = await this.db.runWithoutTenant((tx) =>
      tx.$queryRaw<
        { invitation_id: string; school_id: string; school_name: string; school_status: string; membership_id: string; user_id: string; has_password: boolean; expires_at: Date; accepted_at: Date | null; revoked_at: Date | null }[]
      >`SELECT * FROM auth.invitation_lookup(${tokenHash})`,
    );
    if (!inv) throw Errors.notFound("This invitation is not valid.");
    if (inv.accepted_at || inv.revoked_at || inv.expires_at.getTime() <= Date.now()) throw Errors.conflict("This invitation has already been used or has expired.");
    if (inv.school_status === "inactive") throw new ApiError(403, "ACCOUNT_DISABLED", "This school's account is inactive.");

    let newHash: string | null = null;
    if (inv.has_password) {
      const [row] = await this.db.runWithoutTenant((tx) => tx.$queryRaw<{ hashes: string[] | null }[]>`SELECT auth.password_hashes(${inv.user_id}::uuid) AS hashes`);
      if (!input.currentPassword || !(await this.passwords.verify(row?.hashes?.[0], input.currentPassword))) {
        throw new ApiError(400, "INVALID_CREDENTIALS", "Enter the password of your existing School Management System account to accept.", { existingAccount: true });
      }
    } else {
      if (!input.newPassword) throw Errors.validation("Choose a password.", { fields: [{ path: "newPassword", message: "Required" }] });
      newHash = await this.passwords.hash(input.newPassword);
    }

    const ctx = tenantContext(inv.school_id, inv.user_id, inv.membership_id);
    await this.db.run(ctx, async (tx) => {
      const used = await tx.invitation.updateMany({
        where: { id: inv.invitation_id, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
        data: { acceptedAt: new Date() },
      });
      if (used.count !== 1) throw Errors.conflict("This invitation has already been used or has expired.");
      await tx.schoolMembership.updateMany({ where: { id: inv.membership_id, status: "invited" }, data: { status: "active" } });
      if (newHash) await tx.userCredential.create({ data: { userId: inv.user_id, passwordHash: newHash } });
      await this.audit.schoolAs(tx, inv.school_id, { type: "user", id: inv.user_id, label: "Invited member" }, { action: "membership.invitation_accepted", targetType: "school_membership", targetId: inv.membership_id }, meta);
    });
    await this.memberships.bump(inv.school_id);
    return { schoolName: inv.school_name, existingAccount: inv.has_password };
  }
}
