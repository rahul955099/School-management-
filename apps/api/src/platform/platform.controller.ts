import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, Req } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { Request } from "express";
import { z } from "zod";
import { email } from "@acharya/shared";
import { Errors } from "../common/errors";
import { metaOf } from "../common/request";
import { ApiZodBody, ZodPipe, zodBody } from "../common/zod";
import { PlatformAuthService } from "../platform-auth/platform-auth.service";
import { PlatformAuth, Realm, RequirePermission } from "../sessions/decorators";
import type { LoadedSession, PlatformSession } from "../sessions/types";
import { TICKET_PRIORITY, TICKET_STATUS } from "./mappers";
import { PlatformService } from "./platform.service";

const uuid = new ParseUUIDPipe({ exceptionFactory: () => Errors.notFound() });
const schoolQuery = z.object({ q: z.string().max(100).optional(), status: z.enum(["All", "Active", "Inactive", "Trial"]).optional(), planId: z.string().max(20).optional() }).strict();
const statusBody = z.object({ status: z.enum(["Active", "Inactive"]), reason: z.string().trim().min(5, "Give a reason (at least 5 characters)").max(500) }).strict();
const reviewBody = z
  .object({ decision: z.enum(["Approved", "Rejected", "Needs information"]), note: z.string().trim().max(1000).default("") })
  .strict()
  .refine((b) => b.decision === "Approved" || b.note.length >= 5, { path: ["note"], message: "Explain the decision (at least 5 characters)" });
const inviteBody = z.object({ email, fullName: z.string().trim().min(2).max(120), role: z.enum(["super_admin", "support", "billing", "onboarding"]) }).strict();
const staffBody = z.object({ status: z.enum(["active", "disabled"]).optional(), role: z.enum(["super_admin", "support", "billing", "onboarding"]).optional() }).strict();
const resetTotpBody = z.object({ reason: z.string().trim().min(10, "Explain why (at least 10 characters)").max(500) }).strict();
const ticketBody = z
  .object({
    status: z.enum(Object.values(TICKET_STATUS) as [string, ...string[]]).optional(),
    priority: z.enum(Object.values(TICKET_PRIORITY) as [string, ...string[]]).optional(),
    assignee: z.string().max(120).optional(),
  })
  .strict();
const settingsBody = z
  .object({
    platformName: z.string().trim().min(2).max(60),
    supportEmail: email,
    supportPhone: z.string().regex(/^\+[1-9][0-9]{7,14}$/, "Use international format, e.g. +911800419000"),
    defaultTrialDays: z.number().int().min(0).max(90),
    gracePeriodDays: z.number().int().min(0).max(60),
    renewalReminderDays: z.array(z.number().int().min(1).max(90)).min(1).max(6),
    allowSelfRegistration: z.boolean(),
    requireManualApproval: z.literal(true, { error: "Manual approval is required in this release" }),
    maintenanceMode: z.boolean(),
    dataRegion: z.string().trim().min(2).max(60),
  })
  .partial()
  .strict();

/** Platform administration. Platform sessions only; the platform role cannot read school records. */
@ApiTags("platform")
@Realm("platform")
@Controller("platform")
export class PlatformController {
  constructor(
    private readonly platform: PlatformService,
    private readonly platformAuth: PlatformAuthService,
  ) {}

  @Get("overview")
  @RequirePermission("platform.dashboard")
  overview() {
    return this.platform.overview();
  }

  @Get("schools")
  @RequirePermission("platform.schools.view")
  schools(@Query(new ZodPipe(schoolQuery)) q: z.infer<typeof schoolQuery>) {
    return this.platform.listSchools(q);
  }

  @Get("schools/:id")
  @RequirePermission("platform.schools.view")
  school(@Param("id", uuid) id: string) {
    return this.platform.getSchool(id);
  }

  @Post("schools/:id/status")
  @HttpCode(200)
  @RequirePermission("platform.schools.manage")
  @ApiZodBody(statusBody)
  setStatus(@Param("id", uuid) id: string, @Body(zodBody(statusBody)) b: z.infer<typeof statusBody>, @PlatformAuth() s: LoadedSession<PlatformSession>, @Req() req: Request) {
    return this.platform.setSchoolStatus(s, id, b.status, b.reason, metaOf(req));
  }

  @Get("registrations")
  @RequirePermission("platform.registrations.review")
  registrations() {
    return this.platform.listRegistrations();
  }

  @Post("registrations/:id/review")
  @HttpCode(200)
  @RequirePermission("platform.registrations.review")
  @ApiZodBody(reviewBody)
  review(@Param("id", uuid) id: string, @Body(zodBody(reviewBody)) b: z.infer<typeof reviewBody>, @PlatformAuth() s: LoadedSession<PlatformSession>, @Req() req: Request) {
    return this.platform.reviewRegistration(s, id, b.decision, b.note, metaOf(req));
  }

  @Post("registrations/:id/provision")
  @HttpCode(200)
  @RequirePermission("platform.registrations.review")
  retry(@Param("id", uuid) id: string, @PlatformAuth() s: LoadedSession<PlatformSession>, @Req() req: Request) {
    return this.platform.retryProvisioning(s, id, metaOf(req));
  }

  @Get("plans")
  @RequirePermission("platform.subscriptions.view")
  plans() {
    return this.platform.listPlans();
  }

  @Get("subscriptions/alerts")
  @RequirePermission("platform.subscriptions.view")
  alerts() {
    return this.platform.listSubscriptionAlerts();
  }

  @Get("users")
  @RequirePermission("platform.users.manage")
  users() {
    return this.platform.listPlatformUsers();
  }

  @Post("users/invite")
  @HttpCode(201)
  @RequirePermission("platform.users.manage")
  @ApiZodBody(inviteBody)
  invite(@Body(zodBody(inviteBody)) b: z.infer<typeof inviteBody>, @PlatformAuth() s: LoadedSession<PlatformSession>, @Req() req: Request) {
    return this.platform.inviteStaff(s, b, metaOf(req));
  }

  @Patch("users/:id")
  @RequirePermission("platform.users.manage")
  @ApiZodBody(staffBody)
  updateUser(@Param("id", uuid) id: string, @Body(zodBody(staffBody)) b: z.infer<typeof staffBody>, @PlatformAuth() s: LoadedSession<PlatformSession>, @Req() req: Request) {
    return this.platform.updateStaff(s, id, b, metaOf(req));
  }

  @Post("users/:id/reset-2fa")
  @HttpCode(204)
  @RequirePermission("platform.users.manage")
  @ApiZodBody(resetTotpBody)
  async resetTwoFactor(@Param("id", uuid) id: string, @Body(zodBody(resetTotpBody)) b: z.infer<typeof resetTotpBody>, @PlatformAuth() s: LoadedSession<PlatformSession>, @Req() req: Request) {
    await this.platformAuth.resetSecondFactor(s, id, b.reason, metaOf(req));
  }

  @Get("analytics")
  @RequirePermission("platform.analytics.view")
  analytics() {
    return this.platform.analytics();
  }

  @Get("support/tickets")
  @RequirePermission("platform.support.manage")
  tickets() {
    return this.platform.listSupportTickets();
  }

  @Patch("support/tickets/:id")
  @RequirePermission("platform.support.manage")
  @ApiZodBody(ticketBody)
  updateTicket(@Param("id", uuid) id: string, @Body(zodBody(ticketBody)) b: z.infer<typeof ticketBody>, @PlatformAuth() s: LoadedSession<PlatformSession>, @Req() req: Request) {
    return this.platform.updateTicket(s, id, b, metaOf(req));
  }

  @Get("audit-logs")
  @RequirePermission("platform.audit.view")
  auditLogs() {
    return this.platform.listAuditLogs();
  }

  @Get("audit-logs/integrity")
  @RequirePermission("platform.audit.view")
  integrity() {
    return this.platform.verifyAuditChains();
  }

  @Get("settings")
  @RequirePermission("platform.settings.manage")
  settings() {
    return this.platform.getSettings();
  }

  @Patch("settings")
  @RequirePermission("platform.settings.manage")
  @ApiZodBody(settingsBody)
  updateSettings(@Body(zodBody(settingsBody)) b: z.infer<typeof settingsBody>, @PlatformAuth() s: LoadedSession<PlatformSession>, @Req() req: Request) {
    return this.platform.updateSettings(s, b, metaOf(req));
  }
}
