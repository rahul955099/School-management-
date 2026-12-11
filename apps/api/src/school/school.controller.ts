import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query, Req } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { Request } from "express";
import { z } from "zod";
import { email } from "@acharya/shared";
import { Errors } from "../common/errors";
import { metaOf } from "../common/request";
import { ApiZodBody, ZodPipe, zodBody } from "../common/zod";
import { TICKET_CATEGORY, TICKET_PRIORITY } from "../platform/mappers";
import { Realm, RequirePermission, SchoolAuth } from "../sessions/decorators";
import type { LoadedSession, SchoolSession } from "../sessions/types";
import { SchoolService } from "./school.service";

type S = LoadedSession<SchoolSession>;
const uuid = new ParseUUIDPipe({ exceptionFactory: () => Errors.notFound() });
const e164 = z.string().regex(/^\+[1-9][0-9]{7,14}$/, "Use international format, e.g. +919876543210");
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

const profileBody = z
  .object({ address: z.string().trim().max(300), phone: e164, email, website: z.url().max(200), timezone: z.enum(["Asia/Kolkata", "Asia/Dubai", "Asia/Singapore", "UTC"]) })
  .partial()
  .strict();
const onboardingBody = z.object({ rolesReviewed: z.boolean() }).strict();
const yearBody = z.object({ name: z.string().regex(/^\d{4}-\d{2}$/, "Use e.g. 2026-27"), startsOn: date, endsOn: date, isCurrent: z.boolean().default(false) }).strict();
const campusBody = z.object({ name: z.string().trim().min(2).max(100), city: z.string().trim().min(2).max(80) }).strict();
const pageQuery = z
  .object({ page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(25), q: z.string().trim().max(100).optional() })
  .strict();
const inviteBody = z
  .object({ fullName: z.string().trim().min(2).max(120), email: email.optional(), phone: e164.optional(), roleKey: z.string().regex(/^[a-z_]{3,40}$/) })
  .strict()
  .refine((b) => b.email || b.phone, { message: "Give an email address or a phone number" });
const rolesBody = z.object({ roleKeys: z.array(z.string().regex(/^[a-z_]{3,40}$/)).min(1).max(5) }).strict();
const statusBody = z.object({ status: z.enum(["active", "suspended"]) }).strict();
const permissionsBody = z.object({ permissions: z.array(z.string().regex(/^[a-z.]{3,60}$/)).max(100) }).strict();
const ticketBody = z
  .object({
    subject: z.string().trim().min(5).max(200),
    category: z.enum(Object.values(TICKET_CATEGORY) as [string, ...string[]]),
    priority: z.enum(Object.values(TICKET_PRIORITY) as [string, ...string[]]).default("Medium"),
  })
  .strict();

/**
 * The signed-in user's own school. No route accepts a school id: the school always comes from
 * the server-side session, and row-level security enforces it again in PostgreSQL.
 */
@ApiTags("school")
@Realm("school")
@Controller("school")
export class SchoolController {
  constructor(private readonly school: SchoolService) {}

  @Get("profile")
  @RequirePermission("admin.dashboard")
  profile(@SchoolAuth() s: S) {
    return this.school.profile(s);
  }

  @Patch("profile")
  @RequirePermission("school.profile")
  @ApiZodBody(profileBody)
  updateProfile(@Body(zodBody(profileBody)) b: z.infer<typeof profileBody>, @SchoolAuth() s: S, @Req() req: Request) {
    return this.school.updateProfile(s, b, metaOf(req));
  }

  @Get("onboarding")
  @RequirePermission("settings.manage")
  onboarding(@SchoolAuth() s: S) {
    return this.school.onboarding(s);
  }

  @Patch("onboarding")
  @RequirePermission("settings.manage")
  @ApiZodBody(onboardingBody)
  updateOnboarding(@Body(zodBody(onboardingBody)) b: z.infer<typeof onboardingBody>, @SchoolAuth() s: S, @Req() req: Request) {
    return this.school.markRolesReviewed(s, b.rolesReviewed, metaOf(req));
  }

  @Get("academic-years")
  @RequirePermission("admin.dashboard")
  academicYears(@SchoolAuth() s: S) {
    return this.school.academicYears(s);
  }

  @Post("academic-years")
  @RequirePermission("academics.manage")
  @ApiZodBody(yearBody)
  addAcademicYear(@Body(zodBody(yearBody)) b: z.infer<typeof yearBody>, @SchoolAuth() s: S, @Req() req: Request) {
    return this.school.addAcademicYear(s, b, metaOf(req));
  }

  @Get("campuses")
  @RequirePermission("admin.dashboard")
  campuses(@SchoolAuth() s: S) {
    return this.school.campuses(s);
  }

  @Post("campuses")
  @RequirePermission("settings.manage")
  @ApiZodBody(campusBody)
  addCampus(@Body(zodBody(campusBody)) b: z.infer<typeof campusBody>, @SchoolAuth() s: S, @Req() req: Request) {
    return this.school.addCampus(s, b, metaOf(req));
  }

  @Get("members")
  @RequirePermission("users.manage")
  members(@Query(new ZodPipe(pageQuery)) q: z.infer<typeof pageQuery>, @SchoolAuth() s: S) {
    return this.school.members(s, q);
  }

  @Post("members/invite")
  @RequirePermission("users.manage")
  @ApiZodBody(inviteBody)
  invite(@Body(zodBody(inviteBody)) b: z.infer<typeof inviteBody>, @SchoolAuth() s: S, @Req() req: Request) {
    return this.school.invite(s, b, metaOf(req));
  }

  @Put("members/:id/roles")
  @HttpCode(204)
  @RequirePermission("users.manage")
  @ApiZodBody(rolesBody)
  async setRoles(@Param("id", uuid) id: string, @Body(zodBody(rolesBody)) b: z.infer<typeof rolesBody>, @SchoolAuth() s: S, @Req() req: Request) {
    await this.school.setMemberRoles(s, id, b.roleKeys, metaOf(req));
  }

  @Patch("members/:id/status")
  @HttpCode(204)
  @RequirePermission("users.manage")
  @ApiZodBody(statusBody)
  async setStatus(@Param("id", uuid) id: string, @Body(zodBody(statusBody)) b: z.infer<typeof statusBody>, @SchoolAuth() s: S, @Req() req: Request) {
    await this.school.setMemberStatus(s, id, b.status, metaOf(req));
  }

  @Get("roles")
  @RequirePermission("users.manage")
  roles(@SchoolAuth() s: S) {
    return this.school.roles(s);
  }

  @Get("permissions")
  @RequirePermission("permissions.manage")
  permissions(@SchoolAuth() s: S) {
    return this.school.permissionCatalogue(s);
  }

  @Put("roles/:id/permissions")
  @RequirePermission("permissions.manage")
  @ApiZodBody(permissionsBody)
  setPermissions(@Param("id", uuid) id: string, @Body(zodBody(permissionsBody)) b: z.infer<typeof permissionsBody>, @SchoolAuth() s: S, @Req() req: Request) {
    return this.school.setRolePermissions(s, id, b.permissions, metaOf(req));
  }

  @Get("audit-logs")
  @RequirePermission("settings.manage")
  auditLogs(@SchoolAuth() s: S) {
    return this.school.auditLogs(s);
  }

  @Get("support/tickets")
  @RequirePermission("admin.dashboard")
  tickets(@SchoolAuth() s: S) {
    return this.school.tickets(s);
  }

  @Post("support/tickets")
  @RequirePermission("admin.dashboard")
  @ApiZodBody(ticketBody)
  raiseTicket(@Body(zodBody(ticketBody)) b: z.infer<typeof ticketBody>, @SchoolAuth() s: S, @Req() req: Request) {
    return this.school.raiseTicket(s, b, metaOf(req));
  }
}
