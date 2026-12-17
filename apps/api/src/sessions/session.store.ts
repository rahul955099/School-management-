import { Inject, Injectable } from "@nestjs/common";
import type Redis from "ioredis";
import { randomToken, sha256Hex } from "../security/crypto";
import { REDIS } from "../security/redis";
import type { LoadedSession, Realm, SessionData } from "./types";

const ID = /^[A-Za-z0-9_-]{43}$/;
const key = (realm: Realm, hash: string) => `sess:${realm}:${hash}`;
const userIndex = (realm: Realm, principalId: string) => `sidx:${realm}:principal:${principalId}`;
const schoolIndex = (schoolId: string) => `sidx:school:${schoolId}`;

/**
 * Server-side sessions in Redis. The browser holds a random 256-bit id in an HttpOnly cookie;
 * Redis stores only its SHA-256, so a Redis dump cannot be replayed as cookies.
 * Unknown ids are never adopted (no session fixation): a new id is always generated here.
 */
@Injectable()
export class SessionStore {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async create<T extends SessionData>(data: T): Promise<{ id: string; hash: string }> {
    const id = randomToken(32);
    const hash = sha256Hex(id);
    await this.write(hash, data);
    return { id, hash };
  }

  async get<T extends SessionData>(realm: Realm, id: string | undefined): Promise<LoadedSession<T> | null> {
    if (!id || !ID.test(id)) return null;
    const hash = sha256Hex(id);
    const raw = await this.redis.get(key(realm, hash));
    if (!raw) return null;
    const data = JSON.parse(raw) as T;
    if (data.realm !== realm || Date.now() >= data.absoluteExpiresAt) {
      await this.destroy(realm, hash);
      return null;
    }
    // Sliding idle timeout, capped by the absolute expiry.
    await this.redis.expire(key(realm, hash), this.ttl(data));
    return { hash, data };
  }

  /** Overwrites the data of an existing session (same id). */
  async update(hash: string, data: SessionData): Promise<void> {
    await this.write(hash, data);
  }

  /** Replaces a session with a new id (sign-in step, school switch, privilege change). */
  async rotate<T extends SessionData>(oldHash: string | null, data: T): Promise<{ id: string; hash: string }> {
    if (oldHash) await this.destroy(data.realm, oldHash);
    return this.create(data);
  }

  async destroy(realm: Realm, hash: string): Promise<void> {
    await this.redis.del(key(realm, hash));
  }

  /** Ends every session of a user (school realm) or staff member (platform realm). */
  async revokePrincipal(realm: Realm, principalId: string, exceptHash?: string): Promise<number> {
    const idx = userIndex(realm, principalId);
    const hashes = (await this.redis.smembers(idx)).filter((h) => h !== exceptHash);
    if (hashes.length) await this.redis.del(...hashes.map((h) => key(realm, h)));
    if (hashes.length) await this.redis.srem(idx, ...hashes);
    return hashes.length;
  }

  /** Ends every school-realm session bound to a school (deactivation). */
  async revokeSchool(schoolId: string): Promise<number> {
    const idx = schoolIndex(schoolId);
    const hashes = await this.redis.smembers(idx);
    if (hashes.length) await this.redis.del(...hashes.map((h) => key("school", h)));
    await this.redis.del(idx);
    return hashes.length;
  }

  private ttl(data: SessionData): number {
    return Math.max(1, Math.min(data.idleSecs, Math.ceil((data.absoluteExpiresAt - Date.now()) / 1000)));
  }

  private async write(hash: string, data: SessionData): Promise<void> {
    const principal = data.realm === "school" ? data.userId : data.staffId;
    const lifetime = Math.max(1, Math.ceil((data.absoluteExpiresAt - Date.now()) / 1000));
    const m = this.redis.multi().set(key(data.realm, hash), JSON.stringify(data), "EX", this.ttl(data));
    m.sadd(userIndex(data.realm, principal), hash).expire(userIndex(data.realm, principal), lifetime, "GT");
    m.expire(userIndex(data.realm, principal), lifetime, "NX");
    if (data.realm === "school" && data.schoolId) {
      m.sadd(schoolIndex(data.schoolId), hash).expire(schoolIndex(data.schoolId), lifetime, "GT").expire(schoolIndex(data.schoolId), lifetime, "NX");
    }
    await m.exec();
  }
}
