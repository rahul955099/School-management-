import { Body, Controller, Get, Headers, HttpCode, Param, ParseUUIDPipe, Post, Req } from "@nestjs/common";
import { ApiHeader, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Request } from "express";
import { randomInt } from "node:crypto";
import { z } from "zod";
import { email } from "@acharya/shared";
import { AuditService } from "../audit/audit.service";
import { ApiError, Errors } from "../common/errors";
import { metaOf } from "../common/request";
import { ApiZodBody, zodBody } from "../common/zod";
import { PlatformDb } from "../database/platform-db";
import { BOARD_IN, REG_STATUS } from "../platform/mappers";
import { randomToken, safeEqual, sha256, sha256Hex } from "../security/crypto";
import { LIMITS, RateLimiter } from "../security/rate-limit";
import { Realm } from "../sessions/decorators";

const e164 = z.string().regex(/^\+[1-9][0-9]{7,14}$/, "Use international format, e.g. +919876543210");
const registrationBody = z
  .object({
    schoolName: z.string().trim().min(3).max(150),
    board: z.enum(["CBSE", "ICSE", "State Board", "IB", "Cambridge"]),
    city: z.string().trim().min(2).max(80),
    state: z.string().trim().min(2).max(80),
    contactName: z.string().trim().min(2).max(120),
    contactRole: z.string().trim().min(2).max(80),
    contactEmail: email,
    contactPhone: e164,
    studentsEstimate: z.number().int().min(1).max(100_000),
    requestedPlan: z.enum(["trial", "basic", "standard", "premium", "enterprise"]),
    documents: z.array(z.object({ name: z.string().trim().min(1).max(120) }).strict()).max(10).default([]),
    /** Applicant agrees to the terms and to processing of the submitted contact details. */
    consent: z.literal(true, { error: "Consent is required to submit an application" }),
    /** Honeypot: hidden from people, filled in by bots. Must stay empty. */
    website: z.string().max(0, "Leave this field empty").optional(),
  })
  .strict();

const uuid = new ParseUUIDPipe({ exceptionFactory: () => Errors.notFound() });

/**
 * Anonymous school registration. Runs as the restricted acharya_public database role: it can
 * insert a pending application and read back its status columns, nothing else.
 * CAPTCHA is not connected in Phase 3 (no external services); rate limits and a honeypot apply.
 */
@ApiTags("onboarding")
@Realm("public")
@Controller("public/school-registrations")
export class PublicRegistrationController {
  constructor(
    private readonly db: PlatformDb,
    private readonly limiter: RateLimiter,
    private readonly audit: AuditService,
  ) {}

  @Post()
  @HttpCode(201)
  @ApiOperation({ summary: "Submit a school registration. Returns a status token once; keep it to check progress." })
  @ApiHeader({ name: "Idempotency-Key", required: false })
  @ApiZodBody(registrationBody)
  async submit(@Body(zodBody(registrationBody)) b: z.infer<typeof registrationBody>, @Headers("idempotency-key") idempotencyKey: string | undefined, @Req() req: Request) {
    const meta = metaOf(req);
    await this.limiter.hit(LIMITS.registrationPerIp, meta.ip ?? "unknown");
    const settings = await this.db.run((tx) => tx.platformSetting.findUniqueOrThrow({ where: { id: 1 } }));
    if (!settings.allowSelfRegistration || settings.maintenanceMode) throw Errors.forbidden("New school registrations are closed at the moment.");
    // The stored key is bound to the request body: the same key with a different application
    // creates a new one, so a guessed or reused key never returns someone else's application.
    const key = idempotencyKey && /^[A-Za-z0-9-]{8,64}$/.test(idempotencyKey) ? sha256Hex(`${idempotencyKey}\n${JSON.stringify(b)}`) : null;

    const statusToken = randomToken(24);
    const applicationNo = `REG-${new Date().getUTCFullYear()}-${randomInt(100000, 1000000)}`;
    const row = await this.db.runAsPublic(async (tx) => {
      if (key) {
        const [prior] = await tx.$queryRaw<{ id: string; application_no: string; status: string }[]>`
          SELECT id, application_no, status::text AS status FROM school_registrations WHERE idempotency_key = ${key}`;
        if (prior) return { ...prior, replay: true };
      }
      const [created] = await tx.$queryRaw<{ id: string; application_no: string; status: string }[]>`
        INSERT INTO school_registrations (application_no, school_name, board, city, state, contact_name, contact_role, contact_email,
          contact_phone, students_estimate, requested_plan_id, documents, consent_at, status_token_hash, idempotency_key)
        VALUES (${applicationNo}, ${b.schoolName}, ${BOARD_IN[b.board]}::school_board, ${b.city}, ${b.state}, ${b.contactName}, ${b.contactRole},
          ${b.contactEmail}, ${b.contactPhone}, ${b.studentsEstimate}, ${b.requestedPlan},
          ${JSON.stringify(b.documents.map((d) => ({ name: d.name, verified: false })))}::jsonb, now(), ${sha256(statusToken)}, ${key})
        RETURNING id, application_no, status::text AS status`;
      return { ...created, replay: false };
    });
    if (row.replay) {
      // Same request repeated: the original status token is not stored and cannot be shown again.
      return { id: row.id, applicationNo: row.application_no, status: REG_STATUS[row.status as "pending_review"], statusToken: null, duplicate: true };
    }
    await this.db.run((tx) =>
      this.audit.platform(tx, null, { action: "registration.submitted", targetType: "school_registration", targetId: row.id, changes: { schoolName: b.schoolName, contactEmail: b.contactEmail } }, meta),
    );
    return { id: row.id, applicationNo: row.application_no, status: REG_STATUS.pending_review, statusToken };
  }

  @Get(":id/status")
  @ApiOperation({ summary: "Application status. Requires the status token in the X-Status-Token header (never in the URL)." })
  @ApiHeader({ name: "X-Status-Token", required: true })
  async status(@Param("id", uuid) id: string, @Headers("x-status-token") token: string | undefined) {
    if (!token) throw new ApiError(404, "NOT_FOUND", "Not found");
    const [r] = await this.db.runAsPublic((tx) =>
      tx.$queryRaw<{ application_no: string; status: string; status_token_hash: Uint8Array; submitted_at: Date }[]>`
        SELECT application_no, status::text AS status, status_token_hash, submitted_at FROM school_registrations WHERE id = ${id}::uuid`,
    );
    if (!r || !safeEqual(Buffer.from(r.status_token_hash), sha256(token))) throw Errors.notFound();
    return { applicationNo: r.application_no, status: REG_STATUS[r.status as "pending_review"], submittedOn: r.submitted_at.toISOString() };
  }
}
