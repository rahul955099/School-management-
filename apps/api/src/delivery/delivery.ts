import { Injectable } from "@nestjs/common";
import { logger } from "../common/logger";
import { maskIdentifier } from "../security/crypto";

export interface OutgoingMessage {
  kind: "password_reset_otp" | "invitation" | "platform_invitation";
  channel: "email" | "sms";
  to: string;
  subject: string;
  body: string;
}

export abstract class MessageDelivery {
  abstract send(message: OutgoingMessage): Promise<void>;
}

/**
 * DEVELOPMENT ONLY. Writes messages to the server log and keeps the last 50 in memory (tests
 * read them). Nothing is sent to anyone. loadEnv() refuses this adapter in production, and no
 * real SMS/e-mail provider is connected in Phase 3.
 */
@Injectable()
export class DevLogDelivery extends MessageDelivery {
  readonly sent: OutgoingMessage[] = [];

  async send(message: OutgoingMessage): Promise<void> {
    this.sent.push(message);
    if (this.sent.length > 50) this.sent.shift();
    logger.info({ kind: message.kind, channel: message.channel, to: maskIdentifier(message.to) }, `[dev-only delivery, not sent] ${message.subject}: ${message.body}`);
  }

  lastTo(to: string, kind?: OutgoingMessage["kind"]): OutgoingMessage | undefined {
    return [...this.sent].reverse().find((m) => m.to.toLowerCase() === to.toLowerCase() && (!kind || m.kind === kind));
  }
}
