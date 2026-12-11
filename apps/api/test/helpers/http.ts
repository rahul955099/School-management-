import type { INestApplication } from "@nestjs/common";
import Redis from "ioredis";
import request from "supertest";
import type { Server } from "node:http";
import { createApp } from "../../src/bootstrap";
import { loadEnv } from "../../src/config/env";
import { DevLogDelivery } from "../../src/delivery/delivery";
import { PasswordService } from "../../src/security/passwords";
import { connect, inTenant } from "./pg";

export const APP_ORIGIN = "http://localhost:5173";
export const PLATFORM_ORIGIN = "http://localhost:5174";
export const SCHOOL_COOKIE = "__Host-acharya_sid";
export const PLATFORM_COOKIE = "__Host-acharya_psid";

export interface Harness {
  app: INestApplication;
  server: Server;
  delivery: DevLogDelivery;
  close(): Promise<void>;
}

/** The real application (all modules, guards and filters) against the test database and Redis db 15. */
export async function boot(): Promise<Harness> {
  const app = await createApp(loadEnv(process.env));
  await app.init();
  return { app, server: app.getHttpServer() as Server, delivery: app.get(DevLogDelivery), close: () => app.close() };
}

/** Rate-limit counters are per IP; tests all come from 127.0.0.1, so they are reset between tests. */
export async function resetRateLimits() {
  const r = new Redis(process.env.TEST_REDIS_URL!);
  try {
    const keys = await r.keys("rl:*");
    if (keys.length) await r.del(...keys);
  } finally {
    r.disconnect();
  }
}

/**
 * A browser-like client. Session cookies are `__Host-` (Secure), which supertest's own agent
 * will not send over plain http, so cookies are kept here. Unsafe requests echo XSRF-TOKEN in
 * X-CSRF-Token and send the portal's Origin, as the web app does.
 */
export class Client {
  jar = new Map<string, string>();
  constructor(
    private readonly server: Server,
    public origin: string = APP_ORIGIN,
  ) {}

  private cookieHeader() {
    return [...this.jar].map(([k, v]) => `${k}=${v}`).join("; ");
  }

  private absorb(res: request.Response) {
    const set = res.headers["set-cookie"] as unknown as string[] | undefined;
    for (const c of set ?? []) {
      const [pair, ...attrs] = c.split(";");
      const i = pair.indexOf("=");
      const name = pair.slice(0, i).trim();
      const value = decodeURIComponent(pair.slice(i + 1).trim());
      const expired = attrs.some((a) => /expires=thu, 01 jan 1970/i.test(a.trim())) || value === "";
      if (expired) this.jar.delete(name);
      else this.jar.set(name, value);
    }
    return res;
  }

  async send(method: "get" | "post" | "patch" | "put" | "delete", path: string, body?: unknown, headers: Record<string, string | undefined> = {}) {
    let req = request(this.server)[method](`/api/v1${path}`);
    const all: Record<string, string | undefined> = {
      Cookie: this.jar.size ? this.cookieHeader() : undefined,
      ...(method === "get" ? {} : { Origin: this.origin, "X-CSRF-Token": this.jar.get("XSRF-TOKEN") }),
      ...headers,
    };
    for (const [k, v] of Object.entries(all)) if (v !== undefined) req = req.set(k, v);
    if (body !== undefined) req = req.send(body as object);
    return this.absorb(await req);
  }

  get = (path: string, headers?: Record<string, string | undefined>) => this.send("get", path, undefined, headers);
  post = (path: string, body?: unknown, headers?: Record<string, string | undefined>) => this.send("post", path, body ?? {}, headers);
  patch = (path: string, body?: unknown, headers?: Record<string, string | undefined>) => this.send("patch", path, body ?? {}, headers);
  put = (path: string, body?: unknown, headers?: Record<string, string | undefined>) => this.send("put", path, body ?? {}, headers);
}

const passwords = new PasswordService();

/** Test setup only: give a fixture user a real Argon2id password (as a superuser, outside the API). */
export async function setPassword(userId: string, password: string) {
  const su = await connect("superuser");
  try {
    await su.query(`UPDATE user_credentials SET password_hash = $2, failed_attempts = 0, locked_until = NULL, must_change_password = false WHERE user_id = $1`, [
      userId,
      await passwords.hash(password),
    ]);
  } finally {
    await su.end();
  }
}

/** Test setup only: an extra membership of an existing user in another school, through the school role. */
export async function addMembership(schoolId: string, userId: string, roleId: string): Promise<string> {
  const app = await connect("app");
  try {
    return await inTenant(
      app,
      schoolId,
      async () => {
        const id = (await app.query(`INSERT INTO school_memberships (school_id, user_id, status) VALUES ($1, $2, 'active') RETURNING id`, [schoolId, userId])).rows[0].id as string;
        await app.query(`INSERT INTO membership_roles (school_id, membership_id, role_id) VALUES ($1, $2, $3)`, [schoolId, id, roleId]);
        return id;
      },
      null,
      true,
    );
  } finally {
    await app.end();
  }
}

export const emailOf = (userId: string) => connect("superuser").then(async (c) => {
  try {
    return (await c.query(`SELECT email::text FROM users WHERE id = $1`, [userId])).rows[0].email as string;
  } finally {
    await c.end();
  }
});

export const PASSWORD = "Correct-Horse-42!";
