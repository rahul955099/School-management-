import { Inject, Injectable, type CanActivate, type ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request, Response } from "express";
import { Errors } from "../common/errors";
import { ENV, type Env } from "../config/env";
import { clearSessionCookies, csrfValid, readSessionId } from "./cookies";
import { PERMISSIONS_KEY, PUBLIC_KEY, REALM_KEY, STAGES_KEY } from "./decorators";
import { Memberships, permissionsFor, usable } from "./memberships";
import { SessionStore } from "./session.store";
import type { LoadedSession, Realm, SchoolSession } from "./types";

const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Runs before every route:
 *  1. Origin allow-list on state-changing requests (per portal).
 *  2. Session from the portal's own host-only cookie (unknown ids are ignored, never adopted).
 *  3. CSRF token bound to that session on state-changing requests.
 *  4. Session stage (e.g. platform sessions are useless until TOTP is verified).
 *  5. School sessions: membership revalidated whenever the school's permission version moved.
 *  6. Required permissions.
 */
@Injectable()
export class SecurityGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionStore,
    private readonly memberships: Memberships,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const res = context.switchToHttp().getResponse<Response>();
    const targets = [context.getHandler(), context.getClass()];
    const realm = this.reflector.getAllAndOverride<Realm | "public" | undefined>(REALM_KEY, targets);
    if (!realm) throw new Error(`Route ${req.method} ${req.path} has no @Realm()`);
    const isPublic = realm === "public" || this.reflector.getAllAndOverride<boolean>(PUBLIC_KEY, targets);
    const unsafe = !SAFE.has(req.method);

    if (unsafe) this.checkOrigin(req, realm);

    if (realm === "public") return true;
    const loaded = await this.sessions.get(realm, readSessionId(req, realm));
    if (isPublic) {
      if (loaded) req.auth = loaded;
      return true;
    }
    if (!loaded) {
      if (readSessionId(req, realm)) clearSessionCookies(res, realm);
      throw Errors.unauthenticated();
    }
    if (unsafe && !csrfValid(req, this.env.SESSION_SECRET, realm, loaded.hash)) {
      throw Errors.forbidden("Security check failed (CSRF). Refresh the page and try again.");
    }
    const stages = this.reflector.getAllAndOverride<string[] | undefined>(STAGES_KEY, targets) ?? ["active"];
    if (!stages.includes(loaded.data.stage)) throw Errors.unauthenticated("Please finish signing in.");

    if (loaded.data.realm === "school" && loaded.data.stage === "active") await this.revalidate(loaded as LoadedSession<SchoolSession>, res);

    const required = this.reflector.getAllAndOverride<string[] | undefined>(PERMISSIONS_KEY, targets) ?? [];
    if (required.some((p) => !loaded.data.permissions.includes(p))) throw Errors.forbidden();
    req.auth = loaded;
    return true;
  }

  private checkOrigin(req: Request, realm: Realm | "public") {
    const origin = req.headers.origin;
    if (!origin) return; // non-browser clients; cookies are still CSRF-checked above
    const allowed =
      realm === "school" ? this.env.APP_ORIGINS : realm === "platform" ? this.env.PLATFORM_ORIGINS : [...this.env.APP_ORIGINS, ...this.env.PLATFORM_ORIGINS];
    if (!allowed.includes(origin)) throw Errors.forbidden("Cross-origin request blocked.");
  }

  /** Roles, permissions or membership changed since this session loaded them: reload or end it. */
  private async revalidate(loaded: LoadedSession<SchoolSession>, res: Response) {
    const s = loaded.data;
    const version = await this.memberships.version(s.schoolId!);
    if (version === s.permVersion) return;
    const m = (await this.memberships.forUser(s.userId)).find((x) => x.membership_id === s.membershipId);
    if (!m || !usable(m, s.role)) {
      await this.sessions.destroy("school", loaded.hash);
      clearSessionCookies(res, "school");
      throw Errors.unauthenticated("Your access to this school has changed. Please sign in again.");
    }
    loaded.data = { ...s, roles: m.role_keys, permissions: permissionsFor(m, s.role), schoolName: m.school_name, permVersion: version };
    await this.sessions.update(loaded.hash, loaded.data);
  }
}
