import { Inject, Injectable } from "@nestjs/common";
import type Redis from "ioredis";
import { Errors } from "../common/errors";
import { sha256Hex } from "./crypto";
import { REDIS } from "./redis";

export interface Limit {
  /** Bucket name, e.g. "login:ip". */
  name: string;
  limit: number;
  windowSecs: number;
}

export const LIMITS = {
  loginPerIp: { name: "login:ip", limit: 30, windowSecs: 900 },
  loginPerIdentifier: { name: "login:id", limit: 10, windowSecs: 900 },
  otpPerIdentifier: { name: "otp:id", limit: 5, windowSecs: 3600 },
  otpPerIp: { name: "otp:ip", limit: 20, windowSecs: 3600 },
  registrationPerIp: { name: "reg:ip", limit: 5, windowSecs: 3600 },
  invitationPerIp: { name: "invite:ip", limit: 20, windowSecs: 900 },
  totpPerSession: { name: "totp:sess", limit: 8, windowSecs: 900 },
} satisfies Record<string, Limit>;

/** Fixed-window counters in Redis. Keys are hashed so no identifier is stored in clear text. */
@Injectable()
export class RateLimiter {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async hit(limit: Limit, subject: string): Promise<void> {
    const key = `rl:${limit.name}:${sha256Hex(subject).slice(0, 32)}`;
    const res = await this.redis.multi().incr(key).expire(key, limit.windowSecs, "NX").ttl(key).exec();
    const count = Number(res?.[0]?.[1] ?? 0);
    if (count > limit.limit) throw Errors.rateLimited(Math.max(1, Number(res?.[2]?.[1] ?? limit.windowSecs)));
  }

  async reset(limit: Limit, subject: string): Promise<void> {
    await this.redis.del(`rl:${limit.name}:${sha256Hex(subject).slice(0, 32)}`);
  }
}
