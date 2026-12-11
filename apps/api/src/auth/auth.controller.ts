import { Body, Controller, Get, HttpCode, Inject, Post, Req, Res } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Request, Response } from "express";
import { z } from "zod";
import { changePasswordSchema, loginRequestSchema, otpVerifySchema, passwordResetRequestSchema, passwordResetSchema, newPassword } from "@acharya/shared";
import { metaOf } from "../common/request";
import { ApiZodBody, zodBody } from "../common/zod";
import { ENV, type Env } from "../config/env";
import { clearSessionCookies, setSessionCookies } from "../sessions/cookies";
import { AllowStages, Public, Realm, SchoolAuth } from "../sessions/decorators";
import type { LoadedSession, SchoolSession } from "../sessions/types";
import { AuthService, type IssuedSession } from "./auth.service";

const loginBody = loginRequestSchema.strict();
const selectSchoolBody = z.object({ schoolId: z.uuid() }).strict();
const forgotBody = passwordResetRequestSchema.strict();
const otpBody = otpVerifySchema.strict();
const resetBody = passwordResetSchema.strict();
const changeBody = changePasswordSchema;
const acceptBody = z
  .object({ token: z.string().min(20).max(100), newPassword: newPassword.optional(), currentPassword: z.string().min(1).max(128).optional() })
  .strict();

/** School-realm authentication (all 13 school roles, including School Owner and Bus Driver). */
@ApiTags("auth")
@Realm("school")
@Controller("auth")
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  private issue(res: Response, s: IssuedSession) {
    setSessionCookies(res, "school", s.id, s.hash, this.env.SESSION_SECRET, s.data.remember ? s.data.absoluteExpiresAt : null);
  }

  @Post("login")
  @Public()
  @HttpCode(200)
  @ApiOperation({ summary: "Sign in. Sets the HttpOnly session cookie; may require choosing a school." })
  @ApiZodBody(loginBody)
  async login(@Body(zodBody(loginBody)) body: z.infer<typeof loginBody>, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const { result, session } = await this.auth.login(body, metaOf(req), req.auth);
    this.issue(res, session);
    return result;
  }

  @Post("session/school")
  @AllowStages("select_school", "active")
  @HttpCode(200)
  @ApiOperation({ summary: "Choose or switch school. Membership is re-validated; the session id rotates." })
  @ApiZodBody(selectSchoolBody)
  async selectSchool(
    @Body(zodBody(selectSchoolBody)) body: z.infer<typeof selectSchoolBody>,
    @SchoolAuth() s: LoadedSession<SchoolSession>,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { result, session } = await this.auth.selectSchool(s, body.schoolId, metaOf(req));
    this.issue(res, session);
    return result;
  }

  @Get("session/schools")
  @AllowStages("select_school", "active")
  @ApiOperation({ summary: "Schools this account can use with the signed-in role." })
  schools(@SchoolAuth() s: LoadedSession<SchoolSession>) {
    return this.auth.schoolsFor(s);
  }

  @Get("session")
  @AllowStages("select_school", "active")
  @ApiOperation({ summary: "The current session (restores the signed-in user after a reload)." })
  async session(@SchoolAuth() s: LoadedSession<SchoolSession>) {
    const result = this.auth.result({ id: "", hash: s.hash, data: s.data });
    return s.data.stage === "active" ? result : { ...result, requiresSchoolSelection: true, schools: await this.auth.schoolsFor(s) };
  }

  @Post("logout")
  @AllowStages("select_school", "active")
  @HttpCode(204)
  async logout(@SchoolAuth() s: LoadedSession<SchoolSession>, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(s, metaOf(req), false);
    clearSessionCookies(res, "school");
  }

  @Post("logout-all")
  @AllowStages("select_school", "active")
  @HttpCode(204)
  @ApiOperation({ summary: "End every session of this account on every device." })
  async logoutAll(@SchoolAuth() s: LoadedSession<SchoolSession>, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(s, metaOf(req), true);
    clearSessionCookies(res, "school");
  }

  @Post("password/forgot")
  @Public()
  @HttpCode(200)
  @ApiZodBody(forgotBody)
  forgot(@Body(zodBody(forgotBody)) body: z.infer<typeof forgotBody>, @Req() req: Request) {
    return this.auth.requestPasswordReset(body.identifier, metaOf(req));
  }

  @Post("password/verify-otp")
  @Public()
  @HttpCode(200)
  @ApiZodBody(otpBody)
  verifyOtp(@Body(zodBody(otpBody)) body: z.infer<typeof otpBody>, @Req() req: Request) {
    return this.auth.verifyOtp(body.identifier, body.otp, metaOf(req));
  }

  @Post("password/reset")
  @Public()
  @HttpCode(204)
  @ApiZodBody(resetBody)
  async reset(@Body(zodBody(resetBody)) body: z.infer<typeof resetBody>, @Req() req: Request) {
    await this.auth.resetPassword(body.resetToken, body.newPassword, metaOf(req));
  }

  @Post("password/change")
  @HttpCode(204)
  @ApiZodBody(changeBody)
  async change(@Body(zodBody(changeBody)) body: z.infer<typeof changeBody>, @SchoolAuth() s: LoadedSession<SchoolSession>, @Req() req: Request) {
    await this.auth.changePassword(s, body.currentPassword, body.newPassword, metaOf(req));
  }

  @Post("invitations/accept")
  @Public()
  @HttpCode(200)
  @ApiOperation({ summary: "Accept a school invitation (new accounts set a password; existing accounts confirm theirs)." })
  @ApiZodBody(acceptBody)
  accept(@Body(zodBody(acceptBody)) body: z.infer<typeof acceptBody>, @Req() req: Request) {
    return this.auth.acceptInvitation(body, metaOf(req));
  }
}
