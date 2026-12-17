import "reflect-metadata";
import { type INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import cookieParser from "cookie-parser";
import type { NextFunction, Request, Response } from "express";
import helmet from "helmet";
import { AppModule } from "./app.module";
import { ApiExceptionFilter } from "./common/exception.filter";
import { logger } from "./common/logger";
import { requestId } from "./common/request";
import type { Env } from "./config/env";

/** Builds the HTTP application (used by main.ts and by the HTTP tests). */
export async function createApp(env: Env): Promise<INestApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule.register(env), { logger: env.NODE_ENV === "test" ? false : ["error", "warn"], abortOnError: false });
  app.set("trust proxy", env.TRUST_PROXY);
  app.disable("x-powered-by");
  app.use(requestId);
  app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: "same-site" } }));
  // The API returns JSON only: nothing may be framed, scripted or embedded from it.
  app.use("/api/v1", (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
    res.setHeader("Cache-Control", "no-store");
    next();
  });
  app.use(cookieParser());
  app.use((req: Request, res: Response, next: NextFunction) => {
    const started = process.hrtime.bigint();
    res.on("finish", () =>
      logger.info({ requestId: req.requestId, method: req.method, path: req.path, status: res.statusCode, ms: Number(process.hrtime.bigint() - started) / 1e6 }, "request"),
    );
    next();
  });
  app.useBodyParser("json", { limit: "100kb" });
  app.setGlobalPrefix("api/v1");
  app.enableCors({
    origin: [...new Set([...env.APP_ORIGINS, ...env.PLATFORM_ORIGINS])],
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Accept", "X-CSRF-Token", "Idempotency-Key", "X-Status-Token", "X-Request-Id"],
    exposedHeaders: ["X-Request-Id"],
    maxAge: 600,
  });
  app.useGlobalFilters(new ApiExceptionFilter());
  app.enableShutdownHooks();

  if (env.swaggerEnabled) {
    const doc = new DocumentBuilder()
      .setTitle("School Management System API")
      .setDescription("Phase 3 foundation: authentication, platform administration, school onboarding. Cookie sessions + X-CSRF-Token.")
      .setVersion("0.1.0")
      .addCookieAuth("__Host-sms_sid", { type: "apiKey", in: "cookie" }, "school-session")
      .addCookieAuth("__Host-sms_psid", { type: "apiKey", in: "cookie" }, "platform-session")
      .build();
    SwaggerModule.setup("api/docs", app, () => SwaggerModule.createDocument(app, doc));
  }
  return app;
}
