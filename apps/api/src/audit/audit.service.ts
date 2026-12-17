import { Injectable } from "@nestjs/common";
import type { RequestMeta } from "../common/request";
import type { Tx } from "../database/clients";
import { TenantDb } from "../database/tenant-db";
import { maskIdentifier } from "../security/crypto";
import type { PlatformSession, SchoolSession } from "../sessions/types";

export interface AuditInput {
  action: string;
  targetType?: string;
  targetId?: string;
  outcome?: "success" | "denied" | "failed";
  reason?: string;
  changes?: Record<string, unknown>;
}

const PERSONAL = /email|phone/i;

/** Masks e-mail addresses and phone numbers inside audit diffs. */
export function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, PERSONAL.test(k) && typeof v === "string" ? maskIdentifier(v) : redact(v)]));
  }
  return value;
}

/**
 * Append-only audit trail (audit_events). Writes happen inside the same transaction as the
 * change they describe, so a change is never committed without its audit row. The database
 * assigns time, sequence and hash chain (see the security migration).
 */
@Injectable()
export class AuditService {
  constructor(private readonly tenantDb: TenantDb) {}

  async school(tx: Tx, s: SchoolSession, e: AuditInput, meta: RequestMeta) {
    await this.schoolAs(tx, s.schoolId!, { type: "user", id: s.userId, label: s.name, role: s.role }, e, meta);
  }

  async schoolAs(tx: Tx, schoolId: string, actor: { type: string; id: string | null; label: string; role?: string }, e: AuditInput, meta: RequestMeta) {
    await tx.auditEvent.create({ data: { realm: "school", schoolId, ...this.row(actor, e, meta) } });
  }

  async platform(tx: Tx, s: Pick<PlatformSession, "staffId" | "name" | "platformRole"> | null, e: AuditInput & { schoolId?: string }, meta: RequestMeta) {
    const actor = s ? { type: "platform_staff", id: s.staffId, label: s.name, role: `platform_${s.platformRole}` } : { type: "system", id: null, label: "System" };
    await tx.auditEvent.create({ data: { realm: "platform", schoolId: e.schoolId ?? null, ...this.row(actor, e, meta) } });
  }

  /** Sign-in events before a school is known (failures, lockouts). Own transaction. */
  async auth(action: `auth.${string}`, outcome: "success" | "denied" | "failed", actorLabel: string, actorId: string | null, schoolId: string | null, reason: string | null, meta: RequestMeta) {
    await this.tenantDb.runWithoutTenant(
      (tx) =>
        tx.$executeRaw`SELECT audit.record_auth_event(${action}, ${outcome}, ${actorLabel}, ${actorId}::uuid, ${schoolId}::uuid, ${reason}, ${meta.requestId}, ${meta.ip}, ${meta.userAgentHash})`,
    );
  }

  private row(actor: { type: string; id: string | null; label: string; role?: string }, e: AuditInput, meta: RequestMeta) {
    return {
      actorType: actor.type,
      actorId: actor.id,
      actorLabel: actor.label,
      actorRole: actor.role ?? null,
      action: e.action,
      targetType: e.targetType ?? null,
      targetId: e.targetId ?? null,
      outcome: e.outcome ?? "success",
      reason: e.reason ?? null,
      changes: e.changes ? (redact(e.changes) as object) : undefined,
      requestId: meta.requestId,
      ip: meta.ip,
      userAgentHash: meta.userAgentHash,
    };
  }
}
