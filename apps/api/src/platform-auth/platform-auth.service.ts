import { Inject, Injectable } from "@nestjs/common";
import type Redis from "ioredis";
import { generateSecret, generateSync, generateURI } from "otplib";
import { randomBytes } from "node:crypto";
import { PLATFORM_PERMISSION_KEYS } from "@sms/shared";
import { AuditService } from "../audit/audit.service";
import { ApiError, Errors } from "../common/errors";
import type { RequestMeta } from "../common/request";
import { ENV, type Env } from "../config/env";
import { PlatformDb } from "../database/platform-db";
import { decrypt, encrypt, hmac, maskIdentifier, randomToken, safeEqual, sha256Hex } from "../security/crypto";
import { PasswordService } from "../security/passwords";
import { LIMITS, RateLimiter } from "../security/rate-limit";
import { REDIS } from "../security/redis";
import { SessionStore } from "../sessions/session.store";
import type { LoadedSession, PlatformSession } from "../sessions/types";

const MAX_FAILED = 5;
const LOCK_MINUTES = 15;
const RECOVERY_CODES = 10;
const PERIOD = 30;
const INVITE_TTL_SECS = 72 * 3600;
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I

type PlatformRole = PlatformSession["platformRole"];

/** Platform roles → platform permissions. None of them holds a school permission. */
export const PLATFORM_ROLE_PERMISSIONS: Record<PlatformRole, readonly string[]> = {
  super_admin: PLATFORM_PERMISSION_KEYS,
  support: ["platform.dashboard", "platform.schools.view", "platform.support.manage"],
  billing: ["platform.dashboard", "platform.schools.view", "platform.subscriptions.view", "platform.analytics.view"],
  onboarding: ["platform.dashboard", "platform.schools.view", "platform.registrations.review"],
};

export interface IssuedPlatformSession {
  id: string;
  hash: string;
  data: PlatformSession;
}

/** Normalises "abcde-fghij" / "ABCDE FGHIJ" to "ABCDEFGHIJ". */
const normaliseCode = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, "");

@Injectable()
export class PlatformAuthService {
  constructor(
    private readonly db: PlatformDb,
    private readonly sessions: SessionStore,
    private readonly passwords: PasswordService,
    private readonly limiter: RateLimiter,
    private readonly audit: AuditService,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(ENV) private readonly env: Env,
  ) {}

  // ---------------------------------------------------------- step 1: password

  async login(input: { email: string; password: string }, meta: RequestMeta, existing: LoadedSession | undefined) {
    const email = input.email.trim();
    await this.limiter.hit(LIMITS.loginPerIp, meta.ip ?? "unknown");
    await this.limiter.hit(LIMITS.loginPerIdentifier, `platform:${email.toLowerCase()}`);
    const staff = await this.db.run((tx) => tx.platformStaff.findUnique({ where: { email } }));
    const ok = await this.passwords.verify(staff?.passwordHash, input.password);
    const label = maskIdentifier(email);
    const fail = (reason: string, outcome: "failed" | "denied" = "failed") =>
      this.db.run((tx) => this.audit.platform(tx, null, { action: "platform.auth.login", outcome, reason: `${label}: ${reason}`, targetType: "platform_staff", targetId: staff?.id }, meta));

    if (!staff || !staff.passwordHash) {
      await fail("unknown account or invitation not accepted");
      throw new ApiError(400, "INVALID_CREDENTIALS", "Incorrect email or password.");
    }
    if (staff.lockedUntil && staff.lockedUntil.getTime() > Date.now()) {
      await fail("account locked", "denied");
      throw new ApiError(423, "ACCOUNT_LOCKED", "Too many failed attempts. Try again later.", { lockedUntil: staff.lockedUntil.toISOString() });
    }
    if (!ok) {
      const failed = (staff.lockedUntil && staff.lockedUntil.getTime() <= Date.now() ? 0 : staff.failedAttempts) + 1;
      const lockedUntil = failed >= MAX_FAILED ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null;
      await this.db.run((tx) => tx.platformStaff.update({ where: { id: staff.id }, data: { failedAttempts: lockedUntil ? 0 : failed, lockedUntil } }));
      await fail(lockedUntil ? "locked after repeated failures" : "wrong password");
      if (lockedUntil) throw new ApiError(423, "ACCOUNT_LOCKED", "Too many failed attempts. Your account is locked for 15 minutes.", { lockedUntil: lockedUntil.toISOString() });
      throw new ApiError(400, "INVALID_CREDENTIALS", "Incorrect email or password.", { attemptsLeft: MAX_FAILED - failed });
    }
    if (staff.status !== "active") {
      await fail("account disabled", "denied");
      throw new ApiError(403, "ACCOUNT_DISABLED", "This platform account has been deactivated.");
    }
    await this.db.run((tx) => tx.platformStaff.update({ where: { id: staff.id }, data: { failedAttempts: 0, lockedUntil: null } }));
    if (existing) await this.sessions.destroy(existing.data.realm, existing.hash);

    const now = Date.now();
    const enrolled = !!staff.totpEnrolledAt && !!staff.totpSecretEnc;
    const secret = enrolled ? null : generateSecret();
    const data: PlatformSession = {
      realm: "platform",
      stage: enrolled ? "mfa_pending" : "mfa_enroll",
      staffId: staff.id,
      name: staff.fullName,
      email: staff.email,
      platformRole: staff.role,
      permissions: [],
      pendingTotpSecretEnc: secret ? encrypt(this.env.totpKey, secret).toString("base64") : null,
      createdAt: now,
      absoluteExpiresAt: now + 12 * 3600 * 1000,
      idleSecs: 300,
    };
    const session = { ...(await this.sessions.create(data)), data };
    if (enrolled) return { session, result: { step: "totp" as const } };
    return {
      session,
      result: {
        step: "enroll" as const,
        // Shown once, to set up an authenticator app (RFC 6238, SHA-1, 6 digits, 30 s).
        otpauthUrl: generateURI({ secret: secret!, label: staff.email, issuer: "School Management System Platform" }),
        secret: secret!,
      },
    };
  }

  // ------------------------------------------------------ step 2: TOTP or code

  async verifySecondFactor(loaded: LoadedSession<PlatformSession>, input: { code?: string; recoveryCode?: string }, meta: RequestMeta) {
    await this.limiter.hit(LIMITS.totpPerSession, loaded.hash);
    const staff = await this.db.run((tx) => tx.platformStaff.findUniqueOrThrow({ where: { id: loaded.data.staffId } }));
    if (staff.status !== "active" || !staff.totpSecretEnc) throw Errors.unauthenticated();
    let recoveryCodesRemaining: number | undefined;

    if (input.code) {
      const secret = decrypt(this.env.totpKey, Buffer.from(staff.totpSecretEnc));
      const step = this.matchStep(secret, input.code, staff.totpLastStep === null ? null : Number(staff.totpLastStep));
      if (step === null) {
        await this.db.run((tx) => this.audit.platform(tx, loaded.data, { action: "platform.auth.totp", outcome: "failed", reason: "wrong or reused code" }, meta));
        throw new ApiError(400, "INVALID_OTP", "That code is incorrect or has already been used.");
      }
      // Replay protection: a time step is accepted at most once.
      const claimed = await this.db.run((tx) =>
        tx.platformStaff.updateMany({ where: { id: staff.id, OR: [{ totpLastStep: null }, { totpLastStep: { lt: BigInt(step) } }] }, data: { totpLastStep: BigInt(step) } }),
      );
      if (claimed.count !== 1) throw new ApiError(400, "INVALID_OTP", "That code has already been used.");
    } else if (input.recoveryCode) {
      const hash = this.recoveryHash(staff.id, input.recoveryCode);
      recoveryCodesRemaining = await this.db.run(async (tx) => {
        const used = await tx.platformRecoveryCode.updateMany({ where: { staffId: staff.id, codeHash: hash, usedAt: null }, data: { usedAt: new Date() } });
        if (used.count !== 1) return -1;
        const remaining = await tx.platformRecoveryCode.count({ where: { staffId: staff.id, usedAt: null } });
        await this.audit.platform(tx, loaded.data, { action: "platform.auth.recovery_code_used", reason: `${remaining} recovery codes remain` }, meta);
        return remaining;
      });
      if (recoveryCodesRemaining < 0) {
        await this.db.run((tx) => this.audit.platform(tx, loaded.data, { action: "platform.auth.recovery_code_used", outcome: "failed", reason: "invalid or used code" }, meta));
        throw new ApiError(400, "INVALID_OTP", "That recovery code is not valid.");
      }
    } else {
      throw Errors.validation("Enter the 6-digit code from your authenticator app, or a recovery code.");
    }
    const session = await this.activate(loaded, meta);
    return { session, result: { ...this.result(session), recoveryCodesRemaining } };
  }

  /** First sign-in: confirm the new authenticator with one code; receive recovery codes once. */
  async completeEnrollment(loaded: LoadedSession<PlatformSession>, code: string, meta: RequestMeta) {
    await this.limiter.hit(LIMITS.totpPerSession, loaded.hash);
    if (!loaded.data.pendingTotpSecretEnc) throw Errors.unauthenticated();
    const secret = decrypt(this.env.totpKey, Buffer.from(loaded.data.pendingTotpSecretEnc, "base64"));
    const step = this.matchStep(secret, code, null);
    if (step === null) throw new ApiError(400, "INVALID_OTP", "That code is incorrect. Check the time on your device and try again.");
    const codes = this.newRecoveryCodes();
    await this.db.run(async (tx) => {
      await tx.platformStaff.update({
        where: { id: loaded.data.staffId },
        data: { totpSecretEnc: new Uint8Array(encrypt(this.env.totpKey, secret)), totpEnrolledAt: new Date(), totpLastStep: BigInt(step) },
      });
      await this.replaceRecoveryCodes(tx, loaded.data.staffId, codes);
      await this.audit.platform(tx, loaded.data, { action: "platform.auth.totp_enrolled" }, meta);
    });
    const session = await this.activate({ ...loaded, data: { ...loaded.data, pendingTotpSecretEnc: null } }, meta);
    return { session, result: { ...this.result(session), recoveryCodes: codes } };
  }

  /** Replace all recovery codes. Requires a current authenticator code (not a recovery code). */
  async regenerateRecoveryCodes(loaded: LoadedSession<PlatformSession>, code: string, meta: RequestMeta) {
    await this.limiter.hit(LIMITS.totpPerSession, loaded.hash);
    const staff = await this.db.run((tx) => tx.platformStaff.findUniqueOrThrow({ where: { id: loaded.data.staffId } }));
    if (!staff.totpSecretEnc) throw Errors.forbidden();
    const step = this.matchStep(decrypt(this.env.totpKey, Buffer.from(staff.totpSecretEnc)), code, staff.totpLastStep === null ? null : Number(staff.totpLastStep));
    if (step === null) throw new ApiError(400, "INVALID_OTP", "That code is incorrect or has already been used.");
    const codes = this.newRecoveryCodes();
    await this.db.run(async (tx) => {
      await tx.platformStaff.update({ where: { id: staff.id }, data: { totpLastStep: BigInt(step) } });
      await this.replaceRecoveryCodes(tx, staff.id, codes);
      await this.audit.platform(tx, loaded.data, { action: "platform.auth.recovery_codes_regenerated" }, meta);
    });
    return { recoveryCodes: codes };
  }

  /**
   * Lost authenticator AND recovery codes: another Platform Super Admin resets the second
   * factor (never your own). The person keeps their password and must enrol a new
   * authenticator at next sign-in. All their sessions end. Reason required, audited.
   */
  async resetSecondFactor(actor: LoadedSession<PlatformSession>, targetId: string, reason: string, meta: RequestMeta) {
    if (actor.data.platformRole !== "super_admin") throw Errors.forbidden();
    if (actor.data.staffId === targetId) throw Errors.forbidden("You cannot reset your own two-factor authentication. Ask another Platform Super Admin.");
    await this.db.run(async (tx) => {
      const target = await tx.platformStaff.findUnique({ where: { id: targetId } });
      if (!target) throw Errors.notFound();
      await tx.platformStaff.update({ where: { id: targetId }, data: { totpSecretEnc: null, totpEnrolledAt: null, totpLastStep: null } });
      await tx.platformRecoveryCode.deleteMany({ where: { staffId: targetId } });
      await this.audit.platform(tx, actor.data, { action: "platform.staff.totp_reset", targetType: "platform_staff", targetId, reason }, meta);
    });
    await this.sessions.revokePrincipal("platform", targetId);
  }

  async logout(loaded: LoadedSession<PlatformSession>, meta: RequestMeta) {
    await this.sessions.destroy("platform", loaded.hash);
    if (loaded.data.stage === "active") await this.db.run((tx) => this.audit.platform(tx, loaded.data, { action: "platform.auth.logout" }, meta));
  }

  // -------------------------------------------------------- platform invitations

  /** Invite a platform team member. Returns the one-time token for delivery (dev adapter in Phase 3). */
  async invite(actor: LoadedSession<PlatformSession>, input: { email: string; fullName: string; role: PlatformRole }, meta: RequestMeta) {
    const token = randomToken(32);
    const staff = await this.db.run(async (tx) => {
      const created = await tx.platformStaff.create({ data: { email: input.email, fullName: input.fullName, role: input.role, status: "invited", createdById: actor.data.staffId } });
      await this.audit.platform(tx, actor.data, { action: "platform.staff.invited", targetType: "platform_staff", targetId: created.id, changes: { email: input.email, role: input.role } }, meta);
      return created;
    });
    await this.redis.set(`pinvite:${sha256Hex(token)}`, staff.id, "EX", INVITE_TTL_SECS);
    return { staff, token };
  }

  async acceptInvitation(token: string, newPassword: string, meta: RequestMeta) {
    await this.limiter.hit(LIMITS.invitationPerIp, meta.ip ?? "unknown");
    const key = `pinvite:${sha256Hex(token)}`;
    const staffId = await this.redis.get(key);
    if (!staffId || (await this.redis.del(key)) !== 1) throw Errors.notFound("This invitation is not valid or has expired.");
    const hash = await this.passwords.hash(newPassword);
    await this.db.run(async (tx) => {
      const updated = await tx.platformStaff.updateMany({ where: { id: staffId, status: "invited" }, data: { passwordHash: hash, passwordChangedAt: new Date(), status: "active" } });
      if (updated.count !== 1) throw Errors.conflict("This invitation has already been used.");
      await this.audit.platform(tx, null, { action: "platform.staff.invitation_accepted", targetType: "platform_staff", targetId: staffId }, meta);
    });
  }

  // ------------------------------------------------------------------ helpers

  result(session: IssuedPlatformSession) {
    const s = session.data;
    return {
      user: { id: s.staffId, name: s.name, email: s.email, phone: "", role: "platform_super_admin" as const, schoolId: "platform", schoolName: "School Management System Platform" },
      platformRole: s.platformRole,
      sessionId: session.hash.slice(0, 16),
      expiresAt: new Date(s.absoluteExpiresAt).toISOString(),
    };
  }

  /** Accepts the previous, current or next 30-second step, never a step already used. */
  matchStep(secret: string, code: string, lastStep: number | null): number | null {
    if (!/^\d{6}$/.test(code)) return null;
    const now = Math.floor(Date.now() / 1000 / PERIOD);
    let found: number | null = null;
    for (const step of [now - 1, now, now + 1]) {
      const expected = generateSync({ secret, epoch: step * PERIOD, period: PERIOD });
      // Compare every candidate (constant work), keep the match.
      if (safeEqual(expected, code) && (lastStep === null || step > lastStep) && found === null) found = step;
    }
    return found;
  }

  private async activate(loaded: LoadedSession<PlatformSession>, meta: RequestMeta): Promise<IssuedPlatformSession> {
    const data: PlatformSession = {
      ...loaded.data,
      stage: "active",
      permissions: [...PLATFORM_ROLE_PERMISSIONS[loaded.data.platformRole]],
      pendingTotpSecretEnc: null,
      idleSecs: 900,
    };
    const issued = await this.sessions.rotate(loaded.hash, data);
    await this.db.run(async (tx) => {
      await tx.platformStaff.update({ where: { id: data.staffId }, data: { lastLoginAt: new Date() } });
      await this.audit.platform(tx, data, { action: "platform.auth.login" }, meta);
    });
    return { ...issued, data };
  }

  private newRecoveryCodes(): string[] {
    return Array.from({ length: RECOVERY_CODES }, () => {
      const bytes = randomBytes(10);
      const chars = Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
      return `${chars.slice(0, 5)}-${chars.slice(5)}`;
    });
  }

  private recoveryHash(staffId: string, code: string) {
    return new Uint8Array(hmac(this.env.SESSION_SECRET, `recovery:${staffId}:${normaliseCode(code)}`));
  }

  private async replaceRecoveryCodes(tx: Parameters<Parameters<PlatformDb["run"]>[0]>[0], staffId: string, codes: string[]) {
    await tx.platformRecoveryCode.deleteMany({ where: { staffId } });
    await tx.platformRecoveryCode.createMany({ data: codes.map((c) => ({ staffId, codeHash: this.recoveryHash(staffId, c) })) });
  }
}
