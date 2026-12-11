import { SetMetadata, createParamDecorator, type ExecutionContext } from "@nestjs/common";
import type { Request } from "express";
import { tenantContext, type TenantContext } from "../database/tenant-context";
import type { LoadedSession, PlatformSession, Realm as RealmName, SchoolSession } from "./types";

export const REALM_KEY = "acharya:realm";
export const PUBLIC_KEY = "acharya:public";
export const STAGES_KEY = "acharya:stages";
export const PERMISSIONS_KEY = "acharya:permissions";

/** Which session cookie and which origin allow-list a controller uses. Required on every controller. */
export const Realm = (realm: RealmName | "public") => SetMetadata(REALM_KEY, realm);
/** No session required (sign-in, password reset, public registration). Origin checks still apply. */
export const Public = () => SetMetadata(PUBLIC_KEY, true);
/** Session stages allowed (default: only "active"). */
export const AllowStages = (...stages: string[]) => SetMetadata(STAGES_KEY, stages);
/** Every listed permission is required (checked server-side against the session). */
export const RequirePermission = (...keys: string[]) => SetMetadata(PERMISSIONS_KEY, keys);

declare module "express-serve-static-core" {
  interface Request {
    auth?: LoadedSession;
    requestId: string;
  }
}

export const SchoolAuth = createParamDecorator((_: unknown, ctx: ExecutionContext) => {
  const s = ctx.switchToHttp().getRequest<Request>().auth;
  if (!s || s.data.realm !== "school") throw new Error("SchoolAuth used on a route without a school session");
  return s as LoadedSession<SchoolSession>;
});

export const PlatformAuth = createParamDecorator((_: unknown, ctx: ExecutionContext) => {
  const s = ctx.switchToHttp().getRequest<Request>().auth;
  if (!s || s.data.realm !== "platform") throw new Error("PlatformAuth used on a route without a platform session");
  return s as LoadedSession<PlatformSession>;
});

/** The ONLY way request handlers obtain a tenant context: from the server-side session. */
export function tenantOf(session: SchoolSession): TenantContext {
  if (session.stage !== "active" || !session.schoolId) throw new Error("tenantOf: session has no school");
  return tenantContext(session.schoolId, session.userId, session.membershipId);
}
