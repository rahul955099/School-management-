import { Body, Controller, Get, HttpCode, Inject, Post, Req, Res } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Request, Response } from "express";
import { z } from "zod";
import { email, newPassword } from "@acharya/shared";
import { metaOf } from "../common/request";
import { ApiZodBody, zodBody } from "../common/zod";
import { ENV, type Env } from "../config/env";
import { clearSessionCookies, setSessionCookies } from "../sessions/cookies";
import { AllowStages, PlatformAuth, Public, Realm } from "../sessions/decorators";
import type { LoadedSession, PlatformSession } from "../sessions/types";
import { PlatformAuthService, type IssuedPlatformSession } from "./platform-auth.service";

const loginBody = z.object({ email, password: z.string().min(1).max(128) }).strict();
const secondFactorBody = z
  .object({ code: z.string().regex(/^\d{6}$/).optional(), recoveryCode: z.string().min(10).max(20).optional() })
  .strict()
  .refine((b) => !!b.code !== !!b.recoveryCode, { message: "Enter either a 6-digit code or a recovery code" });
const codeBody = z.object({ code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code") }).strict();
const acceptBody = z.object({ token: z.string().min(20).max(100), newPassword }).strict();

/**
 * Platform staff sign-in: separate endpoints, table, sessions and host-only cookie from school
 * users. TOTP is mandatory for every platform account.
 */
@ApiTags("platform-auth")
@Realm("platform")
@Controller("platform/auth")
export class PlatformAuthController {
  constructor(
    private readonly auth: PlatformAuthService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  private issue(res: Response, s: IssuedPlatformSession | { id: string; hash: string; data: PlatformSession }) {
    // Platform sessions are never persistent cookies (no "remember me").
    setSessionCookies(res, "platform", s.id, s.hash, this.env.SESSION_SECRET, null);
  }

  @Post("login")
  @Public()
  @HttpCode(200)
  @ApiOperation({ summary: "Step 1: password. Returns step 'totp' or, on first sign-in, 'enroll' with an otpauth URL." })
  @ApiZodBody(loginBody)
  async login(@Body(zodBody(loginBody)) body: z.infer<typeof loginBody>, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const { session, result } = await this.auth.login(body, metaOf(req), req.auth);
    this.issue(res, session);
    return result;
  }

  @Post("totp")
  @AllowStages("mfa_pending")
  @HttpCode(200)
  @ApiOperation({ summary: "Step 2: authenticator code or one recovery code. The session id rotates." })
  @ApiZodBody(secondFactorBody)
  async totp(
    @Body(zodBody(secondFactorBody)) body: z.infer<typeof secondFactorBody>,
    @PlatformAuth() s: LoadedSession<PlatformSession>,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { session, result } = await this.auth.verifySecondFactor(s, body, metaOf(req));
    this.issue(res, session);
    return result;
  }

  @Post("totp/enroll")
  @AllowStages("mfa_enroll")
  @HttpCode(200)
  @ApiOperation({ summary: "First sign-in: confirm the authenticator. Returns 10 one-time recovery codes (shown once)." })
  @ApiZodBody(codeBody)
  async enroll(
    @Body(zodBody(codeBody)) body: z.infer<typeof codeBody>,
    @PlatformAuth() s: LoadedSession<PlatformSession>,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { session, result } = await this.auth.completeEnrollment(s, body.code, metaOf(req));
    this.issue(res, session);
    return result;
  }

  @Post("recovery-codes/regenerate")
  @HttpCode(200)
  @ApiOperation({ summary: "Replace all recovery codes (requires a current authenticator code)." })
  @ApiZodBody(codeBody)
  regenerate(@Body(zodBody(codeBody)) body: z.infer<typeof codeBody>, @PlatformAuth() s: LoadedSession<PlatformSession>, @Req() req: Request) {
    return this.auth.regenerateRecoveryCodes(s, body.code, metaOf(req));
  }

  @Get("session")
  session(@PlatformAuth() s: LoadedSession<PlatformSession>) {
    return this.auth.result({ id: "", hash: s.hash, data: s.data });
  }

  @Post("logout")
  @AllowStages("mfa_pending", "mfa_enroll", "active")
  @HttpCode(204)
  async logout(@PlatformAuth() s: LoadedSession<PlatformSession>, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(s, metaOf(req));
    clearSessionCookies(res, "platform");
  }

  @Post("invitations/accept")
  @Public()
  @HttpCode(204)
  @ApiZodBody(acceptBody)
  async accept(@Body(zodBody(acceptBody)) body: z.infer<typeof acceptBody>, @Req() req: Request) {
    await this.auth.acceptInvitation(body.token, body.newPassword, metaOf(req));
  }
}
